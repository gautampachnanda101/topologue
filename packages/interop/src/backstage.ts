import { CONTRACT_KINDS, ORG_KINDS, SOFTWARE_KINDS, quote, type Element, type Model } from '@topologue/core';
import { parseAllDocuments, stringify } from 'yaml';
import { compliance } from './compliance.js';
import type { ExportResult, MappingNote } from './types.js';

/** Backstage entity names: [a-zA-Z0-9] separated by [-_.], max 63 chars. */
export const backstageName = (path: string): string => {
  const n = path.replace(/["\s/]+/g, '-').replace(/\./g, '-').replace(/[^A-Za-z0-9_.-]/g, '').replace(/-+/g, '-').replace(/^[-_.]+|[-_.]+$/g, '');
  return n.length <= 63 ? n : n.slice(0, 54) + '-' + hash(n).slice(0, 8);
};
const hash = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
  return h.toString(16).padStart(8, '0');
};

type Entity = { apiVersion: string; kind: string; metadata: Record<string, unknown>; spec: Record<string, unknown> };

/**
 * Exports the model as Backstage catalog entities (multi-document catalog-info.yaml).
 * Mapping (docs/dsl.md §8): org units → Group/Domain, system → System, container/component → Component,
 * datastore/queue → Resource, provided api/events → API, relationships → consumesApi / dependsOn.
 */
export function toBackstage(model: Model, options: { namespace?: string; includeImported?: boolean } = {}): ExportResult {
  const notes: MappingNote[] = [];
  const entities: Entity[] = [];
  const els = model.elements;
  // Red, amber or green for each system, team and organisation, so that the catalog can show it (see the Compliance picture).
  const standing = compliance(model);
  /**
   * The Backstage name of an element by path. A thing imported from another workspace is named by its path in that workspace,
   * so the name is the one that workspace's own export gives it, and registering both catalogs makes the references meet.
   */
  const nm = (path: string): string => {
    const e = els.get(path);
    return backstageName(e && e.readOnly && e.workspace && path.startsWith(`${e.workspace}.`) ? path.slice(e.workspace.length + 1) : path);
  };
  const include = (e: Element) => options.includeImported || !e.readOnly;
  const meta = (e: Element, extra: Record<string, unknown> = {}) => {
    const annotations: Record<string, string> = { 'topologue.dev/path': e.path, 'topologue.dev/source': `${e.location.file}` };
    if (model.workspace.uuid) annotations['topologue.dev/workspace'] = model.workspace.uuid;
    if (e.icon) annotations['topologue.dev/icon'] = e.icon;
    const stand = standing.get(e.path);
    if (stand) {
      annotations['topologue.dev/compliance'] = stand.status === 'grey' ? 'not-checked' : stand.status;
      if (stand.findings.length) annotations['topologue.dev/compliance-why'] = stand.findings.map((f) => `${f.status}: ${f.text}`).join('; ');
    }
    const m: Record<string, unknown> = { name: nm(e.path), ...(options.namespace ? { namespace: options.namespace } : {}) };
    if (e.title) m.title = e.title;
    if (e.description) m.description = e.description;
    if (e.tags.length) m.tags = e.tags.map((t) => t.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
    m.annotations = annotations;
    return { ...m, ...extra };
  };
  const ownerRef = (e: Element): string => (e.owner ? `group:${nm(e.owner)}` : 'group:unowned');
  const systemOf = (e: Element) => {
    const s = e.system && els.get(e.system);
    return s && s.kind === 'system' ? nm(s.path) : undefined;
  };
  let needUnowned = false;

  // Organisation → Groups (+ Domain entities for domains)
  for (const e of els.values()) {
    if (!ORG_KINDS.has(e.kind) || e.kind === 'role') continue;
    const parent = e.parent ? els.get(e.parent) : undefined;
    const type = { enterprise: 'enterprise', org: 'organization', domain: 'domain', pod: 'team', team: 'team' }[e.kind as 'enterprise' | 'org' | 'domain' | 'pod' | 'team'];
    const spec: Record<string, unknown> = { type, children: e.children.filter((c) => ORG_KINDS.has(els.get(c)!.kind) && els.get(c)!.kind !== 'role').map((c) => nm(c)) };
    if (parent) spec.parent = nm(parent.path);
    if (e.title) spec.profile = { displayName: e.title };
    const annotations: Record<string, string> = {};
    const lead = e.properties.lead?.[0];
    const channel = e.properties.channel?.[0];
    if (lead) annotations['topologue.dev/lead'] = String(lead);
    if (channel) annotations['topologue.dev/channel'] = String(channel);
    const md = meta(e);
    Object.assign(md.annotations as Record<string, string>, annotations);
    entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: 'Group', metadata: md, spec });
    if (e.kind === 'domain') {
      entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: 'Domain', metadata: meta(e), spec: { owner: `group:${nm(e.path)}` } });
    }
    if (e.properties.members?.length) notes.push({ level: 'dropped', item: e.path, message: 'members are not exported (Backstage User entities come from your identity provider); lead/channel are kept as annotations' });
  }

  // Software, contracts, actors
  const consumes = new Map<string, Set<string>>();
  const depends = new Map<string, Set<string>>();
  const provides = new Map<string, Set<string>>();
  const add = (m: Map<string, Set<string>>, k: string, v: string) => (m.get(k) ?? m.set(k, new Set()).get(k)!).add(v);
  const entityRef = (e: Element): string | undefined => {
    if (e.kind === 'system' || e.kind === 'external') return `system:${nm(e.path)}`;
    if (e.kind === 'datastore' || e.kind === 'queue') return `resource:${nm(e.path)}`;
    if (e.kind === 'api' || e.kind === 'events') return `api:${nm(e.path)}`;
    if (SOFTWARE_KINDS.has(e.kind)) return `component:${nm(e.path)}`;
    return undefined;
  };
  for (const r of model.relationships) {
    if (r.flow) continue;
    const s = els.get(r.source);
    const t = els.get(r.target);
    if (!s || !t || !include(s)) continue;
    if (!SOFTWARE_KINDS.has(s.kind) || s.kind === 'system') {
      if (s.kind !== 'person') notes.push({ level: 'dropped', item: `${r.source} → ${r.target}`, message: `Backstage has no relation from a ${s.kind}; drawn only in Topologue views` });
      continue;
    }
    const ref = entityRef(t);
    if (!ref) continue;
    if (t.kind === 'api' || t.kind === 'events') add(consumes, s.path, ref);
    else if (t.kind === 'system' || t.kind === 'external') notes.push({ level: 'approximated', item: `${r.source} → ${r.target}`, message: 'dependency on a whole system is not expressible as dependsOn; consider targeting one of its components or APIs' });
    else add(depends, s.path, ref);
  }
  for (const e of els.values()) {
    if (!include(e)) continue;
    if (e.kind === 'person') { notes.push({ level: 'dropped', item: e.path, message: 'people (C4 actors) have no Backstage equivalent' }); continue; }
    if (e.kind === 'external') {
      needUnowned ||= !e.owner;
      entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: 'System', metadata: meta(e, { tags: [...e.tags, 'external'] }), spec: { owner: ownerRef(e) } });
      continue;
    }
    if (e.kind === 'system') {
      needUnowned ||= !e.owner;
      const spec: Record<string, unknown> = { owner: ownerRef(e) };
      if (e.domain) spec.domain = nm(e.domain);
      entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: 'System', metadata: meta(e), spec });
      continue;
    }
    if (e.kind === 'api' || e.kind === 'events') {
      const provider = e.parent ? els.get(e.parent) : undefined;
      if (provider) add(provides, provider.path, `api:${nm(e.path)}`);
      needUnowned ||= !e.owner;
      const spec: Record<string, unknown> = {
        type: e.contract?.format ?? (e.kind === 'events' ? 'asyncapi' : 'openapi'),
        lifecycle: e.lifecycle ?? els.get(e.system ?? '')?.lifecycle ?? 'production',
        owner: ownerRef(e),
        definition: e.contract ? { $text: e.contract.path } : `# ${e.title ?? e.id}: no contract file linked in Topologue`,
      };
      const sys = systemOf(e);
      if (sys) spec.system = sys;
      if (!e.contract) notes.push({ level: 'approximated', item: e.path, message: 'no contract file; exported with a placeholder definition' });
      entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: 'API', metadata: meta(e), spec });
      continue;
    }
    if (e.kind === 'schema') { notes.push({ level: 'dropped', item: e.path, message: 'schemas are exported with --format jsonschema, not as catalog entities' }); continue; }
    if (SOFTWARE_KINDS.has(e.kind)) {
      needUnowned ||= !e.owner;
      const isResource = e.kind === 'datastore' || e.kind === 'queue';
      const spec: Record<string, unknown> = isResource
        ? { type: e.kind === 'datastore' ? 'database' : 'queue', owner: ownerRef(e) }
        : { type: e.kind === 'website' ? 'website' : e.kind === 'library' ? 'library' : 'service', lifecycle: e.lifecycle ?? els.get(e.system ?? '')?.lifecycle ?? 'production', owner: ownerRef(e) };
      const sys = systemOf(e);
      if (sys) spec.system = sys;
      const parent = e.parent ? els.get(e.parent) : undefined;
      if (!isResource && parent && SOFTWARE_KINDS.has(parent.kind) && parent.kind !== 'system') spec.subcomponentOf = `component:${nm(parent.path)}`;
      if (!isResource) {
        if (consumes.has(e.path)) spec.consumesApis = [...consumes.get(e.path)!].sort();
      }
      if (depends.has(e.path)) spec.dependsOn = [...depends.get(e.path)!].sort();
      entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: isResource ? 'Resource' : 'Component', metadata: meta(e), spec });
    }
  }
  // providesApis are only known after visiting the APIs; patch components declared earlier.
  for (const ent of entities) {
    if (ent.kind !== 'Component') continue;
    const path = (ent.metadata.annotations as Record<string, string>)['topologue.dev/path']!;
    if (provides.has(path)) ent.spec.providesApis = [...provides.get(path)!].sort();
  }
  if (needUnowned) {
    entities.push({ apiVersion: 'backstage.io/v1alpha1', kind: 'Group', metadata: { name: 'unowned', title: 'Unowned (set owner in Topologue)' }, spec: { type: 'team', children: [] } });
    notes.push({ level: 'approximated', item: 'owners', message: "elements without an owner were assigned to group 'unowned'" });
  }
  const order = ['Group', 'Domain', 'System', 'Component', 'Resource', 'API'];
  entities.sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || String(a.metadata.name).localeCompare(String(b.metadata.name)));
  const text = entities.map((e) => stringify(e, { lineWidth: 0 })).join('---\n');
  return { files: { 'catalog-info.yaml': text }, notes };
}

/** Imports Backstage catalog YAML (one or more multi-document files) into Topo source. */
export function fromBackstage(yamlTexts: string[]): { topo: string; notes: MappingNote[] } {
  const notes: MappingNote[] = [];
  const ents: Entity[] = [];
  for (const t of yamlTexts) for (const d of parseAllDocuments(t)) {
    const j = d.toJS() as Entity | null;
    if (j && j.kind && j.metadata) ents.push(j);
  }
  const id = (ref: string) => String(ref).replace(/^[a-z]+:/i, '').replace(/^[^/]+\//, '');
  const by = (kind: string) => ents.filter((e) => e.kind === kind);
  const groups = new Map(by('Group').map((g) => [String(g.metadata.name), g]));
  const ident = (s: string) => s.replace(/[^A-Za-z0-9_-]/g, '-');
  const lines: string[] = ['// Imported from Backstage catalog by topo import --from backstage', ''];
  // Org tree from Group parent links
  const children = new Map<string, string[]>();
  const roots: string[] = [];
  for (const [name, g] of groups) {
    const parent = g.spec.parent ? id(String(g.spec.parent)) : undefined;
    if (parent && groups.has(parent)) (children.get(parent) ?? children.set(parent, []).get(parent)!).push(name);
    else roots.push(name);
  }
  const kindFor = (g: Entity, depth: number) => {
    const t = String(g.spec.type ?? '');
    if (t === 'enterprise') return 'enterprise';
    if (t === 'organization' || t === 'org') return 'org';
    if (t === 'domain' || t === 'department' || t === 'business-unit') return 'domain';
    if (t === 'team' || t === 'squad' || t === 'pod') return 'pod';
    return depth === 0 ? 'org' : 'pod';
  };
  const orgPath = new Map<string, string>();
  const teams = new Set<string>();
  const emitGroup = (name: string, depth: number, prefix: string) => {
    const g = groups.get(name)!;
    const kind = kindFor(g, depth);
    const path = prefix ? `${prefix}.${ident(name)}` : ident(name);
    orgPath.set(name, path);
    if (kind === 'pod') teams.add(name);
    const pad = '  '.repeat(depth);
    const title = (g.spec.profile as Record<string, unknown> | undefined)?.displayName ?? g.metadata.title;
    const kids = children.get(name) ?? [];
    lines.push(`${pad}${kind} ${ident(name)}${title ? ' ' + quote(String(title)) : ''}${kids.length ? ' {' : ''}`);
    for (const k of kids) emitGroup(k, depth + 1, path);
    if (kids.length) lines.push(`${pad}}`);
  };
  for (const r of roots) emitGroup(r, 0, '');
  if (roots.length) lines.push('');
  const owner = (ref: unknown) => {
    const n = ref ? id(String(ref)) : undefined;
    // Only a team can own software in Topo; other groups would make the workspace fail to load.
    return n && teams.has(n) ? orgPath.get(n) : undefined;
  };
  // Systems with their components/resources/APIs
  const comps = by('Component');
  const res = by('Resource');
  const apis = by('API');
  const placed = new Set<string>();
  const apiProvider = new Map<string, string>();
  for (const c of comps) for (const a of (c.spec.providesApis as string[] | undefined) ?? []) apiProvider.set(id(a), String(c.metadata.name));
  const pathOf = new Map<string, string>();
  const emitApi = (a: Entity, pad: string, base: string) => {
    const n = String(a.metadata.name);
    placed.add('api:' + n);
    const type = String(a.spec.type ?? 'openapi');
    const kind = type === 'asyncapi' ? 'events' : 'api';
    pathOf.set('api:' + n, `${base}.${ident(n)}`);
    const def = a.spec.definition as Record<string, unknown> | string | undefined;
    const file = def && typeof def === 'object' ? (def.$text ?? def.$openapi ?? def.$asyncapi) : undefined;
    lines.push(`${pad}provides ${kind} ${ident(n)}${a.metadata.title ? ' ' + quote(String(a.metadata.title)) : ''}${file ? ' {' : ''}`);
    if (file) lines.push(`${pad}  ${type === 'asyncapi' ? 'asyncapi' : 'openapi'} ${quote(String(file))}`, `${pad}}`);
    if (!['openapi', 'asyncapi'].includes(type)) notes.push({ level: 'approximated', item: `api:${n}`, message: `API type '${type}' imported as a generic api` });
  };
  for (const s of by('System')) {
    const sn = String(s.metadata.name);
    const sp = ident(sn);
    pathOf.set('system:' + sn, sp);
    const isExternal = ((s.metadata.tags as string[] | undefined) ?? []).includes('external');
    lines.push(`${isExternal ? 'external' : 'system'} ${sp}${s.metadata.title ? ' ' + quote(String(s.metadata.title)) : ''}${s.metadata.description ? ' ' + quote(String(s.metadata.description)) : ''} {`);
    const o = owner(s.spec.owner);
    if (o) lines.push(`  owner ${o}`);
    else if (s.spec.owner) notes.push({ level: 'approximated', item: `system:${sn}`, message: `owner ${s.spec.owner} is not a known Group; set the owner manually` });
    for (const c of comps.filter((c) => c.spec.system && id(String(c.spec.system)) === sn && !c.spec.subcomponentOf)) {
      const cn = String(c.metadata.name);
      placed.add('component:' + cn);
      const kind = c.spec.type === 'website' ? 'website' : c.spec.type === 'library' ? 'library' : 'container';
      pathOf.set('component:' + cn, `${sp}.${ident(cn)}`);
      lines.push(`  ${kind} ${ident(cn)}${c.metadata.title ? ' ' + quote(String(c.metadata.title)) : ''} {`);
      const co = owner(c.spec.owner);
      if (co && co !== o) lines.push(`    owner ${co}`);
      if (!co && c.spec.owner) notes.push({ level: 'approximated', item: `component:${cn}`, message: `owner ${c.spec.owner} is not a team; left out` });
    if (c.spec.lifecycle) lines.push(`    lifecycle ${c.spec.lifecycle}`);
      for (const a of apis.filter((a) => apiProvider.get(String(a.metadata.name)) === cn)) emitApi(a, '    ', `${sp}.${ident(cn)}`);
      for (const sub of comps.filter((x) => x.spec.subcomponentOf && id(String(x.spec.subcomponentOf)) === cn)) {
        placed.add('component:' + sub.metadata.name);
        pathOf.set('component:' + sub.metadata.name, `${sp}.${ident(cn)}.${ident(String(sub.metadata.name))}`);
        lines.push(`    component ${ident(String(sub.metadata.name))}${sub.metadata.title ? ' ' + quote(String(sub.metadata.title)) : ''}`);
      }
      lines.push('  }');
    }
    for (const r of res.filter((r) => r.spec.system && id(String(r.spec.system)) === sn)) {
      const rn = String(r.metadata.name);
      placed.add('resource:' + rn);
      pathOf.set('resource:' + rn, `${sp}.${ident(rn)}`);
      lines.push(`  ${r.spec.type === 'queue' ? 'queue' : 'datastore'} ${ident(rn)}${r.metadata.title ? ' ' + quote(String(r.metadata.title)) : ''}`);
    }
    for (const a of apis.filter((a) => !apiProvider.has(String(a.metadata.name)) && a.spec.system && id(String(a.spec.system)) === sn)) emitApi(a, '  ', sp);
    lines.push('}', '');
  }
  for (const e of [...comps, ...res, ...apis]) {
    const key = `${e.kind.toLowerCase()}:${e.metadata.name}`;
    if (!placed.has(key)) notes.push({ level: 'dropped', item: key, message: 'not part of any System; add spec.system in Backstage or place it manually' });
  }
  // Relationships
  for (const c of comps) {
    const from = pathOf.get('component:' + c.metadata.name);
    if (!from) continue;
    for (const a of (c.spec.consumesApis as string[] | undefined) ?? []) {
      const to = pathOf.get('api:' + id(a));
      if (to) lines.push(`${from} -> ${to}`);
      else notes.push({ level: 'dropped', item: `${from} consumesApi ${a}`, message: 'target API not found in the imported catalog' });
    }
    for (const d of (c.spec.dependsOn as string[] | undefined) ?? []) {
      const [k, n] = String(d).includes(':') ? [String(d).split(':')[0]!.toLowerCase(), id(String(d))] : ['component', String(d)];
      const to = pathOf.get(`${k}:${n}`);
      if (to) lines.push(`${from} -> ${to}`);
      else notes.push({ level: 'dropped', item: `${from} dependsOn ${d}`, message: 'target not found in the imported catalog' });
    }
  }
  for (const d of by('Domain')) if (!groups.has(String(d.metadata.name))) notes.push({ level: 'approximated', item: `domain:${d.metadata.name}`, message: 'Domain without a matching Group; add it under an org in Topo' });
  for (const k of new Set(ents.map((e) => e.kind))) if (!['Group', 'Domain', 'System', 'Component', 'Resource', 'API', 'User', 'Location', 'Template'].includes(k)) notes.push({ level: 'dropped', item: k, message: `entity kind ${k} is not mapped` });
  return { topo: lines.join('\n').replace(/\n{3,}/g, '\n\n').trimEnd() + '\n', notes };
}

export { CONTRACT_KINDS };
