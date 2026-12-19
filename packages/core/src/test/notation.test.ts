import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NOTATION_GROUPS, NOTATION_SHAPES, SHAPES, loadSources, outlineOf } from '../index.js';

describe('notation shapes', () => {
  it('cover UML, entity-relationship, flowchart, BPMN and network diagrams', () => {
    assert.deepEqual(Object.keys(NOTATION_GROUPS), ['UML', 'Entity-relationship', 'Flowchart', 'BPMN', 'Network']);
    assert.ok(NOTATION_GROUPS.UML!.length >= 15);
    assert.ok(NOTATION_GROUPS['Entity-relationship']!.length >= 10);
    assert.ok(NOTATION_GROUPS.Flowchart!.length >= 10);
    assert.ok(NOTATION_GROUPS.BPMN!.length >= 8);
    assert.ok(NOTATION_SHAPES.length >= 45);
    assert.equal(Object.values(NOTATION_GROUPS).flat().length, NOTATION_SHAPES.length);
    for (const shape of NOTATION_SHAPES) assert.ok(!SHAPES.includes(shape), `${shape} is a notation shape, not an icon`);
  });

  it('draws each one inside the box it is given, and no further than a few points outside', () => {
    for (const shape of NOTATION_SHAPES) {
      const o = outlineOf(shape, 100, 200, 200, 72)!;
      assert.ok(o.body || o.lines.length || o.solid.length, shape);
      for (const [x, y] of [...(o.body ?? []), ...o.lines.flat(), ...o.solid.flat()]) {
        assert.ok(x >= 90 && x <= 310 && y >= 190 && y <= 282, `${shape} reaches ${x},${y}`);
        assert.ok(Number.isFinite(x) && Number.isFinite(y), shape);
      }
      assert.ok(o.chars > 0 && o.chars <= 24, shape);
    }
  });

  it('closes every silhouette, so that it can be filled', () => {
    for (const shape of NOTATION_SHAPES) {
      const body = outlineOf(shape, 0, 0, 200, 72)!.body;
      if (body) assert.deepEqual(body[0], body.at(-1), shape);
    }
  });

  it('says what a shape needs: a figure moves the text down, a diamond has no room for details', () => {
    assert.equal(outlineOf('uml-actor', 0, 0, 200, 72)!.body, undefined);
    assert.ok(outlineOf('uml-actor', 0, 0, 200, 72)!.shift > 0);
    assert.equal(outlineOf('flow-decision', 0, 0, 200, 72)!.roomy, false);
    assert.equal(outlineOf('uml-class', 0, 0, 200, 72)!.roomy, true);
    assert.equal(outlineOf('uml-interface', 0, 0, 200, 72)!.dashed, true);
    assert.equal(outlineOf('uml-initial', 0, 0, 200, 72)!.solid.length, 1);
    assert.equal(outlineOf('uml-class', 0, 0, 200, 72)!.shift, 0);
  });

  it('is nothing for a shape that is not a notation shape', () => {
    assert.equal(outlineOf('database', 0, 0, 200, 72), undefined);
    assert.equal(outlineOf(undefined, 0, 0, 200, 72), undefined);
  });

  it('is accepted as a shape in a workspace, and a typo is met with the real names', () => {
    const run = (shape: string) => loadSources({ '/w/workspace.topo': `workspace w "W" {\n}\nsystem s {\n  container c {\n    shape ${shape}\n  }\n}` }, '/w/workspace.topo').diagnostics.filter((d) => d.code === 'unknown-shape');
    assert.deepEqual(run('uml-usecase'), []);
    const bad = run('uml-usecas');
    assert.equal(bad.length, 1);
    assert.match(bad[0]!.message, /did you mean 'uml-usecase'/);
    assert.match(bad[0]!.message, /flow-decision/);
  });

  it('draws the cloud as one clean outline that never crosses itself', () => {
    const poly = outlineOf('net-cloud', 0, 0, 200, 80)!.body!;
    assert.deepEqual(poly[0], poly[poly.length - 1], 'closed');
    const cross = (a: number[], b: number[], c: number[], d: number[]) => {
      const o = (p: number[], q: number[], r: number[]) => Math.sign((q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!));
      return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b) && o(a, b, c) !== 0 && o(a, b, d) !== 0 && o(c, d, a) !== 0 && o(c, d, b) !== 0;
    };
    const segs = poly.slice(1).map((q, i) => [poly[i]!, q] as const);
    for (let i = 0; i < segs.length; i++) for (let j = i + 2; j < segs.length; j++) {
      if (i === 0 && j === segs.length - 1) continue;
      assert.ok(!cross(segs[i]![0], segs[i]![1], segs[j]![0], segs[j]![1]), `segments ${i} and ${j} cross`);
    }
    const xs = poly.map((p) => p[0]!), ys = poly.map((p) => p[1]!);
    assert.ok(Math.min(...xs) >= 0 && Math.max(...xs) <= 200 && Math.min(...ys) >= 0 && Math.max(...ys) <= 80, 'inside its box');
    // The middle of the box, where the name is written, is inside the outline.
    const inside = (px: number, py: number) => poly.slice(1).reduce((n, q, i) => { const a = poly[i]!; return n + ((a[1]! > py) !== (q[1]! > py) && px < a[0]! + ((py - a[1]!) * (q[0]! - a[0]!)) / (q[1]! - a[1]!) ? 1 : 0); }, 0) % 2 === 1;
    for (const [px, py] of [[100, 40], [60, 40], [140, 40], [100, 30]] as const) assert.ok(inside(px, py), `${px},${py} is inside`);
  });
});
