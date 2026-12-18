/** Geometry of a view. SVG, PNG and PDF all draw from this, so they match. */
import type { GNode, Graph } from './graph.js';

export const BOX = { w: 200, h: 72 };
const GAP_X = 180, GAP_Y = 48, PAD = 32, HEAD = 48;
export const SPACING = { x: BOX.w + GAP_X, y: BOX.h + GAP_Y };
export const COLOURS = { ink: '#101c24', muted: '#52606b', paper: '#f4f1ea', box: '#ffffff', external: '#eceae5' };
/** Accent bar by kind. The kind is also written in the box, so colour is never the only signal. */
export const accent = (kind: string): string =>
  ({ person: '#8b6915', datastore: '#2e7d4f', queue: '#6a4c93', events: '#6a4c93', website: '#1769aa', api: '#1769aa' })[kind] ?? '#273f4e';

export interface Scene {
  name: string;
  title: string;
  /** Text alternative: every connector, or every box if there are none. */
  description: string;
  width: number;
  height: number;
  nodes: { node: GNode; x: number; y: number; detail: string }[];
  /** Boundaries such as a system or a deployment node, around their members. */
  groups: { label: string; x: number; y: number; width: number; height: number }[];
  edges: {
    from: string;
    to: string;
    /** Cubic Bézier: start, two control points, end. */
    curve: [number, number, number, number, number, number, number, number];
    /** 1 if the arrowhead points right, -1 if left. */
    direction: 1 | -1;
    async: boolean;
    label: string;
    x: number;
    y: number;
    description: string;
  }[];
}

export const fit = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

export function scene(g: Graph, at: Map<string, { x: number; y: number }>): Scene {
  const pos = new Map(g.nodes.map((n) => [n.id, { x: at.get(n.id)!.x + PAD, y: at.get(n.id)!.y + PAD + HEAD }]));
  const name = new Map(g.nodes.map((n) => [n.id, n.label]));
  const edges: Scene['edges'] = g.edges.map((e, i) => {
    const a = pos.get(e.from)!, b = pos.get(e.to)!;
    // Spread the ends so that connectors sharing a box don't sit on top of each other.
    const shift = ((i % 5) - 2) * 9;
    const forward = b.x > a.x, level = b.x === a.x;
    const x1 = forward || level ? a.x + BOX.w : a.x, x2 = forward ? b.x : b.x + BOX.w;
    const y1 = a.y + BOX.h / 2 + shift, y2 = b.y + BOX.h / 2 + shift;
    const bend = level ? GAP_X / 2 : (x2 - x1) / 2;
    const c1 = x1 + bend, c2 = level ? x2 + bend : x2 - bend;
    const step = e.step ? `${e.step}. ` : '';
    return {
      from: e.from, to: e.to, curve: [x1, y1, c1, y1, c2, y2, x2, y2], direction: x2 >= c2 ? 1 : -1, async: e.async,
      label: step + e.label, x: (x1 + 3 * c1 + 3 * c2 + x2) / 8, y: (y1 + y2) / 2 - 6,
      description: `${step}${name.get(e.from)} to ${name.get(e.to)}: ${e.label}${e.async ? ' (asynchronous)' : ''}`,
    };
  });
  const all = [...pos.values()];
  const groups = [...new Set(g.nodes.map((n) => n.group).filter((x): x is string => !!x))].map((label) => {
    const members = g.nodes.filter((n) => n.group === label).map((n) => pos.get(n.id)!);
    const x = Math.min(...members.map((p) => p.x)) - 14, y = Math.min(...members.map((p) => p.y)) - 26;
    return { label, x, y, width: Math.max(...members.map((p) => p.x)) + BOX.w + 14 - x, height: Math.max(...members.map((p) => p.y)) + BOX.h + 14 - y };
  });
  return {
    groups,
    name: g.name, title: g.title,
    description: edges.length ? edges.map((e) => e.description).join('; ') : g.nodes.map((n) => n.label).join(', '),
    width: Math.max(...all.map((p) => p.x)) + BOX.w + PAD,
    height: Math.max(...all.map((p) => p.y)) + BOX.h + PAD,
    nodes: g.nodes.map((node) => ({ node, ...pos.get(node.id)!, detail: [node.kind, node.technology].filter(Boolean).join(' · ') })),
    edges,
  };
}
