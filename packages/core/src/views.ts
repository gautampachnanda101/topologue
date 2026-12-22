import { CONTRACT_KINDS, type Element, type Model, type Relationship } from './model.js';
import { isRelationType, linksOf, neighbourhood, type Direction, type RelationType } from './relations.js';
import { elementAttrs, evaluate, parseCondition } from './rules.js';

export type ViewType = 'landscape' | 'context' | 'container' | 'component' | 'dynamic' | 'deployment' | 'neighbourhood';

export interface ViewEdge {
  source: string;
  target: string;
  label?: string;
  async: boolean;
  technology?: string;
  /** Underlying relationships merged into this edge. */
  relationships: string[];
  step?: number;
  /** Neighbourhood views: the kind of connection this is. */
  type?: RelationType;
}

export interface ComputedView {
  id: string;
  title: string;
  type: ViewType;
  scope?: string;
  elements: Element[];
  edges: ViewEdge[];
  /** Deployment views: node → elements placed on it. */
  placements?: { node: string; element: string; replicas?: number; scaling?: string; size?: string }[];
}

const PEOPLE = new Set(['person']);
const TOPLEVEL = new Set(['system', 'external']);
const CONTAINERS = new Set(['container', 'datastore', 'queue', 'website', 'library']);

/**
 * Computes the elements and (lifted) edges for a C4-style view.
 * Relationships between hidden descendants are lifted to the nearest visible ancestor;
 * relationships to a contract are drawn to the element that provides it.
 */
export interface ViewSpec { id?: string; title?: string; type: ViewType; scope?: string; include?: string[]; exclude?: string[]; direction?: string; hops?: number | 'all'; follow?: string[] }

export function computeView(model: Model, spec: ViewSpec): ComputedView {
  const els = model.elements;
  const scopeEl = spec.scope ? els.get(spec.scope) : undefined;
  if (spec.type === 'neighbourhood') return neighbourhoodView(model, spec);
  const visible = new Set<string>();
  const add = (p: string | undefined) => p && els.has(p) && visible.add(p);
  const all = [...els.values()];

  switch (spec.type) {
    case 'landscape':
      for (const e of all) if (PEOPLE.has(e.kind) || TOPLEVEL.has(e.kind)) add(e.path);
      break;
    case 'context':
    case 'container':
    case 'component': {
      if (!scopeEl) break;
      if (spec.type === 'context') add(scopeEl.path);
      else for (const c of scopeEl.children) {
        const k = els.get(c)!.kind;
        if (spec.type === 'container' ? CONTAINERS.has(k) : k === 'component') add(c);
      }
      break;
    }
    case 'dynamic':
      break;
    case 'deployment':
      break;
  }

  // Representative of any element within the view: itself, or nearest visible ancestor,
  // or (for neighbours outside the scope) its top-level system / person.
  const insideScope = (p: string) => scopeEl && (p === scopeEl.path || p.startsWith(scopeEl.path + '.'));
  const outsideRep = (p: string): string | undefined => {
    const e = els.get(p);
    if (!e) return undefined;
    if (PEOPLE.has(e.kind)) return p;
    return e.system ?? (TOPLEVEL.has(e.kind) ? p : undefined);
  };
  const rep = (p: string): string | undefined => {
    let cur: string | undefined = p;
    const e = els.get(p);
    if (e && CONTRACT_KINDS.has(e.kind) && e.parent) cur = e.parent;
    for (let x: string | undefined = cur; x; x = els.get(x)?.parent) if (visible.has(x)) return x;
    if (spec.type === 'landscape' || !insideScope(p)) return outsideRep(cur);
    return undefined;
  };

  const edges = new Map<string, ViewEdge>();
  const rels: Relationship[] = spec.type === 'dynamic'
    ? model.relationships.filter((r) => r.flow === spec.scope).sort((a, b) => (a.step ?? 0) - (b.step ?? 0))
    : model.relationships.filter((r) => !r.flow);
  for (const r of rels) {
    if (!r.source || !r.target) continue;
    if (spec.type === 'dynamic') {
      const s = repDynamic(model, r.source);
      const t = repDynamic(model, r.target);
      visible.add(s);
      visible.add(t);
      edges.set(r.id, { source: s, target: t, label: r.label ?? r.member, async: r.async, relationships: [r.id], step: r.step });
      continue;
    }
    const s = rep(r.source);
    const t = rep(r.target);
    if (!s || !t || s === t) continue;
    // In context/container/component views only show edges touching the scope.
    if (spec.type !== 'landscape' && scopeEl && !insideScope(r.source) && !insideScope(r.target)) continue;
    visible.add(s);
    visible.add(t);
    const key = `${s}|${t}|${r.async}`;
    const existing = edges.get(key);
    if (existing) {
      existing.relationships.push(r.id);
      if (r.label && existing.label !== r.label && existing.relationships.length > 1) existing.label = existing.label ?? r.label;
    } else edges.set(key, { source: s, target: t, label: r.label ?? r.member, async: r.async, technology: r.properties.protocol as string | undefined, relationships: [r.id] });
  }

  let elements = [...visible].map((p) => els.get(p)!).filter(Boolean);
  const filter = (conds: string[] | undefined, keep: boolean) => {
    for (const c of conds ?? []) {
      const expr = parseCondition(c);
      elements = elements.filter((e) => evaluate(expr, elementAttrs(e)) === keep);
    }
  };
  filter(spec.include, true);
  filter(spec.exclude, false);
  const kept = new Set(elements.map((e) => e.path));
  const view: ComputedView = {
    id: spec.id ?? `${spec.type}${spec.scope ? '-' + spec.scope : ''}`,
    title: spec.title ?? `${spec.type[0]!.toUpperCase()}${spec.type.slice(1)}${scopeEl ? ': ' + (scopeEl.title ?? scopeEl.id) : ''}`,
    type: spec.type, scope: spec.scope,
    elements: elements.sort((a, b) => a.path.localeCompare(b.path)),
    edges: [...edges.values()].filter((e) => kept.has(e.source) && kept.has(e.target)),
  };
  if (spec.type === 'deployment') {
    const root = spec.scope;
    view.placements = model.placements.filter((p) => !root || p.node === root || p.node.startsWith(root + '.'));
    view.elements = all.filter((e) => e.group === 'deployment' && (!root || e.path === root || e.path.startsWith(root + '.')));
  }
  return view;
}

/** The kinds of connection a neighbourhood diagram follows when it does not say, and the ones the page starts with. */
export const DRAWN_BY_DEFAULT: RelationType[] = ['uses', 'depends-on'];

/** Everything within some steps of one element: the elements, and the connections between them, with their types. */
function neighbourhoodView(model: Model, spec: ViewSpec): ComputedView {
  const scope = spec.scope && model.elements.has(spec.scope) ? spec.scope : undefined;
  // A picture of what talks to what: nesting, owners and deployment are left out unless asked for.
  const follow = spec.follow?.filter(isRelationType) ?? DRAWN_BY_DEFAULT;
  const found = scope ? neighbourhood(linksOf(model), scope, {
    direction: spec.direction as Direction | undefined,
    hops: spec.hops === 'all' ? Infinity : spec.hops,
    follow,
  }) : [];
  const kept = new Set(found.map((n) => n.path));
  const edges = new Map<string, ViewEdge>();
  for (const l of scope ? linksOf(model) : []) {
    if (!kept.has(l.source) || !kept.has(l.target) || !follow.includes(l.type)) continue;
    const key = `${l.source}|${l.target}|${l.type}|${l.label ?? ''}`;
    if (!edges.has(key)) edges.set(key, { source: l.source, target: l.target, label: l.label, async: l.async, relationships: [], type: l.type });
  }
  const scopeEl = scope ? model.elements.get(scope) : undefined;
  return {
    id: spec.id ?? `neighbourhood${scope ? '-' + scope : ''}`,
    title: spec.title ?? `Around ${scopeEl ? scopeEl.title ?? scopeEl.id : 'nothing'}`,
    type: 'neighbourhood', scope: spec.scope,
    elements: [...kept].map((p) => model.elements.get(p)!).sort((a, b) => a.path.localeCompare(b.path)),
    edges: [...edges.values()],
  };
}

/** In dynamic views event contracts stay visible as channels; APIs collapse into their provider. */
function repDynamic(model: Model, p: string): string {
  const e = model.elements.get(p);
  return e && e.kind === 'api' && e.parent ? e.parent : p;
}

/**
 * All views. Saved `view` elements replace the default landscape and system views. Every flow, deployment,
 * system with containers and container with components is still drawn unless a saved view already covers it.
 * A saved neighbourhood view is added after the others and replaces nothing.
 */
export function allViews(model: Model): ComputedView[] {
  const elements = [...model.elements.values()];
  const compute = (v: Element) => computeView(model, { id: v.id, title: v.title, type: v.view!.type as ViewType, scope: v.view!.scope, include: v.view!.include, exclude: v.view!.exclude, direction: v.view!.direction, hops: v.view!.hops, follow: v.view!.follow });
  const saved = elements.filter((e) => e.kind === 'view' && e.view);
  // A neighbourhood view is one more picture, so it does not replace the automatic ones, and it comes last.
  const out: ComputedView[] = saved.filter((e) => e.view!.type !== 'neighbourhood').map(compute);
  if (!out.length) {
    out.push(computeView(model, { type: 'landscape', id: 'landscape', title: 'System landscape' }));
    for (const s of elements) if (s.kind === 'system' && !s.readOnly) {
      out.push(computeView(model, { type: 'context', scope: s.path }));
      out.push(computeView(model, { type: 'container', scope: s.path }));
    }
  }
  // Whatever a saved view does not cover is still drawn: a system's containers and a container's components.
  for (const e of elements) {
    if (e.readOnly) continue;
    const kids = e.children.map((c) => model.elements.get(c)!.kind);
    const type: ViewType | undefined = e.kind === 'system' && kids.some((k) => CONTAINERS.has(k)) ? 'container' : e.kind === 'container' && kids.includes('component') ? 'component' : undefined;
    if (type && !out.some((v) => v.type === type && v.scope === e.path)) out.push(computeView(model, { type, scope: e.path }));
  }
  for (const e of elements) {
    const type: ViewType | undefined = e.kind === 'flow' ? 'dynamic' : e.kind === 'deployment' ? 'deployment' : undefined;
    if (!type || out.some((v) => v.type === type && v.scope === e.path)) continue;
    const id = out.some((v) => v.id === e.id) ? `${type}-${e.path}` : e.id;
    out.push(computeView(model, { type, scope: e.path, id, title: e.title }));
  }
  out.push(...saved.filter((e) => e.view!.type === 'neighbourhood').map(compute));
  return out;
}
