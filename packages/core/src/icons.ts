/**
 * Topologue's own icons: simple outline pictures of common building blocks, drawn on a 24 by 24 grid.
 * They are original artwork released with Topologue, so they are bundled and work offline.
 * Each icon is a list of lines; a line is a list of [x, y] points. SVG, PNG and PDF all draw the same lines.
 */
export type Glyph = [number, number][][];

const round = (n: number) => Math.round(n * 100) / 100;

/** A closed ellipse as a line of points. */
const ellipse = (cx: number, cy: number, rx: number, ry = rx, steps = 20): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => [round(cx + rx * Math.cos((i / steps) * 2 * Math.PI)), round(cy + ry * Math.sin((i / steps) * 2 * Math.PI))]);

/** Part of an ellipse, from one angle to another (in turns, 0 is to the right, 0.25 is down). */
const arc = (cx: number, cy: number, rx: number, ry: number, from: number, to: number, steps = 10): [number, number][] =>
  Array.from({ length: steps + 1 }, (_, i): [number, number] => {
    const a = (from + ((to - from) * i) / steps) * 2 * Math.PI;
    return [round(cx + rx * Math.cos(a)), round(cy + ry * Math.sin(a))];
  });

const box = (x: number, y: number, w: number, h: number): [number, number][] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
const polygon = (cx: number, cy: number, r: number, sides: number): [number, number][] =>
  Array.from({ length: sides + 1 }, (_, i): [number, number] => [round(cx + r * Math.sin((i / sides) * 2 * Math.PI)), round(cy - r * Math.cos((i / sides) * 2 * Math.PI))]);

export const SHAPE_GLYPHS: Record<string, Glyph> = {
  person: [ellipse(12, 8, 3.5), [[5, 21], [5, 18], [8, 14.5], [16, 14.5], [19, 18], [19, 21]]],
  system: [box(4, 4, 16, 16), box(8, 8, 8, 8)],
  service: [polygon(12, 12, 9, 6), ellipse(12, 12, 3)],
  component: [box(3, 8, 12, 12), box(9, 4, 12, 12)],
  browser: [box(3, 5, 18, 14), [[3, 9], [21, 9]], ellipse(6, 7, 0.6, 0.6, 6), ellipse(8.5, 7, 0.6, 0.6, 6)],
  mobile: [box(7, 3, 10, 18), [[10, 18], [14, 18]]],
  api: [[[9, 6], [3, 12], [9, 18]], [[15, 6], [21, 12], [15, 18]], [[13.5, 5], [10.5, 19]]],
  database: [ellipse(12, 6, 7, 3), [[5, 6], [5, 18]], [[19, 6], [19, 18]], arc(12, 18, 7, 3, 0, 0.5), arc(12, 12, 7, 3, 0, 0.5)],
  cache: [[[13, 3], [6, 13], [11, 13], [10, 21], [18, 10], [13, 10], [13, 3]]],
  queue: [box(3, 7, 18, 10), [[9, 7], [9, 17]], [[15, 7], [15, 17]]],
  topic: [[[3, 12], [11, 12]], [[11, 12], [20, 5]], [[11, 12], [20, 12]], [[11, 12], [20, 19]], ellipse(21, 5, 1, 1, 8), ellipse(21, 12, 1, 1, 8), ellipse(21, 19, 1, 1, 8)],
  'event-bus': [[[3, 12], [21, 12]], [[6, 12], [6, 5]], [[12, 12], [12, 5]], [[18, 12], [18, 5]], [[9, 12], [9, 19]], [[15, 12], [15, 19]]],
  bucket: [ellipse(12, 7, 7, 2.5), [[5, 7], [7, 20], [17, 20], [19, 7]]],
  function: [[[6, 4], [17, 20]], [[11, 12], [5, 20]]],
  'load-balancer': [ellipse(12, 5.5, 2.5), ellipse(5, 19, 2.5), ellipse(12, 19, 2.5), ellipse(19, 19, 2.5), [[12, 8], [12, 16.5]], [[11, 8], [5.5, 16.5]], [[13, 8], [18.5, 16.5]]],
  'api-gateway': [box(7, 4, 10, 16), [[2, 12], [7, 12]], [[17, 12], [22, 12]], [[4.5, 9.5], [7, 12], [4.5, 14.5]], [[19.5, 9.5], [22, 12], [19.5, 14.5]]],
  cdn: [ellipse(12, 12, 9), ellipse(12, 12, 4, 9), [[3, 12], [21, 12]]],
  firewall: [box(3, 5, 18, 14), [[3, 9.7], [21, 9.7]], [[3, 14.3], [21, 14.3]], [[12, 5], [12, 9.7]], [[8, 9.7], [8, 14.3]], [[16, 9.7], [16, 14.3]], [[12, 14.3], [12, 19]]],
  identity: [box(4, 4, 16, 16), ellipse(12, 10, 2.5), [[7.5, 17], [8, 14.5], [16, 14.5], [16.5, 17]]],
  vault: [box(4, 4, 16, 16), ellipse(12, 12, 4), [[12, 12], [14.5, 9.5]], [[8, 20], [8, 21.5]], [[16, 20], [16, 21.5]]],
  'ml-model': [ellipse(5, 6, 1.6, 1.6, 8), ellipse(5, 12, 1.6, 1.6, 8), ellipse(5, 18, 1.6, 1.6, 8), ellipse(12, 9, 1.6, 1.6, 8), ellipse(12, 15, 1.6, 1.6, 8), ellipse(19, 12, 1.6, 1.6, 8),
    [[6.5, 6.5], [10.5, 8.5]], [[6.5, 12], [10.5, 9.5]], [[6.5, 12.5], [10.5, 14.5]], [[6.5, 17.5], [10.5, 15.5]], [[13.5, 9.5], [17.5, 11.5]], [[13.5, 14.5], [17.5, 12.5]]],
  'ai-agent': [box(5, 7, 14, 12), [[12, 7], [12, 3]], ellipse(12, 2.6, 0.8, 0.8, 6), ellipse(9, 12, 1, 1, 8), ellipse(15, 12, 1, 1, 8), [[9, 16], [15, 16]]],
  region: [[[12, 21], [6, 12.5], [6, 9], [9, 5], [15, 5], [18, 9], [18, 12.5], [12, 21]], ellipse(12, 10, 2.5)],
  az: [box(4, 4, 12, 12), box(8, 8, 12, 12)],
  'k8s-cluster': [polygon(12, 12, 9, 7), ellipse(12, 12, 3)],
  vm: [box(3, 5, 18, 11), [[12, 16], [12, 20]], [[8, 20], [16, 20]]],
  cloud: [[[6, 19], [4, 17], [4, 13], [6, 11], [8, 10.5], [10, 7], [14, 6], [17, 8], [18, 11], [20, 11.5], [22, 14], [21, 18], [19, 19], [6, 19]]],
  'search-index': [ellipse(10, 10, 6), [[14.5, 14.5], [20, 20]]],
};

/** Every shape name a workspace may use. */
export const SHAPES: readonly string[] = Object.keys(SHAPE_GLYPHS);

/** Plain shapes that every box already says through its kind, so no icon is drawn for them. */
export const QUIET_SHAPES: ReadonlySet<string> = new Set(['person', 'system', 'service', 'component']);

/** The lines of a shape, moved to `(x, y)` and scaled to `size`. Nothing for an unknown shape. */
export function placeGlyph(shape: string | undefined, x: number, y: number, size: number): [number, number][][] | undefined {
  if (shape === undefined || !Object.hasOwn(SHAPE_GLYPHS, shape)) return undefined;
  const k = size / 24;
  return SHAPE_GLYPHS[shape]!.map((line) => line.map(([px, py]): [number, number] => [round(x + px * k), round(y + py * k)]));
}

/** Like `placeGlyph`, but nothing for the quiet shapes, which a box does not need an icon for. */
export const glyphLines = (shape: string | undefined, x: number, y: number, size: number) =>
  shape !== undefined && QUIET_SHAPES.has(shape) ? undefined : placeGlyph(shape, x, y, size);
