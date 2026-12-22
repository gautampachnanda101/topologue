import { allViews, computeView, CONTRACT_KINDS, ORG_KINDS, SOFTWARE_KINDS, toJSON, type ComputedView, type Element, type Model } from '@topologue/core';
import { clean } from './graph.js';
import type { ExportResult, MappingNote } from './types.js';

const q = (s: string | undefined) => '"' + (s ?? '').replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, ' ') + '"';
const sid = (path: string) => path.replace(/"[^"]*"/g, '').replace(/[^A-Za-z0-9_.]/g, '_').replace(/_+/g, '_');
const flat = (path: string) => sid(path).replace(/\./g, '__');

/** Canonical JSON model (lossless interchange format). */
export function toJson(model: Model): ExportResult {
  return { files: { 'topo.model.json': JSON.stringify(toJSON(model), null, 2) + '\n' }, notes: [] };
}

/** VDL/Topo `schema` blocks → JSON Schema 2020-12. */
export function toJsonSchema(model: Model): ExportResult {
  const notes: MappingNote[] = [];
  const prim: Record<string, object> = {
    string: { type: 'string' }, integer: { type: 'integer' }, number: { type: 'number' }, boolean: { type: 'boolean' },
    decimal: { type: 'string', format: 'decimal' }, date: { type: 'string', format: 'date' }, datetime: { type: 'string', format: 'date-time' },
    uuid: { type: 'string', format: 'uuid' }, object: { type: 'object' },
  };
  const schemas = [...model.elements.values()].filter((e) => e.kind === 'schema');
  const names = new Set(schemas.map((s) => s.id));
  const defs: Record<string, object> = {};
  for (const s of schemas) {
    const properties: Record<string, object> = {};
    const required: string[] = [];
    for (const f of s.fields ?? []) {
      let t: Record<string, unknown> = prim[f.type] ? { ...prim[f.type] } : names.has(f.type) ? { $ref: `#/$defs/${f.type}` } : { type: 'string', 'x-topo-unknown-type': f.type };
      if (!prim[f.type] && !names.has(f.type)) notes.push({ level: 'approximated', item: `${s.id}.${f.name}`, message: `unknown type '${f.type}' exported as string` });
      for (const [k, v] of Object.entries(f.named)) {
        if (k === 'min') t[f.type === 'string' ? 'minLength' : 'minimum'] = v;
        else if (k === 'max') t[f.type === 'string' ? 'maxLength' : 'maximum'] = v;
        else if (['pattern', 'format', 'description', 'enum', 'default', 'example'].includes(k)) t[k] = v;
        else t[`x-${k}`] = v;
      }
      if (f.modifiers.includes('deprecated')) t.deprecated = true;
      if (f.modifiers.includes('nullable')) t = { anyOf: [t, { type: 'null' }] };
      properties[f.name] = f.array ? { type: 'array', items: t } : t;
      if (f.modifiers.includes('required')) required.push(f.name);
    }
    defs[s.id] = { type: 'object', ...(s.title ? { title: s.title } : {}), ...(s.description ? { description: s.description } : {}), properties, ...(required.length ? { required } : {}), additionalProperties: false };
  }
  const doc = { $schema: 'https://json-schema.org/draft/2020-12/schema', $id: `topologue:${model.workspace.id ?? 'workspace'}/schemas`, $defs: defs };
  return { files: { 'schemas.json': JSON.stringify(doc, null, 2) + '\n' }, notes };
}

// ---------------------------------------------------------------------------------------------
// Structurizr DSL
// ---------------------------------------------------------------------------------------------

export function toStructurizr(model: Model): ExportResult {
  const notes: MappingNote[] = [];
  const els = model.elements;
  const out: string[] = [];
  out.push(`workspace ${q(model.workspace.title ?? model.workspace.id ?? 'Workspace')} ${q('Exported from Topologue')} {`, '', '  !identifiers hierarchical', '', '  model {');
  // C4 element for any path: contracts collapse into their provider
  const c4 = (p: string): Element | undefined => {
    const e = els.get(p);
    if (!e) return undefined;
    if (CONTRACT_KINDS.has(e.kind) && e.parent) return c4(e.parent);
    return e;
  };
  // group top-level systems by owning org
  const outermost = (e: Element) => !e.parent || ORG_KINDS.has(els.get(e.parent)!.kind);
  const tops = [...els.values()].filter((e) => (e.kind === 'system' || e.kind === 'external' || e.kind === 'person') && outermost(e));
  const emitted = new Set<string>();
  const byOrg = new Map<string, Element[]>();
  for (const e of tops) {
    const k = e.org && e.kind !== 'person' ? e.org : '';
    (byOrg.get(k) ?? byOrg.set(k, []).get(k)!).push(e);
  }
  // Structurizr refuses two containers, or two components, with one name in one parent.
  const used = new Map<string, Set<string>>();
  const named = (x: Element): string => {
    const set = used.get(x.parent!) ?? used.set(x.parent!, new Set()).get(x.parent!)!;
    const base = x.title ?? x.id;
    const name = set.has(base) ? `${base} (${x.id})` : base;
    set.add(name);
    return name;
  };
  const elementLines = (e: Element, ind: string): string[] => {
    emitted.add(e.path);
    const tags = [...e.tags];
    if (e.kind === 'external') tags.push('External');
    if (e.icon) tags.push(`icon:${e.icon}`);
    const tagStr = tags.length ? ' ' + q(tags.join(',')) : '';
    // Structurizr identifiers are local in hierarchical mode
    const local = sid(e.id).replace(/\./g, '_');
    if (e.kind === 'person') return [`${ind}${local} = person ${q(e.title ?? e.id)} ${q(e.description)}${tagStr}`];
    const lines: string[] = [];
      lines.push(`${ind}${local} = softwareSystem ${q(e.title ?? e.id)} ${q(e.description)}${tagStr} {`);
      for (const c of e.children.map((p) => els.get(p)!).filter((c) => SOFTWARE_KINDS.has(c.kind) && c.kind !== 'component')) {
        emitted.add(c.path);
        lines.push(`${ind}  ${sid(c.id).replace(/\./g, '_')} = container ${q(named(c))} ${q(c.description)} ${q(c.technology)}${(() => { const t = [...c.tags]; if (c.kind === 'datastore') t.push('Database'); if (c.kind === 'queue') t.push('Queue'); if (c.icon) t.push(`icon:${c.icon}`); return t.length ? ' ' + q(t.join(',')) : ''; })()} {`);
        for (const comp of c.children.map((p) => els.get(p)!).filter((x) => x.kind === 'component')) emitted.add(comp.path), lines.push(`${ind}    ${sid(comp.id).replace(/\./g, '_')} = component ${q(named(comp))} ${q(comp.description)} ${q(comp.technology)}`);
        for (const contract of c.children.map((p) => els.get(p)!).filter((x) => CONTRACT_KINDS.has(x.kind))) {
          notes.push({ level: 'approximated', item: contract.path, message: 'contracts have no Structurizr element; relationships to it target its container and keep the contract name in the description' });
        }
        lines.push(`${ind}  }`);
      }
      lines.push(`${ind}}`);
      return lines;
  };
  for (const [org, list] of [...byOrg.entries()].sort()) {
    const orgEl = org ? els.get(org) : undefined;
    if (orgEl) out.push(`    group ${q(orgEl.title ?? orgEl.id)} {`);
    for (const e of list.sort((a, b) => a.path.localeCompare(b.path))) out.push(...elementLines(e, orgEl ? '      ' : '    '));
    if (orgEl) out.push('    }');
  }
  // In hierarchical mode, nested identifiers are system.container.component
  const ref = (e: Element) => {
    const chain: string[] = [];
    for (let x: Element | undefined = e; x; x = x.parent ? els.get(x.parent) : undefined) {
      if (ORG_KINDS.has(x.kind)) break;
      chain.unshift(sid(x.id).replace(/\./g, '_'));
    }
    return chain.join('.');
  };
  for (const e of els.values()) {
    if (SOFTWARE_KINDS.has(e.kind) && !emitted.has(e.path)) {
      notes.push({ level: 'dropped', item: e.path, message: 'Structurizr has no place for this element here; it and its relationships are left out' });
    }
  }
  out.push('');
  // A dynamic view for everything (`*`) takes only people and software systems. Steps between containers need the view scoped to their system.
  const owner = (e: Element): Element => (SOFTWARE_KINDS.has(e.kind) && e.kind !== 'system' ? owner(els.get(e.parent!)!) : e);
  const inside = (e: Element) => owner(e) !== e;
  const plan = (v: ReturnType<typeof allViews>[number]) => {
    const steps = v.edges.map((e) => [c4(e.source), c4(e.target), e.label] as const).filter(([s, t]) => s && t && emitted.has(s.path) && emitted.has(t.path)) as [Element, Element, string][];
    const counts = new Map<string, number>();
    for (const [s, t] of steps) for (const e of [s, t]) if (inside(e)) counts.set(owner(e).path, (counts.get(owner(e).path) ?? 0) + 1);
    const home = [...counts.entries()].sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1))[0]?.[0];
    // A container of any other system is shown as that system.
    const shown = (e: Element) => (inside(e) && owner(e).path !== home ? owner(e) : e);
    return { home, steps: steps.map(([from, to, label]) => [shown(from), shown(to), label] as const).filter(([a, b]) => a !== b) };
  };
  const dynamic = allViews(model).filter((v) => v.type === 'dynamic').map((v) => [v, plan(v)] as const);
  const seen = new Set<string>();
  const pairs = new Set<string>();
  for (const r of model.relationships) {
    if (r.flow) continue;
    const s = c4(r.source);
    const t = c4(r.target);
    if (!s || !t || s === t || !emitted.has(s.path) || !emitted.has(t.path)) continue;
    pairs.add(`${s.path}|${t.path}`);
    const key = `${s.path}|${t.path}|${r.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const target = els.get(r.target)!;
    const desc = r.label ?? (CONTRACT_KINDS.has(target.kind) ? `uses ${target.title ?? target.id}` : 'uses');
    const tech = (r.properties.protocol as string | undefined) ?? (CONTRACT_KINDS.has(target.kind) ? target.title ?? target.id : r.async ? 'async' : '');
    out.push(`    ${ref(s)} -> ${ref(t)} ${q(desc)}${tech ? ' ' + q(tech) : ''}`);
  }
  const under = (path: string, parent: string) => path === parent || path.startsWith(parent + '.');
  // A step of a dynamic view must follow a relationship in the model, so a step the model lacks is added as one.
  for (const [, { steps }] of dynamic) {
    for (const [a, b, label] of steps) {
      // Structurizr implies a relationship between the parents of two elements that have one, so it must not be added twice.
      if ([...pairs].some((p) => { const [x, y] = p.split('|') as [string, string]; return under(x, a.path) && under(y, b.path); })) continue;
      pairs.add(`${a.path}|${b.path}`);
      out.push(`    ${ref(a)} -> ${ref(b)} ${q(label)}`);
    }
  }
  // Deployment
  for (const d of [...els.values()].filter((e) => e.kind === 'deployment')) {
    out.push('', `    ${sid(d.id)} = deploymentEnvironment ${q(d.title ?? d.id)} {`);
    const node = (n: Element, ind: string) => {
      out.push(`${ind}deploymentNode ${q(n.title ?? n.id)} ${q(n.description)} ${q(n.kind)} {`);
      for (const p of model.placements.filter((p) => p.node === n.path)) {
        const e = els.get(p.element);
        if (!e || !emitted.has(e.path)) continue;
        if (p.replicas && p.replicas > 1) notes.push({ level: 'approximated', item: `${p.element}@${n.path}`, message: `replicas=${p.replicas} exported as a single containerInstance` });
        out.push(`${ind}  containerInstance ${ref(e)}`);
      }
      for (const c of n.children.map((x) => els.get(x)!).filter((x) => x.group === 'deployment')) node(c, ind + '  ');
      out.push(`${ind}}`);
    };
    for (const c of d.children.map((x) => els.get(x)!).filter((x) => x.group === 'deployment')) node(c, '      ');
    out.push('    }');
  }
  out.push('  }', '', '  views {');
  for (const v of allViews(model)) {
    const vid = sid(v.id).replace(/\./g, '_');
    const scope = v.scope ? els.get(v.scope) : undefined;
    if (v.type === 'landscape') out.push(`    systemLandscape ${vid} ${q(v.title)} {`, '      include *', '      autoLayout lr', '    }');
    else if (v.type === 'context' && scope) out.push(`    systemContext ${ref(scope)} ${vid} ${q(v.title)} {`, '      include *', '      autoLayout lr', '    }');
    else if (v.type === 'container' && scope) out.push(`    container ${ref(scope)} ${vid} ${q(v.title)} {`, '      include *', '      autoLayout lr', '    }');
    else if (v.type === 'component' && scope) out.push(`    component ${ref(scope)} ${vid} ${q(v.title)} {`, '      include *', '      autoLayout lr', '    }');
    else if (v.type === 'dynamic') {
      const { home, steps } = dynamic.find(([w]) => w.id === v.id)![1];
      out.push(`    dynamic ${home ? ref(els.get(home)!) : '*'} ${vid} ${q(v.title)} {`);
      for (const [a, b, label] of steps) out.push(`      ${ref(a)} -> ${ref(b)} ${q(label)}`);
      out.push('      autoLayout lr', '    }');
    } else if (v.type === 'deployment' && scope) out.push(`    deployment * ${sid(scope.id)} ${vid} ${q(v.title)} {`, '      include *', '      autoLayout lr', '    }');
  }
  out.push('', '    styles {', '      element "Database" {', '        shape cylinder', '      }', '      element "Queue" {', '        shape pipe', '      }', '      element "Person" {', '        shape person', '      }', '      element "External" {', '        background #999999', '      }', '    }', '  }', '}');
  return { files: { 'workspace.dsl': out.join('\n') + '\n' }, notes };
}

// ---------------------------------------------------------------------------------------------
// LikeC4
// ---------------------------------------------------------------------------------------------

export function toLikeC4(model: Model): ExportResult {
  const notes: MappingNote[] = [];
  const els = model.elements;
  const kinds = new Set<string>();
  const lid = (s: string) => s.replace(/[^A-Za-z0-9_]/g, '_');
  const lines: string[] = [];
  const emit = (e: Element, ind: string) => {
    if (ORG_KINDS.has(e.kind) || ['flow', 'rule', 'view', 'decision', 'deployment'].includes(e.kind) || e.group === 'deployment') return;
    if (e.kind === 'schema') return;
    kinds.add(e.kind);
    const kids = e.children.map((c) => els.get(c)!).filter((c) => !['flow', 'rule', 'view', 'decision', 'schema'].includes(c.kind));
    const props: string[] = [];
    if (e.description) props.push(`description ${JSON.stringify(e.description)}`);
    if (e.technology) props.push(`technology ${JSON.stringify(e.technology)}`);
    if (e.icon) props.push(`icon ${e.icon}`);
    if (e.tags.length) props.push(e.tags.map((t) => `#${lid(t)}`).join(' '));
    const head = `${ind}${lid(e.id)} = ${e.kind} ${JSON.stringify(e.title ?? e.id)}`;
    if (!props.length && !kids.length) return lines.push(head);
    lines.push(head + ' {');
    for (const p of props) lines.push(`${ind}  ${p}`);
    for (const k of kids) emit(k, ind + '  ');
    lines.push(`${ind}}`);
  };
  const top = [...els.values()].filter((e) => !ORG_KINDS.has(e.kind) && (!e.parent || ORG_KINDS.has(els.get(e.parent)!.kind)));
  for (const e of top) emit(e, '  ');
  /** Organisation units aren't elements in LikeC4, so they're left out of qualified names. */
  const fqn = (p: string) => p.split('.').filter((_, i, all) => !ORG_KINDS.has(els.get(all.slice(0, i + 1).join('.'))?.kind ?? '')).map(lid).join('.');
  const rels: string[] = [];
  const seen = new Set<string>();
  for (const r of model.relationships) {
    if (r.flow || !r.source || !r.target) continue;
    const t = els.get(r.target);
    if (t?.kind === 'schema') continue;
    const key = `${r.source}|${r.target}|${r.label}`;
    if (seen.has(key)) continue;
    seen.add(key);
    rels.push(`  ${fqn(r.source)} ${r.async ? '-[async]->' : '->'} ${fqn(r.target)}${r.label ? ' ' + JSON.stringify(r.label) : ''}`);
  }
  const tags = new Set([...els.values()].flatMap((e) => e.tags.map(lid)));
  const spec = ['specification {', ...[...kinds].sort().map((k) => `  element ${k}${k === 'datastore' ? ' {\n    style {\n      shape storage\n    }\n  }' : k === 'queue' ? ' {\n    style {\n      shape queue\n    }\n  }' : k === 'person' ? ' {\n    style {\n      shape person\n    }\n  }' : ''}`), '  relationship async {\n    line dashed\n  }', ...[...tags].sort().map((t) => `  tag ${t}`), '}'];
  const views: string[] = ['views {'];
  for (const v of allViews(model)) {
    const vid = lid(v.id);
    if (v.type === 'dynamic') {
      views.push(`  dynamic view ${vid} {`, `    title ${JSON.stringify(v.title)}`);
      for (const e of v.edges) views.push(`    ${fqn(e.source)} -> ${fqn(e.target)}${e.label ? ' ' + JSON.stringify(e.label) : ''}`);
      views.push('  }');
    } else if (v.scope && (v.type === 'container' || v.type === 'context' || v.type === 'component')) {
      views.push(`  view ${vid} of ${fqn(v.scope)} {`, `    title ${JSON.stringify(v.title)}`, '    include *', '  }');
    } else if (v.type === 'landscape') views.push(`  view ${vid} {`, `    title ${JSON.stringify(v.title)}`, '    include *', '  }');
    else notes.push({ level: 'dropped', item: v.id, message: `${v.type} views are not exported to LikeC4 yet` });
  }
  views.push('}');
  const text = [...spec, '', 'model {', ...lines, '', ...rels, '}', '', ...views].join('\n') + '\n';
  return { files: { 'model.c4': text }, notes };
}

// ---------------------------------------------------------------------------------------------
// Mermaid (C4 diagrams + sequence diagrams for flows)
// ---------------------------------------------------------------------------------------------

export function mermaidForView(model: Model, v: ComputedView): string {
  const els = model.elements;
  // One line per label: a newline in a title would add lines to the diagram.
  const m = (s?: string) => clean(s).replace(/"/g, "'");
  if (v.type === 'dynamic') {
    const lines = ['sequenceDiagram', `  title ${m(v.title)}`];
    const parts = new Set<string>();
    for (const e of v.edges) for (const p of [e.source, e.target]) if (!parts.has(p)) {
      parts.add(p);
      const el = els.get(p);
      lines.push(`  ${el!.kind === 'person' ? 'actor' : 'participant'} ${flat(p)} as ${m(el!.title ?? el!.id)}`);
    }
    for (const e of v.edges) lines.push(`  ${flat(e.source)}${e.async ? '-)' : '->>'}${flat(e.target)}: ${e.step ? e.step + '. ' : ''}${m(e.label)}`);
    return lines.join('\n') + '\n';
  }
  const header = { landscape: 'C4Context', neighbourhood: 'C4Context', context: 'C4Context', container: 'C4Container', component: 'C4Component', deployment: 'C4Deployment' }[v.type];
  const lines = [header, `  title ${m(v.title)}`];
  const node = (e: Element, ind = '  ') => {
    const n = flat(e.path);
    const t = m(e.title ?? e.id);
    const d = m(e.description);
    const tech = m(e.technology);
    const ext = e.readOnly || e.kind === 'external';
    switch (e.kind) {
      case 'person': return `${ind}Person${ext ? '_Ext' : ''}(${n}, "${t}", "${d}")`;
      case 'system': case 'external': return `${ind}System${ext ? '_Ext' : ''}(${n}, "${t}", "${d}")`;
      case 'datastore': return `${ind}ContainerDb${ext ? '_Ext' : ''}(${n}, "${t}", "${tech}", "${d}")`;
      case 'queue': return `${ind}ContainerQueue${ext ? '_Ext' : ''}(${n}, "${t}", "${tech}", "${d}")`;
      case 'component': return `${ind}Component(${n}, "${t}", "${tech}", "${d}")`;
      default: return `${ind}Container${ext ? '_Ext' : ''}(${n}, "${t}", "${tech}", "${d}")`;
    }
  };
  const scope = v.scope ? els.get(v.scope) : undefined;
  const inside = v.elements.filter((e) => scope && e.path.startsWith(scope.path + '.'));
  const outside = v.elements.filter((e) => !inside.includes(e));
  for (const e of outside) lines.push(node(e));
  if (scope && inside.length) {
    lines.push(`  ${scope.kind === 'system' ? 'System_Boundary' : 'Container_Boundary'}(${flat(scope.path)}_b, "${m(scope.title ?? scope.id)}") {`);
    for (const e of inside) lines.push(node(e, '    '));
    lines.push('  }');
  }
  for (const e of v.edges) lines.push(`  Rel(${flat(e.source)}, ${flat(e.target)}, "${m(e.label ?? (e.async ? 'publishes/subscribes' : 'uses'))}"${e.technology ? `, "${m(e.technology)}"` : ''})`);
  return lines.join('\n') + '\n';
}

export function toMermaid(model: Model, viewId?: string): ExportResult {
  const views = allViews(model).filter((v) => !viewId || v.id === viewId);
  if (viewId && !views.length) {
    const scope = model.elements.get(viewId);
    if (scope?.kind === 'system') views.push(computeView(model, { type: 'container', scope: scope.path }));
  }
  const files: Record<string, string> = {};
  for (const v of views) files[`${sid(v.id).replace(/\./g, '_')}.mmd`] = mermaidForView(model, v);
  return { files, notes: viewId && !views.length ? [{ level: 'info', item: viewId, message: 'no such view or system' }] : [] };
}
