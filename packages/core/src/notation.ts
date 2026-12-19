/**
 * Notation shapes: the outlines that UML, entity-relationship, flowchart and BPMN diagrams use. A box with one of
 * these shapes is drawn as that outline (an ellipse for a use case, a diamond for a decision) instead of a rectangle.
 * `shape uml-usecase` picks one. Each outline is a list of points, so SVG, PNG and PDF all draw the same thing.
 */
export type Poly = [number, number][];

export interface Outline {
  /** The filled and outlined silhouette. Nothing for a shape that is only lines, such as a stick figure. */
  body?: Poly;
  /** More lines drawn over the silhouette: dividers, inner borders, limbs. */
  lines: Poly[];
  /** Solid black shapes, such as the dot of an initial state. */
  solid: Poly[];
  /** Draw the outline dashed. */
  dashed: boolean;
  /** How far the text moves down, to clear a figure drawn above it. */
  shift: number;
  /** How many characters of the name fit. */
  chars: number;
  /** Show the second line of text and any rows. A diamond or a circle has no room for them. */
  roomy: boolean;
}

const r2 = (n: number) => Math.round(n * 100) / 100;
const ell = (cx: number, cy: number, rx: number, ry = rx, steps = 32): Poly =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => [r2(cx + rx * Math.cos((i / steps) * 2 * Math.PI)), r2(cy + ry * Math.sin((i / steps) * 2 * Math.PI))]);
const arcP = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 10): Poly =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const a = (from + ((to - from) * i) / steps) * 2 * Math.PI;
    return [r2(cx + rx * Math.cos(a)), r2(cy + ry * Math.sin(a))];
  });
const rect = (x: number, y: number, w: number, h: number): Poly => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const diamond = (x: number, y: number, w: number, h: number): Poly => [[x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2], [x + w / 2, y]];
const rounded = (x: number, y: number, w: number, h: number, r: number): Poly => {
  const p = [...arcP(x + w - r, y + r, r, r, 0.75, 1, 6), ...arcP(x + w - r, y + h - r, r, r, 0, 0.25, 6), ...arcP(x + r, y + h - r, r, r, 0.25, 0.5, 6), ...arcP(x + r, y + r, r, r, 0.5, 0.75, 6)];
  return [...p, p[0]!];
};
const wavy = (x: number, y: number, w: number): Poly => Array.from({ length: 17 }, (_, i): [number, number] => [r2(x + w - (w * i) / 16), r2(y + 6 * Math.sin((i / 16) * 2 * Math.PI))]);

type Make = (x: number, y: number, w: number, h: number) => Partial<Outline> & { body?: Poly };

const dot = (x: number, y: number, w: number, r: number): Poly => ell(x + w / 2, y + 22, r, r, 24);
const inset = (p: Poly, k: number, x: number, y: number, w: number, h: number): Poly => p.map(([px, py]): [number, number] => [r2(x + w / 2 + (px - x - w / 2) * k), r2(y + h / 2 + (py - y - h / 2) * k)]);
const cloud = (x: number, y: number, w: number, h: number): Poly => {
  // A cloud is a flat base with three bumps. Walk out from the middle in every direction and stop at the edge of the farthest bump,
  // so the outline is one closed line that cannot cross itself.
  const blobs: [number, number, number, number][] = [[0.3, 0.52, 0.2, 0.28], [0.52, 0.38, 0.22, 0.3], [0.74, 0.55, 0.2, 0.26], [0.5, 0.66, 0.42, 0.24]];
  const within = (px: number, py: number) => blobs.some(([cx, cy, rx, ry]) => ((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= 1);
  const steps = 48;
  const p = Array.from({ length: steps }, (_, i): [number, number] => {
    const a = (i / steps) * 2 * Math.PI;
    let r = 0;
    while (within(0.5 + (r + 0.005) * Math.cos(a) * 0.5, 0.58 + (r + 0.005) * Math.sin(a) * 0.5)) r += 0.005;
    return [r2(x + w * (0.5 + r * Math.cos(a) * 0.5)), r2(y + h * (0.58 + r * Math.sin(a) * 0.5))];
  });
  return [...p, p[0]!];
};

/** The outline makers, by shape name. */
const MAKERS: Record<string, Make> = {
  // UML
  'uml-class': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x, y + 40], [x + w, y + 40]]] }),
  'uml-interface': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x, y + 40], [x + w, y + 40]]], dashed: true }),
  'uml-object': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x + 30, y + 38], [x + w - 30, y + 38]]] }),
  'uml-actor': (x, y, w) => {
    const cx = x + w / 2;
    return { lines: [ell(cx, y + 9, 7, 7, 16), [[cx, y + 16], [cx, y + 29]], [[cx - 13, y + 21], [cx + 13, y + 21]], [[cx - 10, y + 41], [cx, y + 29], [cx + 10, y + 41]]], shift: 18, roomy: false };
  },
  'uml-usecase': (x, y, w, h) => ({ body: ell(x + w / 2, y + h / 2, w / 2 - 1, h / 2 - 1), chars: 20 }),
  'uml-package': (x, y, w, h) => ({ body: [[x, y], [x + 70, y], [x + 70, y + 12], [x + w, y + 12], [x + w, y + h], [x, y + h], [x, y]], shift: 6 }),
  'uml-component': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [rect(x - 8, y + 14, 16, 9), rect(x - 8, y + 30, 16, 9)] }),
  'uml-node': (x, y, w, h) => ({ body: rect(x, y + 12, w - 12, h - 12), lines: [[[x, y + 12], [x + 12, y], [x + w, y], [x + w - 12, y + 12]], [[x + w - 12, y + 12], [x + w, y], [x + w, y + h - 12], [x + w - 12, y + h]]], shift: 8, chars: 20 }),
  'uml-note': (x, y, w, h) => ({ body: [[x, y], [x + w - 16, y], [x + w, y + 16], [x + w, y + h], [x, y + h], [x, y]], lines: [[[x + w - 16, y], [x + w - 16, y + 16], [x + w, y + 16]]] }),
  'uml-initial': (x, y, w) => ({ solid: [ell(x + w / 2, y + 16, 9, 9, 20)], shift: 24, roomy: false }),
  'uml-final': (x, y, w) => ({ lines: [ell(x + w / 2, y + 16, 11, 11, 20)], solid: [ell(x + w / 2, y + 16, 6.5, 6.5, 20)], shift: 24, roomy: false }),
  'uml-decision': (x, y, w, h) => ({ body: diamond(x, y, w, h), chars: 16, roomy: false }),
  'uml-fork': (x, y, w) => ({ solid: [rect(x + 10, y + 12, w - 20, 8)], shift: 24, roomy: false }),
  'uml-state': (x, y, w, h) => ({ body: rounded(x, y, w, h, 14), lines: [[[x + 4, y + 40], [x + w - 4, y + 40]]] }),
  'uml-activity': (x, y, w, h) => ({ body: rounded(x, y, w, h, 20) }),
  'uml-signal': (x, y, w, h) => ({ body: [[x, y], [x + w - 22, y], [x + w, y + h / 2], [x + w - 22, y + h], [x, y + h], [x, y]] }),
  // Entity-relationship
  'erd-entity': (x, y, w, h) => ({ body: rect(x, y, w, h) }),
  'erd-weak-entity': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [rect(x + 5, y + 5, w - 10, h - 10)] }),
  'erd-table': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x, y + 40], [x + w, y + 40]]] }),
  'erd-view': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x, y + 40], [x + w, y + 40]]], dashed: true }),
  'erd-attribute': (x, y, w, h) => ({ body: ell(x + w / 2, y + h / 2, w / 2 - 1, h / 2 - 1), chars: 20 }),
  'erd-key-attribute': (x, y, w, h) => ({ body: ell(x + w / 2, y + h / 2, w / 2 - 1, h / 2 - 1), lines: [[[x + 45, y + 35], [x + w - 45, y + 35]]], chars: 20 }),
  'erd-multivalued-attribute': (x, y, w, h) => ({ body: ell(x + w / 2, y + h / 2, w / 2 - 1, h / 2 - 1), lines: [ell(x + w / 2, y + h / 2, w / 2 - 6, h / 2 - 6)], chars: 18 }),
  'erd-derived-attribute': (x, y, w, h) => ({ body: ell(x + w / 2, y + h / 2, w / 2 - 1, h / 2 - 1), dashed: true, chars: 20 }),
  'erd-relationship': (x, y, w, h) => ({ body: diamond(x, y, w, h), chars: 16, roomy: false }),
  'erd-weak-relationship': (x, y, w, h) => ({ body: diamond(x, y, w, h), lines: [inset(diamond(x, y, w, h), 0.84, x, y, w, h)], chars: 14, roomy: false }),
  'erd-associative': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [diamond(x + 14, y + 2, w - 28, h - 4)], chars: 12, roomy: false }),
  // Flowchart
  'flow-process': (x, y, w, h) => ({ body: rect(x, y, w, h) }),
  'flow-terminator': (x, y, w, h) => ({ body: rounded(x, y, w, h, h / 2) }),
  'flow-decision': (x, y, w, h) => ({ body: diamond(x, y, w, h), chars: 16, roomy: false }),
  'flow-data': (x, y, w, h) => ({ body: [[x + 18, y], [x + w, y], [x + w - 18, y + h], [x, y + h], [x + 18, y]] }),
  'flow-document': (x, y, w, h) => ({ body: [[x, y], [x + w, y], ...wavy(x, y + h - 6, w), [x, y]] }),
  'flow-predefined': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x + 14, y], [x + 14, y + h]], [[x + w - 14, y], [x + w - 14, y + h]]] }),
  'flow-manual-input': (x, y, w, h) => ({ body: [[x, y + 14], [x + w, y], [x + w, y + h], [x, y + h], [x, y + 14]] }),
  'flow-connector': (x, y, w) => ({ body: dot(x, y, w, 18), shift: 26, roomy: false }),
  'flow-preparation': (x, y, w, h) => ({ body: [[x + 20, y], [x + w - 20, y], [x + w, y + h / 2], [x + w - 20, y + h], [x + 20, y + h], [x, y + h / 2], [x + 20, y]] }),
  'flow-database': (x, y, w, h) => ({ body: [...arcP(x + w / 2, y + 9, w / 2, 9, 0.5, 1, 12), [x + w, y + h - 9], ...arcP(x + w / 2, y + h - 9, w / 2, 9, 0, 0.5, 12), [x, y + 9]], lines: [arcP(x + w / 2, y + 9, w / 2, 9, 0, 0.5, 12)], shift: 4 }),
  'flow-delay': (x, y, w, h) => ({ body: [[x, y], [x + w - h / 2, y], ...arcP(x + w - h / 2, y + h / 2, h / 2, h / 2, 0.75, 1.25, 10).slice(1), [x + w - h / 2, y + h], [x, y + h], [x, y]] }),
  'flow-off-page': (x, y, w, h) => ({ body: [[x, y], [x + w, y], [x + w, y + h - 18], [x + w / 2, y + h], [x, y + h - 18], [x, y]] }),
  // BPMN
  'bpmn-start': (x, y, w) => ({ body: dot(x, y, w, 18), shift: 26, roomy: false }),
  'bpmn-end': (x, y, w) => ({ body: dot(x, y, w, 18), lines: [dot(x, y, w, 16.5), dot(x, y, w, 15)], shift: 26, roomy: false }),
  'bpmn-intermediate': (x, y, w) => ({ body: dot(x, y, w, 18), lines: [dot(x, y, w, 14)], shift: 26, roomy: false }),
  'bpmn-task': (x, y, w, h) => ({ body: rounded(x, y, w, h, 10) }),
  'bpmn-subprocess': (x, y, w, h) => ({ body: rounded(x, y, w, h, 10), lines: [rect(x + w / 2 - 6, y + h - 16, 12, 12), [[x + w / 2 - 3, y + h - 10], [x + w / 2 + 3, y + h - 10]], [[x + w / 2, y + h - 13], [x + w / 2, y + h - 7]]] }),
  'bpmn-gateway': (x, y, w, h) => ({ body: diamond(x, y, w, h), lines: [[[x + w / 2 - 6, y + 17], [x + w / 2 + 6, y + 29]], [[x + w / 2 + 6, y + 17], [x + w / 2 - 6, y + 29]]], shift: 12, chars: 10, roomy: false }),
  'bpmn-parallel-gateway': (x, y, w, h) => ({ body: diamond(x, y, w, h), lines: [[[x + w / 2, y + 16], [x + w / 2, y + 30]], [[x + w / 2 - 7, y + 23], [x + w / 2 + 7, y + 23]]], shift: 12, chars: 10, roomy: false }),
  'bpmn-data-object': (x, y, w, h) => ({ body: [[x, y], [x + w - 16, y], [x + w, y + 16], [x + w, y + h], [x, y + h], [x, y]], lines: [[[x + w - 16, y], [x + w - 16, y + 16], [x + w, y + 16]]] }),
  'bpmn-pool': (x, y, w, h) => ({ body: rect(x, y, w, h), lines: [[[x + 26, y], [x + 26, y + h]]] }),
  // Networks
  'net-cloud': (x, y, w, h) => ({ body: cloud(x, y, w, h), chars: 18 }),
};

/** Every notation shape, by group. */
export const NOTATION_GROUPS: Readonly<Record<string, readonly string[]>> = {
  UML: Object.keys(MAKERS).filter((s) => s.startsWith('uml-')),
  'Entity-relationship': Object.keys(MAKERS).filter((s) => s.startsWith('erd-')),
  Flowchart: Object.keys(MAKERS).filter((s) => s.startsWith('flow-')),
  BPMN: Object.keys(MAKERS).filter((s) => s.startsWith('bpmn-')),
  Network: Object.keys(MAKERS).filter((s) => s.startsWith('net-')),
};

/** Every notation shape name. */
export const NOTATION_SHAPES: readonly string[] = Object.keys(MAKERS);

/** The outline of a box at `(x, y)` that is `w` wide and `h` high, or nothing if the shape is not a notation shape. */
export function outlineOf(shape: string | undefined, x: number, y: number, w: number, h: number): Outline | undefined {
  if (shape === undefined || !Object.hasOwn(MAKERS, shape)) return undefined;
  const made = MAKERS[shape]!(x, y, w, h);
  return { body: made.body, lines: made.lines ?? [], solid: made.solid ?? [], dashed: made.dashed ?? false, shift: made.shift ?? 0, chars: made.chars ?? 24, roomy: made.roomy ?? true };
}
