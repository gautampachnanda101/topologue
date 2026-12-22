/** The kinds of connection between two elements, and how to follow them up and down from one element. */
import type { Model, Relationship } from './model.js';

/** `uses` is the default for an arrow. The others are written as `type=...` on an arrow, or implied by nesting, `owner` and `run`. */
export const RELATION_TYPES = ['uses', 'depends-on', 'part-of', 'owned-by', 'runs-on'] as const;
export type RelationType = (typeof RELATION_TYPES)[number];

/** What each type is called going from the source to the target, and from the target back to the source. */
export const RELATION_NAMES: Record<RelationType, { forward: string; backward: string }> = {
  uses: { forward: 'Connects to', backward: 'Used by' },
  'depends-on': { forward: 'Depends on', backward: 'Needed by' },
  'part-of': { forward: 'Part of', backward: 'Has parts' },
  'owned-by': { forward: 'Owned by', backward: 'Owns' },
  'runs-on': { forward: 'Runs on', backward: 'Runs' },
};

/** One connection, written or implied. The source is the one that uses, depends on, is part of, is owned by or runs on the target. */
export interface Link {
  source: string;
  target: string;
  type: RelationType;
  label?: string;
  async: boolean;
  /** True when no arrow was written: it comes from nesting, `owner` or `run`. */
  implied: boolean;
}

export const isRelationType = (value: unknown): value is RelationType => typeof value === 'string' && (RELATION_TYPES as readonly string[]).includes(value);

/** The type written on an arrow, or `uses`. Anything that is not a type counts as `uses`; the checker reports it. */
export function relationType(r: Pick<Relationship, 'properties'>): RelationType {
  const written = r.properties.type;
  const value = Array.isArray(written) ? written[0] : written;
  return isRelationType(value) ? value : 'uses';
}

/** Every connection in the model between elements that exist: written arrows (not the steps of a flow), nesting, `owner` and `run`. */
export function linksOf(model: Model): Link[] {
  const links: Link[] = [];
  for (const r of model.relationships) {
    if (r.flow || !model.elements.has(r.source) || !model.elements.has(r.target)) continue;
    links.push({ source: r.source, target: r.target, type: relationType(r), label: r.label, async: r.async, implied: false });
  }
  for (const e of model.elements.values()) {
    if (e.parent && model.elements.has(e.parent)) links.push({ source: e.path, target: e.parent, type: 'part-of', async: false, implied: true });
    if (e.ownerExplicit && e.owner && e.owner !== e.path && model.elements.has(e.owner)) links.push({ source: e.path, target: e.owner, type: 'owned-by', async: false, implied: true });
  }
  for (const p of model.placements) {
    if (model.elements.has(p.element) && model.elements.has(p.node)) links.push({ source: p.element, target: p.node, type: 'runs-on', async: false, implied: true });
  }
  return links;
}

export type Direction = 'uses' | 'used-by' | 'both';

export interface NeighbourOptions {
  direction?: Direction;
  /** How many steps to follow; `Infinity` follows everything that can be reached. */
  hops?: number;
  /** Only these types are followed. All of them when left out. */
  follow?: readonly RelationType[];
}

export interface Neighbour {
  path: string;
  /** Steps from the scope: 0 for the scope itself. */
  hops: number;
  /** `uses` when reached by following arrows from the scope, `used-by` when reached backwards. */
  side: 'self' | 'uses' | 'used-by';
  /** The link that was followed to get here, and the element it was followed from. */
  via?: { from: string; link: Link };
}

/** The elements within some steps of one element, with how far each is and which way. Elements are in the order they were reached. The connections of what is inside an element count as the element's. */
export function neighbourhood(links: readonly Link[], scope: string, options: NeighbourOptions = {}): Neighbour[] {
  const direction = options.direction ?? 'both', limit = options.hops ?? 2;
  const follow = new Set<RelationType>(options.follow ?? RELATION_TYPES);
  const usable = links.filter((l) => follow.has(l.type));
  const found = new Map<string, Neighbour>([[scope, { path: scope, hops: 0, side: 'self' }]]);
  for (const side of ['uses', 'used-by'] as const) {
    if (direction !== 'both' && direction !== side) continue;
    const seen = new Set([scope]);
    let edge = [scope];
    for (let hops = 1; hops <= limit && edge.length; hops++) {
      const next: string[] = [];
      for (const from of edge) {
        // What is inside an element counts as the element's own: a system reaches whatever its containers reach.
        const within = (path: string) => path === from || path.startsWith(from + '.');
        for (const link of usable) {
          const to = side === 'uses' ? (within(link.source) && !within(link.target) ? link.target : undefined) : (within(link.target) && !within(link.source) ? link.source : undefined);
          if (to === undefined || seen.has(to)) continue;
          seen.add(to);
          next.push(to);
          if (!found.has(to)) found.set(to, { path: to, hops, side, via: { from, link } });
        }
      }
      edge = next;
    }
  }
  return [...found.values()];
}
