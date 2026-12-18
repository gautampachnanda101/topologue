/** Format-neutral pictures of the model that the diagram exporters draw from. */
import { allViews, computeView, type ComputedView, type Model } from '@topologue/core';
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
  /** Shape of the deployment node this box sits in, for the icon on the boundary. */
  groupShape?: string;
  /** Lines listed inside the box under its name, such as the fields of a schema. */
  rows?: string[];
}

export interface GEdge {
  from: string;
  to: string;
  label: string;
  async: boolean;
  step?: number;
}

export interface Graph {
  name: string;
  title: string;
  view: ComputedView;
  nodes: GNode[];
  edges: GEdge[];
}

/** What a drawing needs: the boxes and connectors, without the view they came from. */
export type Drawable = Pick<Graph, 'name' | 'title' | 'nodes' | 'edges'>;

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

export function graphOf(model: Model, view: ComputedView): Graph {
  const els = model.elements;
  const ids = new Map<string, string>();
  const nodes: GNode[] = [];
  const name = (p: string) => clean(els.get(p)?.title ?? els.get(p)?.id ?? p);
  const add = (path: string, group?: string) => {
    const known = ids.get(path);
    if (known) return known;
    const e = els.get(path);
    const id = `n${ids.size}`;
    ids.set(path, id);
    nodes.push({
      id, path, label: name(path), kind: e?.kind ?? 'element', technology: clean(e?.technology),
      description: clean(e?.description), external: !!e && (e.readOnly || e.kind === 'external'),
      group, lane: e?.pod ? name(e.pod) : 'Unowned', shape: e?.shape,
    });
    return id;
  };
  const edges: GEdge[] = [];
  if (view.type === 'deployment') {
    // One node per placement: the same element can run in several places.
    for (const p of view.placements ?? []) {
      const id = add(p.element, name(p.node));
      const node = nodes.find((n) => n.id === id)!;
      const groupShape = els.get(p.node)!.shape;
      if (node.group !== name(p.node)) {
        const copy = { ...node, id: `n${nodes.length}`, group: name(p.node), groupShape };
        ids.set(`${p.element}@${p.node}`, copy.id);
        nodes.push(copy);
      } else node.groupShape = groupShape;
    }
  } else {
    const scope = view.scope ? els.get(view.scope) : undefined;
    for (const e of view.elements) add(e.path, scope && e.path.startsWith(scope.path + '.') ? name(scope.path) : undefined);
    for (const e of view.edges) {
      edges.push({ from: add(e.source), to: add(e.target), label: clean(e.label ?? (e.async ? 'publishes/subscribes' : 'uses')), async: e.async, step: e.step });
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
  const safe = (s: string) => s.replace(/[^A-Za-z0-9_]/g, '_');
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
        box(`element|${e.path}`, (id) => ({ id, path: e.path, label: clean(e.title ?? e.id), kind: e.kind, technology: '', description: clean(e.description), external: false, lane: '', shape: e.shape }));
      const link = (from: string, to: string, label: string) => {
        if (!edges.some((x) => x.from === from && x.to === to)) edges.push({ from, to, label, async: true });
      };
      // The container that provides the contract publishes or consumes it; whoever has an async relationship to it consumes.
      const owner = model.elements.get(el.parent ?? '') ?? el;
      if (ev.action === 'send') link(element(owner), event, 'publishes');
      else link(event, element(owner), 'consumes');
      for (const r of model.relationships) {
        const reader = model.elements.get(r.source);
        if (ev.action === 'send' && reader && r.source !== owner.path && r.async && r.target === el.path && (r.member === undefined || r.member === ev.message || r.member === ev.channel)) link(event, element(reader), 'consumes');
      }
    }
  }
  return nodes.length ? { name: 'event-catalogue', title: 'Event catalogue', nodes, edges } : undefined;
}
