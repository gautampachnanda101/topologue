/** Geometry of a view. SVG, PNG and PDF all draw from this, so they match. */
import { QUIET_SHAPES, glyphLines } from '@topologue/core';
import type { Drawable, GNode } from './graph.js';

export const BOX = { w: 200, h: 72 };
const GAP_X = 180, GAP_Y = 48, PAD = 32, HEAD = 48;
/** A box is as tall as the lines listed in it. */
export const boxHeight = (n: { rows?: string[] }): number => (n.rows ? 80 + 16 * n.rows.length : BOX.h);
export const SPACING = { x: BOX.w + GAP_X, y: BOX.h + GAP_Y };
export const COLOURS = { ink: '#101c24', muted: '#52606b', paper: '#f4f1ea', box: '#ffffff', external: '#eceae5' };
/** Accent bar by kind. The kind is also written in the box, so colour is never the only signal. */
export const accent = (kind: string): string =>
  ({ person: '#8b6915', datastore: '#2e7d4f', queue: '#6a4c93', events: '#6a4c93', website: '#1769aa', api: '#1769aa', get: '#1769aa', post: '#2e7d4f', put: '#a8680a', patch: '#8a6d1d', delete: '#b3261e', decision: '#a8680a', rule: '#b3261e' })[kind] ?? '#273f4e';

export interface Scene {
  name: string;
  title: string;
  /** Selecting a box follows its connectors all the way back and on. */
  lineage?: boolean;
  /** Text alternative: every connector, or every box if there are none. */
  description: string;
  width: number;
  height: number;
  nodes: { node: GNode; x: number; y: number; w: number; h: number; detail: string }[];
  /** What a box position is measured from: a box dropped at (x, y) in a layout file is drawn at (x + origin.x, y + origin.y). */
  origin: { x: number; y: number };
  /** Boundaries such as a system or a deployment node, around their members. */
  groups: { label: string; shape?: string; icon?: string; path: string; x: number; y: number; width: number; height: number }[];
  edges: {
    from: string;
    to: string;
    /** Corners of the connector, from the source box to the target box. Every segment is horizontal or vertical. */
    points: [number, number][];
    /** 1 if the arrowhead points right, -1 if left. */
    direction: 1 | -1;
    async: boolean;
    /** Heavy for a close partnership, dotted for help; unset for a plain line. */
    style?: 'heavy' | 'dotted';
    /** A finding on this line, drawn in a colour. */
    tone?: 'warn' | 'bad';
    label: string;
    x: number;
    y: number;
    description: string;
    /** The two ends by path, `from->to`: how a line is named in the layout file. */
    key: string;
    /** What the author changed about this line, in layout units, so the editor can show and change it. */
    tweak?: Tweak;
  }[];
}

/** What a connector label may be at most: about seven pixels a letter has to fit the gap between two columns. */
export const LABEL_MAX = 24;
const LETTER = 7;

/** How wide a name may be beside a picture in the corner of a box, in letters. */
const BESIDE_PICTURE = 13;

/**
 * The lines a box's name is written on. A name beside a picture in the corner is split in two at a space, so it never reaches the picture;
 * any other name is one line, as long as the shape allows.
 */
export const nameLines = (n: { label: string; shape?: string; image?: string; icon?: string }, outlineChars?: number): string[] => {
  if (outlineChars !== undefined) return [fit(n.label, outlineChars)];
  if (!n.image && !glyphLines(n.shape, 0, 0, 32, n.icon)) return [fit(n.label, 24)];
  if ([...n.label].length <= BESIDE_PICTURE) return [n.label];
  // Break at the last space, or just after the last dot, dash or underscore, that still fits; with none, cut at the width.
  const letters = [...n.label];
  let cut = BESIDE_PICTURE, skip = 0;
  for (let k = BESIDE_PICTURE; k >= 1; k--) {
    if (letters[k] === ' ') { cut = k; skip = 1; break; }
    if ('.-_'.includes(letters[k - 1]!)) { cut = k; break; }
  }
  return [letters.slice(0, cut).join(''), fit(letters.slice(cut + skip).join(''), BESIDE_PICTURE)];
};
/** Where each line of a name sits below the top of the box, and where the line under the name goes. */
export const nameRows = (lines: number, base: number): { names: number[]; detail: number } =>
  lines === 1 ? { names: [base], detail: base + 22 } : { names: [base - 8, base + 8], detail: base + 26 };

export const fit = (s: string, max: number) => (s.length > max ? s.slice(0, max - 1) + '…' : s);

/** Which gaps between columns a connector uses, and which side of each box it leaves and enters. */
interface Plan { i: number; from: string; to: string; out: number; into: number; srcRight: boolean; dstRight: boolean; between: [number, number]; y1: number; y2: number; lane?: number }

/**
 * Orthogonal routing. A connector leaves a box, runs down the gap beside its column and, if it skips
 * columns, travels along a lane between rows, so it never crosses a box. Ends are spread along the
 * box edge, and each connector gets its own lane and its own place in the gap.
 */
function route(g: Drawable, pos: Map<string, { x: number; y: number }>, height: Map<string, number>, width: Map<string, number>): { points: [number, number][]; lane?: number }[] {
  const xs = [...new Set([...pos.values()].map((p) => p.x))].sort((a, b) => a - b);
  const colAt = new Map(xs.map((x, c) => [x, c] as const));
  const col = (id: string) => colAt.get(pos.get(id)!.x)!;
  const plans: Plan[] = g.edges.map((e, i) => {
    const a = col(e.from), b = col(e.to);
    const out = b >= a ? a : a - 1, into = b > a ? b - 1 : b;
    return { i, from: e.from, to: e.to, out, into, srcRight: b >= a, dstRight: b <= a, between: [Math.min(a, b) + 1, Math.max(a, b) - 1], y1: 0, y2: 0 };
  });
  // Spread the ends along the side of a box, in the order of where the other end is.
  const ends = new Map<string, { plan: Plan; end: 1 | 2; other: number }[]>();
  for (const p of plans) {
    const a = pos.get(p.from)!, b = pos.get(p.to)!;
    for (const [id, end, right, other] of [[p.from, 1, p.srcRight, b.y], [p.to, 2, p.dstRight, a.y]] as const) {
      const key = `${id}|${right ? 'r' : 'l'}`;
      (ends.get(key) ?? ends.set(key, []).get(key)!).push({ plan: p, end, other });
    }
  }
  const placed: { gap: number; onRight: boolean; top: number; high: number; set: (y: number) => void; y: number }[] = [];
  for (const [key, list] of ends) {
    const id = key.slice(0, key.lastIndexOf('|')), onRight = key.endsWith('|r'), top = pos.get(id)!.y, high = height.get(id)!;
    list.sort((u, v) => u.other - v.other || u.plan.i - v.plan.i || u.end - v.end);
    list.forEach((u, k) => {
      const prop = u.end === 1 ? 'y1' : 'y2', y = top + (high * (k + 1)) / (list.length + 1);
      u.plan[prop] = y;
      placed.push({ gap: onRight ? col(id) : col(id) - 1, onRight, top, high, y, set: (v) => { u.plan[prop] = v; } });
    });
  }
  // Two ends level with each other across a gap would run along each other: move the left-hand one.
  const settled: typeof placed = placed.filter((p) => p.onRight);
  for (const l of placed.filter((p) => !p.onRight)) {
    const clash = (y: number) => settled.some((o) => o.gap === l.gap && Math.abs(o.y - y) < 4);
    const near = [0, 4, -4, 8, -8, 12, -12, 16, -16].map((d) => l.y + d).filter((y) => y > l.top + 3 && y < l.top + l.high - 3);
    l.y = [...near.filter((y) => !clash(y)), l.y][0];
    l.set(l.y);
    settled.push(l);
  }
  /** A column is as wide as its widest box, and a connector leaves a column by that edge. */
  const wide = xs.map(() => -Infinity);
  for (const n of g.nodes) { const c = col(n.id); wide[c] = Math.max(wide[c]!, width.get(n.id)!); }
  const left = (c: number) => xs[c] + wide[c], right = (c: number) => xs[c + 1];
  /** The middle of the gap to the right of a column: GAP_X/2 beyond its widest box, or half way when a wider box leaves less room than that. */
  const gapMid = (c: number) => (c + 1 < xs.length ? Math.min(left(c) + GAP_X / 2, (left(c) + right(c)) / 2) : left(c) + GAP_X / 2);
  const boxes = g.nodes.map((n) => ({ ...pos.get(n.id)!, c: col(n.id), h: height.get(n.id)! }));
  const lanes: { y: number; from: number; to: number }[] = [];
  const bottom = Math.max(...boxes.map((b) => b.y + b.h));
  const top = Math.min(...boxes.map((b) => b.y));
  for (const p of plans) {
    if (p.out === p.into) continue;
    const [lo, hi] = p.between;
    const inTheWay = boxes.filter((b) => b.c >= lo && b.c <= hi);
    const from = left(Math.min(p.out, p.into)), to = right(Math.max(p.out, p.into));
    const clear = (y: number) => !inTheWay.some((b) => y > b.y - 4 && y < b.y + b.h + 4) && !lanes.some((l) => Math.abs(l.y - y) < 9 && l.from < to && from < l.to);
    const free = (y: number) => clear(y) && !plans.some((q) => Math.abs(q.y1 - y) < 5 || Math.abs(q.y2 - y) < 5);
    if (p.y1 === p.y2 && clear(p.y1)) continue;
    const candidates: number[] = [];
    for (let k = 0; k < 4; k++) for (const b of inTheWay) candidates.push(b.y - 18 - 10 * k, b.y + b.h + 18 + 10 * k);
    for (let k = 0; k <= plans.length; k++) candidates.push(bottom + 18 + 10 * k, top - 18 - 10 * k);
    const mid = (p.y1 + p.y2) / 2;
    // Nearest first, and stop at the first that is free: testing every candidate against every connector is what made big pictures slow.
    const y = candidates.filter((c) => c >= 56).sort((u, v) => Math.abs(u - mid) - Math.abs(v - mid) || u - v).find(free)!;
    lanes.push({ y, from, to });
    p.lane = y;
  }
  // Give each connector its own place in a gap. Downward runs go first, the lowest start nearest the boxes.
  const slots = new Map<number, { plan: Plan; end: 1 | 2; from: number; to: number }[]>();
  for (const p of plans) {
    if (p.out !== p.into && p.lane === undefined) continue; // runs straight across, in no gap
    const hop = p.lane ?? p.y2;
    const runs = p.out === p.into ? [[1, p.out, p.y1, p.y2]] : [[1, p.out, p.y1, hop], [2, p.into, hop, p.y2]];
    for (const [end, c, a, b] of runs as [1 | 2, number, number, number][]) (slots.get(c) ?? slots.set(c, []).get(c)!).push({ plan: p, end, from: a, to: b });
  }
  const at = new Map<string, number>();
  for (const [c, list] of slots) {
    list.sort((u, v) => Number(u.to < u.from) - Number(v.to < v.from) || (u.to < u.from ? u.from - v.from : v.from - u.from));
    const step = list.length > 1 ? Math.min(16, (GAP_X - 40) / (list.length - 1)) : 0;
    list.forEach((u, k) => at.set(`${u.plan.i}.${u.end}`, gapMid(c) + (k - (list.length - 1) / 2) * step));
  }
  return plans.map((p) => {
    const x1 = p.srcRight ? pos.get(p.from)!.x + width.get(p.from)! : xs[col(p.from)], x2 = p.dstRight ? pos.get(p.to)!.x + width.get(p.to)! : xs[col(p.to)];
    if (p.out !== p.into && p.lane === undefined) return { points: [[x1, p.y1], [x2, p.y2]] };
    if (p.out === p.into) { const c = at.get(`${p.i}.1`)!; return { points: [[x1, p.y1], [c, p.y1], [c, p.y2], [x2, p.y2]] }; }
    const c1 = at.get(`${p.i}.1`)!, c2 = at.get(`${p.i}.2`)!;
    return { points: [[x1, p.y1], [c1, p.y1], [c1, p.lane!], [c2, p.lane!], [c2, p.y2], [x2, p.y2]], lane: p.lane };
  });
}

/** The middle of the longest straight run, where the label goes. */
function middle(points: [number, number][]): { x: number; y: number } {
  let best = { x: 0, y: 0, len: -1 };
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], len = Math.abs(bx - ax) + Math.abs(by - ay);
    if (len > best.len) best = { x: (ax + bx) / 2, y: (ay + by) / 2 + (ay === by ? -6 : 4), len };
  }
  return best;
}

/** How many boundaries sit around the most deeply held box, less one. */
export function nesting(g: Drawable): number {
  return Math.max(0, ...g.nodes.map((n) => (n.chain?.length ?? 1) - 1));
}

/** What a box is made of, when the kind alone does not say: a function, a VM, a load balancer. */
const IMPLIED: Record<string, string> = { datastore: 'database', queue: 'queue', api: 'api', events: 'topic', website: 'browser' };
/** Names that read better than the shape's, and the word that makes saying it again pointless. */
const TYPE_NAMES: Record<string, [string, string]> = { az: ['availability zone', 'zone'], 'k8s-cluster': ['Kubernetes cluster', 'cluster'], vm: ['virtual machine', 'node'] };
export function typeOf(shape: string | undefined, kind: string, label = ''): string {
  // The status icons of the Compliance board say their meaning in the status word beside them, so the subtitle does not repeat it.
  if (shape === undefined || QUIET_SHAPES.has(shape) || shape.startsWith('rag-') || IMPLIED[kind] === shape || shape === kind) return '';
  const plain = shape.replaceAll('-', ' '), [name, said] = TYPE_NAMES[shape] ?? [plain, plain];
  return label.toLowerCase().includes(said) ? '' : name;
}

/** What the author changed about one connector, in the same units as box positions. */
export interface Tweak { via?: [number, number][]; label?: [number, number] }

/** How far a connector runs straight out of a box before it may turn. */
const STUB = 16;

/**
 * A connector the author bent: out of the side of the first box that faces the first bend, through each bend in turn, and
 * into the side of the last box that faces the last bend. Every run is horizontal or vertical, it leaves and enters
 * sideways (as every other connector does) after a short straight stub, and a bend that is not level with the one
 * before gets one extra corner.
 */
export function bent(from: { x: number; y: number; h: number; w?: number }, to: { x: number; y: number; h: number; w?: number }, via: [number, number][]): [number, number][] {
  const fw = from.w ?? BOX.w, tw = to.w ?? BOX.w;
  const out = via[0]![0] >= from.x + fw / 2 ? 1 : -1, into = via.at(-1)![0] <= to.x + tw / 2 ? 1 : -1;
  const start: [number, number] = [out > 0 ? from.x + fw : from.x, from.y + from.h / 2];
  const end: [number, number] = [into > 0 ? to.x : to.x + tw, to.y + to.h / 2];
  const lead: [number, number] = [start[0] + out * STUB, start[1]], trail: [number, number] = [end[0] - into * STUB, end[1]];
  const points: [number, number][] = [start, lead];
  const add = (p: [number, number]) => {
    const [x, y] = points.at(-1)!;
    if (x !== p[0] || y !== p[1]) points.push(p);
  };
  let a = lead;
  [...via, trail].forEach((w, i) => {
    if (a[0] !== w[0] && a[1] !== w[1]) add(i === 0 && (w[0] - a[0]) * out < 0 ? [a[0], w[1]] : [w[0], a[1]]);
    add(w);
    a = w;
  });
  add(end);
  // Three in a row that carry on in the same direction are one run.
  return points.filter((p, i) => {
    const before = points[i - 1], after = points[i + 1];
    if (!before || !after) return true;
    const sameWay = (before[0] === p[0] && p[0] === after[0] && Math.sign(p[1] - before[1]) === Math.sign(after[1] - p[1])) || (before[1] === p[1] && p[1] === after[1] && Math.sign(p[0] - before[0]) === Math.sign(after[0] - p[0]));
    return !sameWay;
  });
}

/** Where one label may go so that it crosses as few other connectors as it can: beside, above or below where it would sit. */
function clearOfLines(spot: { x: number; y: number }, half: number, own: number, lines: [number, number][][], free: (x: number, y: number) => boolean): void {
  const crossed = (x: number, y: number) => lines.reduce((sum, pts, i) => {
    if (i === own) return sum;
    for (let k = 1; k < pts.length; k++) {
      const [ax, ay] = pts[k - 1]!, [bx, by] = pts[k]!;
      if (x - half < Math.max(ax, bx) + 1 && x + half > Math.min(ax, bx) - 1 && y - 11 < Math.max(ay, by) + 1 && y + 4 > Math.min(ay, by) - 1) return sum + 1;
    }
    return sum;
  }, 0);
  let best = { x: spot.x, y: spot.y, n: crossed(spot.x, spot.y) };
  for (const dy of [0, 12, -12, 24, -24]) {
    for (const dx of [0, -12, 12, -24, 24, -36, 36, -48, 48, -72, 72, -96, 96, -120, 120, -150, 150]) {
      if (best.n === 0) break;
      const x = spot.x + dx, y = spot.y + dy, n = crossed(x, y);
      if (n < best.n && free(x, y)) best = { x, y, n };
    }
  }
  Object.assign(spot, { x: best.x, y: best.y });
}

export function scene(g: Drawable, at: Map<string, { x: number; y: number }>, tweaks: ReadonlyMap<string, Tweak> = new Map(), options: { labels?: boolean; sizes?: ReadonlyMap<string, { w?: number; h?: number }> } = {}): Scene {
  // Boundaries inside one another need room around the boxes, so the layout and the picture both leave it.
  const depth = nesting(g);
  const pos = new Map(g.nodes.map((n) => [n.id, { x: at.get(n.id)!.x + PAD + 14 * depth, y: at.get(n.id)!.y + PAD + HEAD + 20 * depth }]));
  const name = new Map(g.nodes.map((n) => [n.id, n.label]));
  const sized = (id: string) => options.sizes?.get(g.nodes.find((n) => n.id === id)!.path);
  const height = new Map(g.nodes.map((n) => [n.id, sized(n.id)?.h ?? boxHeight(n)]));
  const width = new Map(g.nodes.map((n) => [n.id, sized(n.id)?.w ?? BOX.w]));
  const routes = route(g, pos, height, width);
  const paths = new Map(g.nodes.map((n) => [n.id, n.path]));
  const labelled: { x: number; y: number; half: number }[] = [];
  const origin = { x: PAD + 14 * depth, y: PAD + HEAD + 20 * depth };
  const tweakOf = (i: number) => tweaks.get(`${paths.get(g.edges[i]!.from)}->${paths.get(g.edges[i]!.to)}`);
  const lines = g.edges.map((e, i) => {
    const tweak = tweakOf(i);
    return tweak?.via?.length ? bent({ ...pos.get(e.from)!, h: height.get(e.from)!, w: width.get(e.from)! }, { ...pos.get(e.to)!, h: height.get(e.to)!, w: width.get(e.to)! }, tweak.via.map((v): [number, number] => [v[0] + origin.x, v[1] + origin.y])) : routes[i]!.points;
  });
  const edges: Scene['edges'] = g.edges.map((e, i) => {
    const tweak = tweakOf(i), step = e.step ? `${e.step}. ` : '';
    const points = lines[i]!;
    const px = points[points.length - 2][0], qx = points.at(-1)![0];
    const label = fit(step + e.label, LABEL_MAX), half = ([...label].length * LETTER) / 2, spot = middle(points);
    // A label never sits over a box or over another label. It moves sideways off a box, and down a line off another label. One the author placed stays where it is put.
    if (tweak?.label) Object.assign(spot, { x: tweak.label[0] + origin.x, y: tweak.label[1] + origin.y });
    const onBox = (x: number, y: number) => [...pos].some(([id, b]) => y - 12 < b.y + height.get(id)! && y + 4 > b.y && x - half < b.x + width.get(id)! + 4 && x + half > b.x - 4);
    const onLabel = (x: number, y: number) => labelled.some((o) => Math.abs(o.y - y) < 12 && Math.abs(o.x - x) < o.half + half);
    for (let moved = !tweak?.label; moved;) {
      moved = false;
      for (const [id, b] of pos) {
        const h = height.get(id)!;
        if (spot.y - 12 < b.y + h && spot.y + 4 > b.y && spot.x - half < b.x + width.get(id)! + 4 && spot.x + half > b.x - 4) { spot.x = spot.x < b.x + width.get(id)! / 2 ? b.x - 4 - half : b.x + width.get(id)! + 4 + half; moved = true; }
      }
      if (onLabel(spot.x, spot.y)) { spot.y += 12; moved = true; }
    }
    if (!tweak?.label && options.labels !== false) clearOfLines(spot, half, i, lines, (x, y) => !onBox(x, y) && !onLabel(x, y));
    labelled.push({ x: spot.x, y: spot.y, half });
    return {
      from: e.from, to: e.to, points, direction: qx >= px ? 1 : -1, async: e.async, ...(e.style ? { style: e.style } : {}), ...(e.tone ? { tone: e.tone } : {}),
      label, ...spot, key: `${paths.get(e.from)}->${paths.get(e.to)}`, ...(tweak ? { tweak } : {}),
      description: `${step}${name.get(e.from)} to ${name.get(e.to)}: ${e.label}${e.async ? ' (asynchronous)' : ''}`,
    };
  });
  const all = g.nodes.map((n) => ({ ...pos.get(n.id)!, h: height.get(n.id)!, w: width.get(n.id)! }));
  // One boundary for each element that holds boxes. An outer one also holds the boundaries inside it.
  const held = new Map<string, { label: string; shape?: string; icon?: string; path: string; boxes: { x: number; y: number; h: number; w: number }[]; level: number }>();
  for (const n of g.nodes) {
    (n.chain ?? []).forEach((c, i, chain) => {
      const entry = held.get(c.path) ?? held.set(c.path, { label: c.label, shape: c.shape, icon: c.icon, path: c.path, boxes: [], level: 0 }).get(c.path)!;
      entry.boxes.push({ ...pos.get(n.id)!, h: height.get(n.id)!, w: width.get(n.id)! });
      entry.level = Math.max(entry.level, chain.length - 1 - i);
    });
  }
  const groups = [...held.values()].sort((u, v) => v.level - u.level || (u.path < v.path ? -1 : 1)).map((e) => {
    const side = 14 + 14 * e.level, top = 26 + 20 * e.level;
    const x = Math.min(...e.boxes.map((p) => p.x)) - side, y = Math.min(...e.boxes.map((p) => p.y)) - top;
    return { label: [e.label, typeOf(e.shape, '', e.label)].filter(Boolean).join(' · '), shape: e.shape, icon: e.icon, path: e.path, x, y, width: Math.max(...e.boxes.map((p) => p.x + p.w)) + side - x, height: Math.max(...e.boxes.map((p) => p.y + p.h)) + side - y };
  });
  return {
    groups,
    origin: { x: PAD + 14 * depth, y: PAD + HEAD + 20 * depth },
    name: g.name, title: g.title, ...(g.lineage ? { lineage: true } : {}),
    description: edges.length ? edges.map((e) => e.description).join('; ') : g.nodes.map((n) => n.label).join(', '),
    // A connector can run past the last box, along a lane at the side, so the picture is as wide as the widest connector and label too.
    width: Math.max(Math.max(...all.map((p) => p.x + p.w)) + PAD + 14 * depth, ...edges.flatMap((e) => [...e.points.map((p) => p[0] + 16), e.x + ([...e.label].length * LETTER) / 2 + 8])),
    height: Math.max(Math.max(...all.map((p) => p.y + p.h)) + PAD + 14 * depth, ...routes.map((r) => (r.lane ?? 0) + 16)),
    nodes: g.nodes.map((node) => ({ node, ...pos.get(node.id)!, w: width.get(node.id)!, h: height.get(node.id)!, detail: [node.kind, typeOf(node.shape, node.kind), node.technology, node.capacity].filter(Boolean).join(' · ') })),
    edges,
  };
}

/** How many times one connector crosses another in a drawing. */
export function crossings(s: Scene): number {
  // Only a flat run and an upright run of two different connectors can cross, so compare those two lists, not every pair.
  const flat: { i: number; y: number; lo: number; hi: number }[] = [], upright: { i: number; x: number; lo: number; hi: number }[] = [];
  s.edges.forEach((e, i) => e.points.slice(1).forEach((b, k) => {
    const a = e.points[k]!;
    if (a[1] === b[1]) flat.push({ i, y: a[1], lo: Math.min(a[0], b[0]), hi: Math.max(a[0], b[0]) });
    else upright.push({ i, x: a[0], lo: Math.min(a[1], b[1]), hi: Math.max(a[1], b[1]) });
  }));
  let n = 0;
  for (const h of flat) for (const v of upright) if (h.i !== v.i && v.x > h.lo && v.x < h.hi && h.y > v.lo && h.y < v.hi) n++;
  return n;
}
