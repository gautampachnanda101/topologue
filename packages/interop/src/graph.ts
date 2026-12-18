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

export interface Entity {
  id: string;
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
      group, lane: e?.pod ? name(e.pod) : 'Unowned',
    });
    return id;
  };
  const edges: GEdge[] = [];
  if (view.type === 'deployment') {
    // One node per placement: the same element can run in several places.
    for (const p of view.placements ?? []) {
      const id = add(p.element, name(p.node));
      const node = nodes.find((n) => n.id === id)!;
      if (node.group !== name(p.node)) {
        const copy = { ...node, id: `n${nodes.length}`, group: name(p.node) };
        ids.set(`${p.element}@${p.node}`, copy.id);
        nodes.push(copy);
      }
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

/** Entities for class and ER diagrams, from Topo `schema` blocks. */
export function entities(model: Model, notes: MappingNote[]): Entity[] {
  const schemas = [...model.elements.values()].filter((e) => e.kind === 'schema' && e.fields?.length);
  const ids = new Map(schemas.map((s) => [s.id, s.id.replace(/[^A-Za-z0-9_]/g, '_')]));
  if (!schemas.length) notes.push({ level: 'info', item: model.workspace.id ?? 'workspace', message: 'no schema blocks with fields; class and ER diagrams need them' });
  return schemas.map((s) => ({
    id: ids.get(s.id)!,
    name: clean(s.id),
    fields: s.fields!.map((f) => ({
      name: f.name.replace(/[^A-Za-z0-9_]/g, '_'), type: f.type.replace(/[^A-Za-z0-9_]/g, '_'),
      array: f.array, required: f.modifiers.includes('required'), ref: ids.get(f.type),
    })),
  }));
}
