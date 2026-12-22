import type { Diagnostic } from './diagnostics.js';
import type { FileSystem } from './fs.js';

/** Where a workspace keeps the places its author dropped boxes and moved lines, next to workspace.topo. */
export const LAYOUT_FILE = 'topo.layout.json';

/** The top left corner of a box, in the units the diagram is laid out in, for each diagram and each box. */
export type Positions = Record<string, Record<string, { x: number; y: number }>>;

/** What the author changed about one connector: the points it bends through, and where its text sits. */
export interface Route {
  via?: [number, number][];
  label?: [number, number];
}
/** Routes for each diagram, by connector: `from->to`, the paths of the two ends. */
export type Routes = Record<string, Record<string, Route>>;

/** How big the author made a box, when they did: a width, a height, or both, for each diagram and each box. */
export type Sizes = Record<string, Record<string, { w?: number; h?: number }>>;
/** The smallest and largest a box can be made: small enough to read, large enough to hold a drawing, too small or large to be a typo. */
export const SIZE_LIMITS = { minW: 120, maxW: 640, minH: 48, maxH: 640 };

export interface Layout { views: Positions; routes: Routes; sizes: Sizes }

/** Far enough to cover any diagram, and small enough that a typo cannot make a picture of a million pixels. */
const LIMIT = 100000;
/** More bends than this is not a line anyone drew. */
export const MAX_VIA = 12;
const round = (n: number) => Math.round(n * 10) / 10;
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : 1);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const point = (v: unknown): [number, number] | undefined =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Math.abs(n) <= LIMIT) ? [v[0] as number, v[1] as number] : undefined;

/**
 * Where JSON stops making sense: the offset of the first character that does not belong, or the length of the text when it ends too soon.
 * Newer JavaScript engines say what was wrong but not where, and a person fixing the file needs the place.
 */
export function jsonErrorAt(text: string): number | undefined {
  let i = 0;
  const fail = (at = i): never => { throw at; };
  const space = () => { while (i < text.length && ' \n\r\t'.includes(text[i]!)) i++; };
  const word = () => {
    if (text[i] !== '"') fail();
    i++;
    while (text[i] !== '"') {
      if (i >= text.length || text[i] === '\n') fail();
      i += text[i] === '\\' ? 2 : 1;
    }
    i++;
  };
  const value = (): void => {
    space();
    const c = text[i];
    if (c === '{') {
      i++;
      space();
      if (text[i] === '}') { i++; return; }
      for (;;) {
        space(); word(); space();
        if (text[i] !== ':') fail();
        i++;
        value();
        space();
        if (text[i] === ',') { i++; continue; }
        if (text[i] !== '}') fail();
        i++;
        return;
      }
    } else if (c === '[') {
      i++;
      space();
      if (text[i] === ']') { i++; return; }
      for (;;) {
        value();
        space();
        if (text[i] === ',') { i++; continue; }
        if (text[i] !== ']') fail();
        i++;
        return;
      }
    } else if (c === '"') word();
    else {
      const m = /-?\d+(\.\d+)?([eE][+-]?\d+)?|true|false|null/y;
      m.lastIndex = i;
      if (!m.test(text)) fail();
      i = m.lastIndex;
    }
  };
  try {
    value();
    space();
    return i < text.length ? i : undefined;
  } catch (at) {
    return at as number;
  }
}

/** Reads the layout file. What is good is kept; each thing that is not is skipped with a warning, and that part is laid out automatically. */
export function loadPositions(fs: FileSystem, file: string, diagnostics: Diagnostic[]): Layout | undefined {
  if (!fs.exists(file)) return undefined;
  let text: string;
  /** Where in the file a name is written, so a warning can point at it. */
  const mark = (name?: string): { start: number; end: number } => {
    const at = name === undefined ? -1 : text.indexOf(JSON.stringify(name));
    return at < 0 ? { start: 0, end: 0 } : { start: at, end: at + JSON.stringify(name).length };
  };
  const warn = (message: string, name?: string, span?: { start: number; end: number }) => diagnostics.push({ severity: 'warning', code: 'layout-file', message, file, span: span ?? mark(name) });
  try {
    text = fs.readFile(file);
  } catch (error) {
    warn(`${LAYOUT_FILE} could not be read (${(error as Error).message}), so every box is laid out automatically`);
    return undefined;
  }
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    const at = jsonErrorAt(text) ?? 0;
    warn(`${LAYOUT_FILE} is not valid JSON, so every box is laid out automatically`, undefined, { start: Math.min(at, text.length), end: Math.min(at + 1, text.length) });
    return undefined;
  }
  const top = data as { version?: unknown; views?: unknown; routes?: unknown; sizes?: unknown } | null;
  if (!isObject(top) || top.version !== 1 || !isObject(top.views)) {
    warn(`${LAYOUT_FILE} should hold "version": 1 and "views", so every box is laid out automatically`);
    return undefined;
  }
  const views: Positions = {};
  for (const [view, boxes] of Object.entries(top.views)) {
    if (view === '__proto__' || !isObject(boxes)) {
      warn(`${LAYOUT_FILE} has nothing usable for diagram ${view}`, view);
      continue;
    }
    const kept: Record<string, { x: number; y: number }> = {};
    for (const [id, at] of Object.entries(boxes)) {
      const { x, y } = (at ?? {}) as { x?: unknown; y?: unknown };
      if (id === '__proto__' || typeof x !== 'number' || typeof y !== 'number' || Math.abs(x) > LIMIT || Math.abs(y) > LIMIT) warn(`${LAYOUT_FILE} has no usable place for ${id} in diagram ${view}`, id);
      else kept[id] = { x, y };
    }
    if (Object.keys(kept).length) views[view] = kept;
  }
  const routes: Routes = {};
  for (const [view, lines] of Object.entries(isObject(top.routes) ? top.routes : {})) {
    if (view === '__proto__' || !isObject(lines)) {
      warn(`${LAYOUT_FILE} has no usable lines for diagram ${view}`, view);
      continue;
    }
    const kept: Record<string, Route> = {};
    for (const [key, entry] of Object.entries(lines)) {
      const { via, label } = (isObject(entry) ? entry : {}) as { via?: unknown; label?: unknown };
      const points = Array.isArray(via) && via.length <= MAX_VIA ? via.map(point) : undefined;
      const spot = label === undefined ? undefined : point(label);
      const good = key !== '__proto__' && (points === undefined ? via === undefined : points.every((p) => p !== undefined)) && (label === undefined || spot !== undefined) && (via !== undefined || label !== undefined);
      if (!good) warn(`${LAYOUT_FILE} has no usable route for ${key} in diagram ${view}`, key);
      else kept[key] = { ...(points?.length ? { via: points as [number, number][] } : {}), ...(spot ? { label: spot } : {}) };
    }
    for (const key of Object.keys(kept)) if (!kept[key]!.via && !kept[key]!.label) delete kept[key];
    if (Object.keys(kept).length) routes[view] = kept;
  }
  const sizes: Sizes = {};
  const inside = (v: unknown, lo: number, hi: number) => v === undefined || (typeof v === 'number' && v >= lo && v <= hi);
  for (const [view, boxes] of Object.entries(isObject(top.sizes) ? top.sizes : {})) {
    if (view === '__proto__' || !isObject(boxes)) {
      warn(`${LAYOUT_FILE} has no usable sizes for diagram ${view}`, view);
      continue;
    }
    const kept: Record<string, { w?: number; h?: number }> = {};
    for (const [id, entry] of Object.entries(boxes)) {
      const { w, h } = (isObject(entry) ? entry : {}) as { w?: unknown; h?: unknown };
      if (id === '__proto__' || (w === undefined && h === undefined) || !inside(w, SIZE_LIMITS.minW, SIZE_LIMITS.maxW) || !inside(h, SIZE_LIMITS.minH, SIZE_LIMITS.maxH)) warn(`${LAYOUT_FILE} has no usable size for ${id} in diagram ${view}`, id);
      else kept[id] = { ...(w === undefined ? {} : { w: Math.round(w as number) }), ...(h === undefined ? {} : { h: Math.round(h as number) }) };
    }
    if (Object.keys(kept).length) sizes[view] = kept;
  }
  return { views, routes, sizes };
}

/** The layout file as text: sorted, one box or line a row, numbers to a tenth, so the same layout always gives the same bytes. */
export function printPositions(layout: Partial<Layout>): string {
  const views = layout.views ?? {}, routes = layout.routes ?? {};
  const section = (name: string, groups: Record<string, Record<string, unknown>>, row: (value: never) => string) => {
    const lines = Object.keys(groups).sort(byCodeUnit).map((view) => {
      const items = Object.keys(groups[view]!).sort(byCodeUnit).map((id) => `      ${JSON.stringify(id)}: ${row(groups[view]![id] as never)}`);
      return `    ${JSON.stringify(view)}: {\n${items.join(',\n')}\n    }`;
    });
    return `  "${name}": {${lines.length ? `\n${lines.join(',\n')}\n  ` : ''}}`;
  };
  const pair = (p: [number, number]) => `[${round(p[0])}, ${round(p[1])}]`;
  const sizes = layout.sizes ?? {};
  const parts = [section('views', views, (at: { x: number; y: number }) => `{ "x": ${round(at.x)}, "y": ${round(at.y)} }`)];
  if (Object.keys(sizes).length) parts.push(section('sizes', sizes, (z: { w?: number; h?: number }) => `{ ${[z.w === undefined ? '' : `"w": ${Math.round(z.w)}`, z.h === undefined ? '' : `"h": ${Math.round(z.h)}`].filter(Boolean).join(', ')} }`));
  if (Object.keys(routes).length) parts.push(section('routes', routes, (r: Route) => `{ ${[r.via ? `"via": [${r.via.map(pair).join(', ')}]` : '', r.label ? `"label": ${pair(r.label)}` : ''].filter(Boolean).join(', ')} }`));
  return `{\n  "version": 1,\n${parts.join(',\n')}\n}\n`;
}
