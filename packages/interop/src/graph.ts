/** Format-neutral pictures of the model that the diagram exporters draw from. */
import { allViews, computeView, iconKey, layerNames, layerOwner, layerTitle, RELATION_NAMES, ruleHits, type ComputedView, type ContractInfo, type Element, type ContractOperation, type Model } from '@topologue/core';
import type { MappingNote } from './types.js';

export interface GNode {
  /** Safe identifier, unique within the graph: n0, n1, … */
  id: string;
  path: string;
  label: string;
  kind: string;
  technology: string;
  description: string;
  external: boolean;
  /** Label of the enclosing boundary (C4 scope or deployment node). */
  group?: string;
  /** Owning pod or team, used for swimlanes. */
  lane: string;
  /** Shape name (database, queue, region, …) that decides which icon is drawn. */
  shape?: string;
  /** The `icon provider:name` of the element, which gives a cloud service its own mark and badge. */
  icon?: string;
  /** Shape of the deployment node this box sits in, for the icon on the boundary. */
  groupShape?: string;
  /** The boundaries around this box, outermost first: a region, a zone, a cluster, a node. */
  chain?: { label: string; path: string; shape?: string; icon?: string }[];
  /** Deployment views: how many run, how they scale and what they run on. */
  capacity?: string;
  /** The author's own icon for this box, as an image that can be drawn. */
  image?: string;
  /** Lines listed inside the box under its name, such as the fields of a schema. */
  rows?: string[];
  /** A fill colour for the box, such as the colour of a kind of team. */
  tint?: string;
  /** Extra detail shown in the panel on the right when the box is chosen, such as an operation's parameters. */
  sections?: { title: string; lines: string[]; /** For a line that can be opened in another view: the element path and the start of the box's name, joined by `|`. Empty for the others. */ targets?: string[] }[];
}

export interface GEdge {
  from: string;
  to: string;
  label: string;
  async: boolean;
  step?: number;
  /** How the line is drawn when it is neither plain nor asynchronous: heavy for a close partnership, dotted for help. */
  style?: 'heavy' | 'dotted';
}

export interface Graph {
  name: string;
  title: string;
  view: ComputedView;
  nodes: GNode[];
  edges: GEdge[];
}

/** What a drawing needs: the boxes and connectors, without the view they came from. */
export type Drawable = Pick<Graph, 'name' | 'title' | 'nodes' | 'edges'> & {
  /** Selecting a box follows its connectors all the way back to the source and on to the end. */
  lineage?: boolean;
  /** Boxes are laid out in rows, one band for each boundary, instead of in columns by what calls what. */
  layered?: boolean;
};

export interface Entity {
  id: string;
  /** Path of the `schema` element (or of the element whose contract holds it), so a box can be found from the model. */
  path: string;
  /** Where it comes from, when that is a contract file: `openapi · orders-api`. */
  source?: string;
  /** The name on its own, for a box, when `name` carries the contract's name too. */
  title?: string;
  name: string;
  fields: { name: string; type: string; array: boolean; required: boolean; ref?: string }[];
}

/**
 * One line of text with no control characters. Titles come from untrusted sources, and a
 * newline would let one smuggle a directive (such as `!include`) into a diagram language.
 */
export const clean = (s: string | undefined): string => (s ?? '').replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').trim();

export const fileName = (s: string): string => s.replace(/[^A-Za-z0-9_-]+/g, '_');

/** The usual names of cloud providers; any other value is written as given. */
const PROVIDERS: Record<string, string> = {
  aws: 'AWS', azure: 'Azure', gcp: 'Google Cloud', oracle: 'Oracle Cloud', ibm: 'IBM Cloud', alibaba: 'Alibaba Cloud', cloudflare: 'Cloudflare',
  digitalocean: 'DigitalOcean', 'on-prem': 'On premises', onprem: 'On premises', vmware: 'VMware', openshift: 'OpenShift',
};

/**
 * What a box offers for going up and down the levels: the thing it is part of, and the things inside it.
 * Choosing one opens its own box in whichever view draws it.
 */
export function levels(model: Model, e: Element | undefined): GNode['sections'] {
  if (!e) return undefined;
  const shown = (p: string | undefined) => (p === undefined ? undefined : model.elements.get(p));
  const drawn = (x: Element | undefined): x is Element => x !== undefined && (x.group === 'software' || x.group === 'actor');
  const target = (x: Element) => clean(`${x.path}|${x.title ?? x.id}`);
  const up = [shown(e.parent)].filter(drawn), down = e.children.map((c) => shown(c)).filter(drawn).slice(0, 40);
  const out: NonNullable<GNode['sections']> = [];
  if (up.length) out.push({ title: 'Contained in', lines: up.map((x) => clean(x.title ?? x.id)), targets: up.map(target) });
  if (down.length) out.push({ title: 'Opens into', lines: down.map((x) => clean(x.title ?? x.id)), targets: down.map(target) });
  return out.length ? out : undefined;
}

export function graphOf(model: Model, view: ComputedView): Graph {
  const els = model.elements;
  const ids = new Map<string, string>();
  const nodes: GNode[] = [];
  const name = (p: string) => clean(els.get(p)?.title ?? els.get(p)?.id ?? p);
  const add = (path: string, chain?: GNode['chain']) => {
    const known = ids.get(path);
    if (known) return known;
    const e = els.get(path);
    const id = `n${ids.size}`;
    ids.set(path, id);
    nodes.push({
      id, path, label: name(path), kind: e?.kind ?? 'element', technology: clean(e?.technology),
      description: clean(e?.description), external: !!e && (e.readOnly || e.kind === 'external'), image: e?.icon === undefined ? undefined : model.iconPack?.[iconKey(e.icon)],
      group: chain?.at(-1)!.label, chain, lane: e?.pod ? name(e.pod) : 'Unowned', shape: e?.shape, icon: e?.icon, sections: levels(model, e),
    });
    return id;
  };
  const edges: GEdge[] = [];
  if (view.type === 'deployment') {
    // One node per placement: the same element can run in several places.
    // Each level that holds the node is a boundary: the region, the zone, the cluster, the node itself.
    // The provider is the nearest `provider` on the node or above it, in its usual name when it has one.
    const providerOf = (path: string) => {
      for (let at = els.get(path); at; at = els.get(at.parent!)) {
        const value = at.properties.provider;
        if (value !== undefined) return clean(PROVIDERS[String(value).toLowerCase()] ?? String(value));
      }
      return undefined;
    };
    const chainOf = (path: string) => {
      const chain: NonNullable<GNode['chain']> = [];
      for (let at = els.get(path); at && at.kind !== 'deployment'; at = els.get(at.parent!)) chain.unshift({ label: name(at.path), path: at.path, shape: at.shape, icon: at.icon });
      const provider = providerOf(path);
      if (provider && chain[0]) chain[0] = { ...chain[0], label: `${provider} · ${chain[0].label}` };
      return chain;
    };
    for (const p of view.placements ?? []) {
      const chain = chainOf(p.node);
      const capacity = [p.replicas && `×${p.replicas}`, p.scaling && clean(p.scaling), p.size && clean(p.size)].filter(Boolean).join(' · ') || undefined;
      const id = add(p.element, chain);
      const node = nodes.find((n) => n.id === id)!;
      const groupShape = els.get(p.node)!.shape;
      if (node.chain!.at(-1)!.path !== p.node) {
        const copy = { ...node, id: `n${nodes.length}`, group: name(p.node), groupShape, chain, capacity };
        ids.set(`${p.element}@${p.node}`, copy.id);
        nodes.push(copy);
      } else { node.groupShape = groupShape; node.capacity = capacity; }
    }
  } else {
    const scope = view.scope ? els.get(view.scope) : undefined;
    for (const e of view.elements) add(e.path, scope && e.path.startsWith(scope.path + '.') ? [{ label: name(scope.path), path: scope.path, shape: scope.shape, icon: scope.icon }] : undefined);
    for (const e of view.edges) {
      edges.push({ from: add(e.source), to: add(e.target), label: clean(e.label ?? (e.async ? 'publishes/subscribes' : e.type && e.type !== 'uses' ? RELATION_NAMES[e.type].forward.toLowerCase() : 'uses')), async: e.async, step: e.step });
    }
  }
  return { name: fileName(view.id), title: clean(view.title), view, nodes, edges };
}

/** Saved views replace the default system views, so a format may need one that nobody saved. */
function containerViews(model: Model): ComputedView[] {
  return [...model.elements.values()]
    .filter((e) => e.kind === 'system' && !e.readOnly)
    .map((e) => computeView(model, { type: 'container', scope: e.path }));
}

export function graphs(model: Model, viewId: string | undefined, notes: MappingNote[], want: (v: ComputedView) => boolean): Graph[] {
  let views = allViews(model).filter((v) => (!viewId || v.id === viewId) && want(v));
  if (!viewId && !views.length) views = containerViews(model).filter(want);
  const out = views.map((v) => graphOf(model, v)).filter((g) => g.nodes.length);
  if (!out.length) notes.push({ level: 'info', item: viewId ?? model.workspace.id ?? 'workspace', message: 'no view of the type this format draws' });
  return out;
}

/** Entities for class and ER diagrams, from Topo `schema` blocks and from the schemas in OpenAPI, AsyncAPI and JSON Schema files. */
export function entities(model: Model, notes: MappingNote[]): Entity[] {
  const safe = (s: string) => s.replace(/\W/g, '_');
  const schemas = [...model.elements.values()].filter((e) => e.kind === 'schema' && e.fields?.length);
  const ids = new Map(schemas.map((s) => [s.id, safe(s.id)]));
  const owners = [...model.elements.values()].filter((e) => e.contract?.schemas.some((s) => s.fields.length));
  if (!schemas.length && !owners.length) notes.push({ level: 'info', item: model.workspace.id ?? 'workspace', message: 'no schema blocks with fields, and no schemas in contract files; class and ER diagrams need them' });
  const own = schemas.map((s): Entity => ({
    id: ids.get(s.id)!,
    path: s.path,
    name: clean(s.id),
    fields: s.fields!.map((f) => ({
      name: safe(f.name), type: safe(f.type),
      array: f.array, required: f.modifiers.includes('required'), ref: ids.get(f.type),
    })),
  }));
  const fromFiles = owners.flatMap((el) => {
    const prefix = `${safe(el.id)}_`, named = el.contract!.schemas.filter((s) => s.fields.length);
    const known = new Set(named.map((s) => s.name));
    return named.map((s): Entity => ({
      id: prefix + safe(s.name), path: el.path, name: `${clean(el.id)}.${clean(s.name)}`, title: clean(s.name), source: `${el.contract!.format} · ${clean(el.id)}`,
      fields: s.fields.map((f) => ({ name: safe(f.name), type: safe(f.type), array: f.array, required: f.required, ref: f.ref && known.has(f.ref) ? prefix + safe(f.ref) : undefined })),
    }));
  });
  return [...own, ...fromFiles];
}

/** The most fields listed in a box; the rest are counted. */
const MAX_ROWS = 14;
/** One line per field: `#` marks the key, `>` a reference to another schema, `*` a required field. */
function fieldRows(e: Entity): string[] {
  const row = (f: Entity['fields'][number]) => `${f.name === 'id' ? '#' : f.ref ? '>' : ' '} ${f.name}: ${f.type}${f.array ? '[]' : ''}${f.required ? ' *' : ''}`;
  const shown = e.fields.slice(0, MAX_ROWS).map(row);
  return e.fields.length > MAX_ROWS ? [...shown, `… and ${e.fields.length - MAX_ROWS} more`] : shown;
}

/** The data model as a drawing: one box per `schema` with fields, and a connector for each field that refers to another. */
export function dataModel(model: Model): Drawable | undefined {
  const es = entities(model, []);
  if (!es.length) return undefined;
  const id = new Map(es.map((e, i) => [e.id, `n${i}`]));
  return {
    name: 'data-model', title: 'Data model',
    nodes: es.map((e, i) => ({
      id: `n${i}`, path: e.path, label: e.title ?? e.name, kind: 'schema', technology: e.source ?? `${e.fields.length} field${e.fields.length === 1 ? '' : 's'}`,
      description: e.fields.map((f) => `${f.name}: ${f.type}${f.array ? '[]' : ''}`).join(', '), external: false, lane: '', shape: 'database',
      rows: fieldRows(e),
    })),
    edges: es.flatMap((e) => e.fields.filter((f) => f.ref).map((f) => ({ from: id.get(e.id)!, to: id.get(f.ref!)!, label: f.name, async: false }))),
  };
}

/**
 * The event catalogue as a drawing: one box per event with its payload fields, joined to the elements that
 * publish it and the ones that consume it. The same event on the same channel in two contracts is one box.
 */
export function eventCatalogue(model: Model): Drawable | undefined {
  const nodes: GNode[] = [], edges: GEdge[] = [], index = new Map<string, string>();
  const box = (key: string, make: (id: string) => GNode) => {
    if (!index.has(key)) { index.set(key, `n${nodes.length}`); nodes.push(make(index.get(key)!)); }
    return index.get(key)!;
  };
  for (const el of model.elements.values()) {
    for (const ev of el.contract?.events ?? []) {
      const fields = ev.payload.map((f): Entity['fields'][number] => ({ name: f.name, type: f.type, array: f.array, required: f.required, ref: f.ref }));
      const event = box(`event|${ev.channel}|${ev.message}`, (id) => ({
        id, path: el.path, label: clean(ev.message), kind: 'events', technology: clean(ev.channel), description: fields.map((f) => `${f.name}: ${f.type}${f.array ? '[]' : ''}`).join(', '),
        external: false, lane: '', shape: 'topic', rows: fieldRows({ id, path: el.path, name: ev.message, fields }),
      }));
      const element = (e: Model['elements'] extends Map<string, infer V> ? V : never) =>
        box(`element|${e.path}`, (id) => ({ id, path: e.path, label: clean(e.title ?? e.id), kind: e.kind, technology: '', description: clean(e.description), external: false, lane: '', shape: e.shape, icon: e.icon }));
      const link = (from: string, to: string, label: string) => {
        if (!edges.some((x) => x.from === from && x.to === to)) edges.push({ from, to, label, async: true });
      };
      // The container that provides the contract publishes or consumes it; whoever has an async relationship to it consumes.
      const owner = model.elements.get(el.parent ?? '') ?? el;
      if (ev.action === 'send') link(element(owner), event, 'publishes');
      else link(event, element(owner), 'consumes');
      // Where the data comes from: what the publisher keeps its data in.
      for (const r of model.relationships) {
        const store = model.elements.get(r.target);
        if (ev.action === 'send' && r.source === owner.path && store?.kind === 'datastore') link(element(store), element(owner), 'data from');
      }
      for (const r of model.relationships) {
        const reader = model.elements.get(r.source);
        if (ev.action === 'send' && reader && r.source !== owner.path && r.async && r.target === el.path && (r.member === undefined || r.member === ev.message || r.member === ev.channel)) link(event, element(reader), 'consumes');
      }
    }
  }
  return nodes.length ? { name: 'event-catalogue', title: 'Event catalogue', nodes, edges, lineage: true } : undefined;
}

/** The most operations listed in an API box; the rest are counted. */
const MAX_OPERATIONS = 14;

/**
 * The API catalogue as a drawing: one box per OpenAPI contract listing its operations and what they answer,
 * the elements that call it, the container that serves it and the datastores behind that container.
 */
export function apiCatalogue(model: Model): Drawable | undefined {
  const nodes: GNode[] = [], edges: GEdge[] = [], index = new Map<string, string>();
  const box = (key: string, make: (id: string) => GNode) => {
    if (!index.has(key)) { index.set(key, `n${nodes.length}`); nodes.push(make(index.get(key)!)); }
    return index.get(key)!;
  };
  const element = (e: Model['elements'] extends Map<string, infer V> ? V : never) =>
    box(`element|${e.path}`, (id) => ({ id, path: e.path, label: clean(e.title ?? e.id), kind: e.kind, technology: '', description: clean(e.description), external: false, lane: '', shape: e.shape, icon: e.icon }));
  const link = (from: string, to: string, label: string) => {
    if (!edges.some((x) => x.from === from && x.to === to && x.label === label)) edges.push({ from, to, label, async: false });
  };
  for (const el of model.elements.values()) {
    const ops = el.contract?.operations ?? [];
    if (!ops.length) continue;
    const rows = ops.slice(0, MAX_OPERATIONS).map((o) => `${o.method} ${o.path}${o.responses.length ? ` > ${o.responses.map((r) => r.status).join(',')}` : ''}`);
    if (ops.length > MAX_OPERATIONS) rows.push(`… and ${ops.length - MAX_OPERATIONS} more`);
    const api = box(`api|${el.path}`, (id) => ({
      id, path: el.path, label: clean(el.title ?? el.contract!.title ?? el.id), kind: 'api', technology: `${ops.length} operation${ops.length === 1 ? '' : 's'}${el.contract!.version ? ` · v${el.contract!.version}` : ''}`,
      description: ops.map((o) => `${o.method} ${o.path}${o.summary ? `: ${o.summary}` : ''}`).join('; '), external: false, lane: '', shape: el.shape, icon: el.icon, rows,
      sections: [{ title: 'Operations (choose one to open it)', lines: ops.map((o) => clean(`${o.method} ${o.path}${o.summary ? ` — ${o.summary}` : ''}`)), targets: ops.map((o) => clean(`${el.path}|${o.method} ${o.path}`)) }],
    }));
    const owner = model.elements.get(el.parent ?? '') ?? el;
    if (owner !== el) {
      link(api, element(owner), 'served by');
      for (const r of model.relationships) {
        const store = model.elements.get(r.target);
        if (r.source === owner.path && store?.kind === 'datastore') link(element(owner), element(store), 'stores in');
      }
    }
    for (const r of model.relationships) {
      const caller = model.elements.get(r.source);
      if (caller && !r.async && r.target === el.path && r.source !== owner.path) link(element(caller), api, r.member ?? r.label ?? 'calls');
    }
  }
  return nodes.length ? { name: 'api-catalogue', title: 'API catalogue', nodes, edges, lineage: true } : undefined;
}

/** Words wrapped into lines of at most `width` characters. */
function wrap(text: string, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    if (lines.length && lines.at(-1)!.length + 1 + word.length <= width) lines[lines.length - 1] += ` ${word}`;
    else lines.push(word);
  }
  return lines;
}

/**
 * The rules as a drawing: one box per rule saying what it denies or requires and how many things break it,
 * joined to each element that breaks it.
 */
export function ruleCatalogue(model: Model): Drawable | undefined {
  const rules = [...model.elements.values()].filter((e) => e.kind === 'rule' && e.rule);
  if (!rules.length) return undefined;
  const hits = ruleHits(model);
  const nodes: GNode[] = [], edges: GEdge[] = [], index = new Map<string, string>();
  const element = (path: string) => {
    if (!index.has(path)) {
      const e = model.elements.get(path)!;
      index.set(path, `n${nodes.length}`);
      nodes.push({ id: index.get(path)!, path, label: clean(e.title ?? e.id), kind: e.kind, technology: '', description: clean(e.description), external: false, lane: '', shape: e.shape, icon: e.icon });
    }
    return index.get(path)!;
  };
  for (const el of rules) {
    const r = el.rule!, broken = [...new Set(hits.get(el.path) ?? [])];
    const id = `n${nodes.length}`;
    nodes.push({
      id, path: el.path, label: clean(el.id), kind: 'rule', technology: `${r.severity} · ${r.mode} ${r.subject === 'element' ? 'element' : 'link'}`,
      description: [r.when ? `when ${r.when}` : '', `${r.mode === 'deny' ? 'deny where' : 'require'} ${r.where}`].filter(Boolean).join(' '),
      external: false, lane: '', shape: 'certificate',
      rows: [...(el.title ? [...wrap(el.title, 28), ''] : []), ...(r.when ? wrap(`when ${r.when}`, 28) : []), ...wrap(`${r.mode === 'deny' ? 'deny where' : 'require'} ${r.where}`, 28), broken.length ? `${broken.length} breaking it` : 'nothing breaks it'].map(clean),
    });
    index.set(`rule|${el.path}`, id);
    for (const path of broken) edges.push({ from: id, to: element(path), label: 'breaks', async: false });
  }
  return { name: 'rule-catalogue', title: 'Rules', nodes, edges, lineage: true };
}

/** The four kinds of team in Team Topologies. A team is tagged with one of them. */
const TEAM_TYPES = new Set(['stream-aligned', 'platform', 'enabling', 'complicated-subsystem']);
/** The colours the Team Topologies books use for each kind of team, so the picture reads at once. */
const TEAM_TINTS: Record<string, string> = { 'stream-aligned': '#fff1b0', platform: '#cfe3f7', enabling: '#e4d8f5', 'complicated-subsystem': '#f8d2d2' };
/** How teams work together. Collaboration is drawn heavy, facilitating dotted, and x-as-a-service as a plain line. */
const modeStyle = (label: string | undefined): { style?: 'heavy' | 'dotted' } => {
  const mode = (label ?? '').toLowerCase();
  return mode.includes('collaborat') ? { style: 'heavy' } : mode.includes('facilitat') ? { style: 'dotted' } : {};
};

/**
 * The teams as a drawing: one box for each team, saying what kind of team it is (from its tags) and which systems it owns,
 * joined by the relationships written between teams, such as `collaboration`, `x-as-a-service` or `facilitating`.
 */
export function teamTopology(model: Model): Drawable | undefined {
  const teams = [...model.elements.values()].filter((e) => e.kind === 'team');
  if (!teams.length) return undefined;
  const typeOf = (t: Element) => t.tags.find((x) => TEAM_TYPES.has(x));
  // Stream-aligned teams at the top and platform teams along the bottom, as in the Team Topologies books.
  const order = ['stream-aligned', 'enabling', 'complicated-subsystem', 'platform'];
  const rank = (t: Element) => { const i = order.indexOf(typeOf(t) ?? ''); return i < 0 ? order.length : i; };
  const sorted = [...teams].sort((u, v) => rank(u) - rank(v) || (u.path < v.path ? -1 : 1));
  const ids = new Map(sorted.map((t, i) => [t.path, `n${i}`]));
  const nodes: GNode[] = sorted.map((t) => {
    const owns = [...model.elements.values()].filter((e) => e.kind === 'system' && e.owner === t.path).map((e) => clean(e.title ?? e.id));
    const type = typeOf(t);
    return {
      id: ids.get(t.path)!, path: t.path, label: clean(t.title ?? t.id), kind: 'team', technology: type ?? 'team',
      description: clean(t.description), external: false, lane: '', shape: t.shape, icon: t.icon, ...(owns.length ? { rows: ['Owns', ...owns] } : {}),
      ...(type ? { tint: TEAM_TINTS[type] } : {}),
    };
  });
  const edges: GEdge[] = model.relationships.filter((r) => ids.has(r.source) && ids.has(r.target))
    .map((r) => ({ from: ids.get(r.source)!, to: ids.get(r.target)!, label: clean(r.label ?? 'works with'), async: false, ...modeStyle(r.label) }));
  return { name: 'team-topology', title: 'Team topology', nodes, edges, lineage: true };
}

/**
 * The architecture layers as a drawing: a band for each layer, top to bottom, with a box for each element that says `layer`.
 * A connector between two things inside different boxes is drawn between the boxes that hold them.
 */
export function layerView(model: Model): Drawable | undefined {
  const names = layerNames(model);
  if (names.length < 2) return undefined;
  const nodes: GNode[] = [], index = new Map<string, string>();
  for (const name of names) {
    for (const e of model.elements.values()) {
      if (layerOwner(model, e.path) !== e.path || (e.properties.layer?.[0] as string | undefined)?.trim() !== name) continue;
      index.set(e.path, `n${nodes.length}`);
      nodes.push({
        id: index.get(e.path)!, path: e.path, label: clean(e.title ?? e.id), kind: e.kind, technology: clean(e.technology), description: clean(e.description), external: false, lane: '',
        shape: e.shape, icon: e.icon, sections: levels(model, e), group: layerTitle(name), chain: [{ label: layerTitle(name), path: `layers.${String(names.indexOf(name)).padStart(2, '0')}` }],
      });
    }
  }
  const edges: GEdge[] = [], seen = new Set<string>();
  for (const r of model.relationships) {
    if (r.flow) continue;
    const from = layerOwner(model, r.source), to = layerOwner(model, r.target);
    if (from === undefined || to === undefined || from === to) continue;
    const key = `${from}|${to}|${r.async}`;
    if (seen.has(key)) continue;
    seen.add(key);
    edges.push({ from: index.get(from)!, to: index.get(to)!, label: clean(r.label), async: r.async });
  }
  return { name: 'layers', title: 'Architecture layers', nodes, edges, lineage: true, layered: true };
}

/** What the panel on the right says about an operation, in the order Swagger UI does. */
function operationSections(owner: { path: string; title?: string; id: string }, contract: ContractInfo, o: ContractOperation): NonNullable<GNode['sections']> {
  const out: NonNullable<GNode['sections']> = [];
  const add = (title: string, lines: string[]) => { if (lines.length) out.push({ title, lines: lines.map(clean) }); };
  const fields = (name: string) => (contract.schemas.find((s) => s.name === name)?.fields ?? []).map((f) => `${f.name}: ${f.type}${f.array ? '[]' : ''}${f.required ? ' *' : ''}`);
  add('Summary', [o.summary ?? '', o.description ?? ''].filter(Boolean));
  add('Operation', [o.operationId ? `operationId: ${o.operationId}` : '', o.tags.length ? `tags: ${o.tags.join(', ')}` : '', o.deprecated ? 'deprecated' : ''].filter(Boolean));
  add('Parameters', o.parameters.map((p) => `${p.name} (${p.in}) ${p.type}${p.required ? ' *' : ''}${p.description ? `: ${p.description}` : ''}`));
  add('Request body', o.request || o.requestType ? [`${o.requestType ?? ''} ${o.request ?? ''}`.trim(), ...(o.request ? fields(o.request) : [])] : []);
  add('Responses', o.responses.map((r) => `${r.status} ${r.description ?? ''}${r.type || r.schema ? ` (${[r.type, r.schema].filter(Boolean).join(' ')})` : ''}`.trim()));
  for (const name of new Set(o.responses.map((r) => r.schema).filter((s): s is string => s !== undefined))) add(`Response schema ${name}`, fields(name));
  // The layers below: the schemas this operation uses, and above: the API it belongs to.
  const used = [...new Set([o.request, ...o.responses.map((r) => r.schema)].filter((s): s is string => s !== undefined && contract.schemas.some((x) => x.name === s && x.fields.length)))];
  if (used.length) out.push({ title: 'Schemas in the data model', lines: used.map(clean), targets: used.map((s) => clean(`${owner.path}|${s}`)) });
  out.push({ title: 'Contained in: the API', lines: [clean(owner.title ?? contract.title ?? owner.id)], targets: [clean(`${owner.path}|${owner.title ?? contract.title ?? owner.id}`)] });
  return out;
}

/**
 * The API reference as a drawing, the way Swagger UI lists it: a boundary for each API and a box for each operation,
 * coloured by method, with its summary, what it takes and what it answers.
 */
export function apiReference(model: Model): Drawable | undefined {
  const nodes: GNode[] = [];
  for (const el of model.elements.values()) {
    const chain = [{ label: clean(el.title ?? el.contract?.title ?? el.id), path: el.path, shape: el.shape, icon: el.icon }];
    for (const o of el.contract?.operations ?? []) {
      nodes.push({
        id: `n${nodes.length}`, path: el.path, label: clean(`${o.method} ${o.path}`), kind: o.method.toLowerCase(), technology: clean(o.operationId ?? ''),
        description: clean(o.summary ?? ''), external: false, lane: '', shape: 'api', chain,
        sections: operationSections(el, el.contract!, o),
        rows: [...(o.summary ? wrap(o.summary, 28) : []), ...(o.request ? [`in: ${o.request}`] : []), ...o.responses.slice(0, 6).map((r) => `${r.status} ${r.description ?? ''}${r.schema ? ` > ${r.schema}` : ''}`.trim())].map(clean),
      });
    }
  }
  return nodes.length ? { name: 'api-reference', title: 'API reference', nodes, edges: [] } : undefined;
}

/**
 * The decisions as a drawing: one box per decision record with its status, date, deciders and what it decided,
 * joined to each element it affects.
 */
export function decisionLog(model: Model): Drawable | undefined {
  const decisions = [...model.elements.values()].filter((e) => e.kind === 'decision' && e.decision);
  if (!decisions.length) return undefined;
  const nodes: GNode[] = [], edges: GEdge[] = [], index = new Map<string, string>();
  const element = (path: string) => {
    if (!index.has(path)) {
      const e = model.elements.get(path)!;
      index.set(path, `n${nodes.length}`);
      nodes.push({ id: index.get(path)!, path, label: clean(e.title ?? e.id), kind: e.kind, technology: '', description: clean(e.description), external: false, lane: '', shape: e.shape, icon: e.icon });
    }
    return index.get(path)!;
  };
  for (const el of decisions) {
    const d = el.decision!;
    const id = `n${nodes.length}`;
    nodes.push({
      id, path: el.path, label: clean(/^adr-(\d+)/.exec(el.id)?.[1] ? `ADR ${/^adr-(\d+)/.exec(el.id)![1]}` : el.id), kind: 'decision', technology: d.found ? [d.status, d.date].filter(Boolean).join(' · ') : 'record not found',
      description: clean(d.summary ?? ''), external: false, lane: '', shape: 'ledger',
      rows: [...(d.title ? [...wrap(d.title, 28), ''] : []), ...(d.summary ? wrap(d.summary, 28).slice(0, 5) : []), ...(d.deciders.length ? [`by ${d.deciders.join(', ')}`] : [])].map(clean),
    });
    for (const path of d.affects) edges.push({ from: id, to: element(path), label: 'affects', async: false });
  }
  return { name: 'decision-log', title: 'Decisions', nodes, edges, lineage: true };
}
