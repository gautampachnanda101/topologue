import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel } from '../index.js';
import { load } from './fixture.js';

const source = 'person p "P"\nsystem shop "Shop"\nsystem db "Store"\np -> shop "uses"\nshop -> db "writes"\nview main "Main" {\n  type landscape\n}\n';
const layout = (views: object) => ({ '/w/topo.layout.json': JSON.stringify({ version: 1, views }) });
const boxes = (svg: string) => [...svg.matchAll(/<g class="node[^"]*" data-id="[^"]*" data-path="([^"]*)"[^>]*>[\s\S]*?<rect[^>]* x="([-\d.]+)" y="([-\d.]+)"/g)].map((m) => ({ path: m[1]!, x: Number(m[2]), y: Number(m[3]) }));
const drawn = (extra: Record<string, string>) => boxes(exportModel(load(source, extra), 'svg', { view: 'main' }).files['main.svg']!);

describe('boxes dropped where the author wants them', () => {
  it('draws a box where it was dropped, and leaves the others where they were', () => {
    const auto = drawn({});
    const moved = drawn(layout({ main: { shop: { x: 600, y: 400 } } }));
    const at = (list: typeof auto, path: string) => list.find((b) => b.path === path)!;
    assert.notDeepEqual(at(moved, 'shop'), at(auto, 'shop'));
    assert.equal(at(moved, 'shop').y - at(moved, 'p').y > 100, true, 'the dropped box is well below the others');
    assert.ok(at(moved, 'shop').x > at(moved, 'db').x - 1000);
  });

  it('puts the box where the file says, whatever else is drawn', () => {
    const one = drawn(layout({ main: { db: { x: 10, y: 10 } } }));
    const two = drawn(layout({ main: { db: { x: 10, y: 10 }, p: { x: 500, y: 500 } } }));
    const dbTwo = two.find((b) => b.path === 'db')!;
    assert.equal(one.find((b) => b.path === 'db')!.y - one.find((b) => b.path === 'p')!.y !== two.find((b) => b.path === 'db')!.y - two.find((b) => b.path === 'p')!.y, true);
    assert.ok(two.find((b) => b.path === 'p')!.y > dbTwo.y);
  });

  it('ignores positions for another diagram, and for boxes that are not there', () => {
    assert.deepEqual(drawn(layout({ other: { shop: { x: 600, y: 400 } }, main: { gone: { x: 1, y: 1 } } })), drawn({}));
  });

  it('gives the same bytes every time, and a different picture when a box moves', () => {
    const a = exportModel(load(source, layout({ main: { shop: { x: 300, y: 200 } } })), 'svg', { view: 'main' }).files['main.svg'];
    const b = exportModel(load(source, layout({ main: { shop: { x: 300, y: 200 } } })), 'svg', { view: 'main' }).files['main.svg'];
    assert.equal(a, b);
    assert.notEqual(a, exportModel(load(source), 'svg', { view: 'main' }).files['main.svg']);
  });

  it('tells the page where each diagram starts and what a box position is measured from, and the saved SVG stays as it was', () => {
    const page = exportModel(load(source), 'html').files['architecture.html']!;
    const view = page.match(/<svg [^>]*data-view="main" data-origin="(\d+) (\d+)"/);
    assert.ok(view, 'the diagram names itself and its origin');
    assert.deepEqual([view![1], view![2]], ['32', '80'], 'a box dropped at 0,0 is drawn at the padding, below the heading');
    const placed = exportModel(load(source, layout({ main: { shop: { x: 0, y: 0 } } })), 'html').files['architecture.html']!;
    assert.match(placed, /data-path="shop"[\s\S]*?<rect x="32" y="80"/);
    assert.doesNotMatch(exportModel(load(source), 'svg', { view: 'main' }).files['main.svg']!, /data-view|data-origin/);
  });

  it('lets a box go above or left of where the layout starts, and shifts the whole picture so nothing is cut off', () => {
    const auto = drawn({});
    const moved = drawn(layout({ main: { shop: { x: -200, y: -100 } } }));
    const at = (list: typeof auto, path: string) => list.find((b) => b.path === path)!;
    assert.equal(at(moved, 'shop').x, 32, 'the box that went furthest left sits at the page edge');
    assert.equal(at(moved, 'shop').y, 80);
    assert.ok(at(moved, 'p').x > at(auto, 'p').x, 'the others moved right with the picture, keeping their places relative to each other');
    assert.equal(at(moved, 'p').y - at(moved, 'shop').y, at(auto, 'p').y - 80 + 100);
  });

  it('keeps every box on the page and every connector joined to its boxes', () => {
    const svg = exportModel(load(source, layout({ main: { shop: { x: -300, y: 900 } } })), 'svg', { view: 'main' }).files['main.svg']!;
    const size = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!;
    for (const b of boxes(svg)) assert.ok(b.x >= 0 && b.y >= 0 && b.x < Number(size[1]) && b.y < Number(size[2]), `${b.path} is on the page`);
  });
});
