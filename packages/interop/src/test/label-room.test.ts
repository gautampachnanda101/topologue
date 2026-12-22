/** Connector text is read, so it is not put over a box or over other text, and it keeps off other connectors where there is room. */
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadWorkspace } from '@topologue/core';
import { scenes } from '../diagrams.js';
import type { Scene } from '../scene.js';

const examples = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../examples');
const LETTER = 7;
type Rect = { x0: number; x1: number; y0: number; y1: number };
const hit = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
const textOf = (e: Scene['edges'][number]): Rect => { const half = ([...e.label].length * LETTER) / 2; return { x0: e.x - half, x1: e.x + half, y0: e.y - 9, y1: e.y + 3 }; };

/** What is wrong with the text of one picture: over a box, over other text, or over another connector. */
const trouble = (s: Scene) => {
  const found = { boxes: 0, labels: 0, lines: 0 };
  s.edges.forEach((e, i) => {
    const r = textOf(e);
    for (const n of s.nodes) if (hit(r, { x0: n.x, x1: n.x + 200, y0: n.y, y1: n.y + n.h })) found.boxes++;
    s.edges.forEach((o, k) => {
      if (k > i && hit(r, textOf(o))) found.labels++;
      if (k !== i && o.points.slice(1).some((b, j) => { const a = o.points[j]!; return hit(r, { x0: Math.min(a[0], b[0]) - 1, x1: Math.max(a[0], b[0]) + 1, y0: Math.min(a[1], b[1]) - 1, y1: Math.max(a[1], b[1]) + 1 }); })) found.lines++;
    });
  });
  return found;
};

describe('connector text in every example', () => {
  const all = readdirSync(examples).flatMap((name) => scenes(loadWorkspace(join(examples, name)), undefined, []).map((s) => ({ where: `${name}/${s.name}`, found: trouble(s) })));

  it('is never over a box or over other text', () => {
    assert.ok(all.length > 100, 'every picture of every example');
    assert.deepEqual(all.filter((a) => a.found.boxes || a.found.labels), []);
  });

  it('crosses few other connectors: no picture has more than twelve, and the examples together at most twenty (the same pictures had 335 before text looked for room)', () => {
    assert.deepEqual(all.filter((a) => a.found.lines > 12), []);
    assert.ok(all.reduce((sum, a) => sum + a.found.lines, 0) <= 20, String(all.reduce((sum, a) => sum + a.found.lines, 0)));
  });
});
