import type { Diagnostic } from './diagnostics.js';
import type { FileSystem } from './fs.js';

/** Where a workspace keeps the places its author dropped boxes, next to workspace.topo. */
export const LAYOUT_FILE = 'topo.layout.json';

/** The top left corner of a box, in the units the diagram is laid out in, for each diagram and each box. */
export type Positions = Record<string, Record<string, { x: number; y: number }>>;

/** Far enough to cover any diagram, and small enough that a typo cannot make a picture of a million pixels. */
const LIMIT = 100000;
const round = (n: number) => Math.round(n * 10) / 10;

/** Reads the layout file. What is good is kept; each thing that is not is skipped with a warning, and the box is laid out automatically. */
export function loadPositions(fs: FileSystem, file: string, diagnostics: Diagnostic[]): Positions | undefined {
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
  const top = data as { version?: unknown; views?: unknown } | null;
  if (typeof top !== 'object' || top === null || top.version !== 1 || typeof top.views !== 'object' || top.views === null || Array.isArray(top.views)) {
    warn(`${LAYOUT_FILE} should hold "version": 1 and "views", so every box is laid out automatically`);
    return undefined;
  }
  const positions: Positions = {};
  for (const [view, boxes] of Object.entries(top.views)) {
    if (view === '__proto__' || typeof boxes !== 'object' || boxes === null || Array.isArray(boxes)) {
      warn(`${LAYOUT_FILE} has nothing usable for diagram ${view}`);
      continue;
    }
    const kept: Record<string, { x: number; y: number }> = {};
    for (const [id, at] of Object.entries(boxes)) {
      const { x, y } = (at ?? {}) as { x?: unknown; y?: unknown };
      if (id === '__proto__' || typeof x !== 'number' || typeof y !== 'number' || Math.abs(x) > LIMIT || Math.abs(y) > LIMIT) warn(`${LAYOUT_FILE} has no usable place for ${id} in diagram ${view}`);
      else kept[id] = { x, y };
    }
    if (Object.keys(kept).length) positions[view] = kept;
  }
  return positions;
}

/** The layout file as text: sorted, one box a line, positions to a tenth, so the same boxes always give the same bytes. */
export function printPositions(positions: Positions): string {
  const views = Object.keys(positions).sort((a, b) => (a < b ? -1 : 1)).map((view) => {
    const boxes = Object.keys(positions[view]!).sort((a, b) => (a < b ? -1 : 1)).map((id) => `      ${JSON.stringify(id)}: { "x": ${round(positions[view]![id]!.x)}, "y": ${round(positions[view]![id]!.y)} }`);
    return `    ${JSON.stringify(view)}: {\n${boxes.join(',\n')}\n    }`;
  });
  return `{\n  "version": 1,\n  "views": {${views.length ? `\n${views.join(',\n')}\n  ` : ''}}\n}\n`;
}
