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

export interface Layout { views: Positions; routes: Routes }

/** Far enough to cover any diagram, and small enough that a typo cannot make a picture of a million pixels. */
const LIMIT = 100000;
/** More bends than this is not a line anyone drew. */
export const MAX_VIA = 12;
const round = (n: number) => Math.round(n * 10) / 10;
const byCodeUnit = (a: string, b: string) => (a < b ? -1 : 1);
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const point = (v: unknown): [number, number] | undefined =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Math.abs(n) <= LIMIT) ? [v[0] as number, v[1] as number] : undefined;

/** Reads the layout file. What is good is kept; each thing that is not is skipped with a warning, and that part is laid out automatically. */
export function loadPositions(fs: FileSystem, file: string, diagnostics: Diagnostic[]): Layout | undefined {
  if (!fs.exists(file)) return undefined;
  const warn = (message: string) => diagnostics.push({ severity: 'warning', code: 'layout-file', message, file, span: { start: 0, end: 0 } });
  let text: string;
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
    warn(`${LAYOUT_FILE} is not valid JSON, so every box is laid out automatically`);
    return undefined;
  }
  const top = data as { version?: unknown; views?: unknown; routes?: unknown } | null;
  if (!isObject(top) || top.version !== 1 || !isObject(top.views)) {
    warn(`${LAYOUT_FILE} should hold "version": 1 and "views", so every box is laid out automatically`);
    return undefined;
  }
  const views: Positions = {};
  for (const [view, boxes] of Object.entries(top.views)) {
    if (view === '__proto__' || !isObject(boxes)) {
      warn(`${LAYOUT_FILE} has nothing usable for diagram ${view}`);
      continue;
    }
    const kept: Record<string, { x: number; y: number }> = {};
    for (const [id, at] of Object.entries(boxes)) {
      const { x, y } = (at ?? {}) as { x?: unknown; y?: unknown };
      if (id === '__proto__' || typeof x !== 'number' || typeof y !== 'number' || Math.abs(x) > LIMIT || Math.abs(y) > LIMIT) warn(`${LAYOUT_FILE} has no usable place for ${id} in diagram ${view}`);
      else kept[id] = { x, y };
    }
    if (Object.keys(kept).length) views[view] = kept;
  }
  const routes: Routes = {};
  for (const [view, lines] of Object.entries(isObject(top.routes) ? top.routes : {})) {
    if (view === '__proto__' || !isObject(lines)) {
      warn(`${LAYOUT_FILE} has no usable lines for diagram ${view}`);
      continue;
    }
    const kept: Record<string, Route> = {};
    for (const [key, entry] of Object.entries(lines)) {
      const { via, label } = (isObject(entry) ? entry : {}) as { via?: unknown; label?: unknown };
      const points = Array.isArray(via) && via.length <= MAX_VIA ? via.map(point) : undefined;
      const spot = label === undefined ? undefined : point(label);
      const good = key !== '__proto__' && (points === undefined ? via === undefined : points.every((p) => p !== undefined)) && (label === undefined || spot !== undefined) && (via !== undefined || label !== undefined);
      if (!good) warn(`${LAYOUT_FILE} has no usable route for ${key} in diagram ${view}`);
      else kept[key] = { ...(points?.length ? { via: points as [number, number][] } : {}), ...(spot ? { label: spot } : {}) };
    }
    for (const key of Object.keys(kept)) if (!kept[key]!.via && !kept[key]!.label) delete kept[key];
    if (Object.keys(kept).length) routes[view] = kept;
  }
  return { views, routes };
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
  const parts = [section('views', views, (at: { x: number; y: number }) => `{ "x": ${round(at.x)}, "y": ${round(at.y)} }`)];
  if (Object.keys(routes).length) parts.push(section('routes', routes, (r: Route) => `{ ${[r.via ? `"via": [${r.via.map(pair).join(', ')}]` : '', r.label ? `"label": ${pair(r.label)}` : ''].filter(Boolean).join(', ')} }`));
  return `{\n  "version": 1,\n${parts.join(',\n')}\n}\n`;
}
