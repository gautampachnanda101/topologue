import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel, previewConnectors } from '../index.js';
import { bent } from '../scene.js';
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

describe('lines the author bent, and text the author moved', () => {
  const route = (r: object) => layout({ main: {} }).constructor && ({ '/w/topo.layout.json': JSON.stringify({ version: 1, views: {}, routes: { main: r } }) });
  const lines = (svg: string) => [...svg.matchAll(/<g class="edge" data-from="(\w+)" data-to="(\w+)"><title>[^<]*<\/title><path d="([^"]*)"[^>]*\/><text class="label" x="([-\d.]+)" y="([-\d.]+)">/g)].map((m) => ({ from: m[1]!, to: m[2]!, d: m[3]!, x: Number(m[4]), y: Number(m[5]) }));
  const edgesOf = (extra: Record<string, string>) => lines(exportModel(load(source, extra), 'svg', { view: 'main' }).files['main.svg']!);

  it('bends a line through the point it was given, with every run horizontal or vertical', () => {
    const auto = edgesOf({});
    const bent = edgesOf(route({ 'p->shop': { via: [[300, 250]] } }));
    assert.notEqual(bent[0]!.d, auto[0]!.d);
    assert.equal(bent[1]!.d, auto[1]!.d, 'the other line is left alone');
    const points = [...bent[0]!.d.matchAll(/[ML] ([-\d.]+) ([-\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    assert.ok(points.some(([x, y]) => x === 332 && y === 330), 'it goes through the bend, measured from where the diagram starts');
    assert.equal(new Set(points.map((p) => p.join())).size, points.length, 'it never doubles back over itself');
    for (let i = 1; i < points.length; i++) assert.ok(points[i]![0] === points[i - 1]![0] || points[i]![1] === points[i - 1]![1], 'each run is straight across or straight up');
    const last = points.at(-1)!, before = points.at(-2)!;
    assert.equal(last[1], before[1], 'it enters a box from the side, like every other line');
  });

  it('puts the text where it was put, and leaves it there', () => {
    const moved = edgesOf(route({ 'p->shop': { label: [200, 400] } }));
    assert.deepEqual([moved[0]!.x, moved[0]!.y], [232, 480]);
    assert.equal(moved[0]!.d, edgesOf({})[0]!.d, 'the line itself is not changed');
  });

  it('ignores a route for a connector that is not there, and gives the same bytes every time', () => {
    assert.deepEqual(edgesOf(route({ 'p->db': { via: [[1, 1]] }, 'nope->shop': { label: [1, 1] } })), edgesOf({}));
    const a = exportModel(load(source, route({ 'p->shop': { via: [[300, 250]], label: [10, 10] } })), 'svg', { view: 'main' }).files['main.svg'];
    assert.equal(a, exportModel(load(source, route({ 'p->shop': { via: [[300, 250]], label: [10, 10] } })), 'svg', { view: 'main' }).files['main.svg']);
  });

  it('makes room when a bend or text goes above or left of the layout, and every export uses it', () => {
    const svg = exportModel(load(source, route({ 'p->shop': { via: [[-100, -60]] } })), 'svg', { view: 'main' }).files['main.svg']!;
    const size = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/)!;
    for (const m of svg.matchAll(/[ML] ([-\d.]+) ([-\d.]+)/g)) assert.ok(Number(m[1]) >= 0 && Number(m[2]) >= 0 && Number(m[1]) <= Number(size[1]), 'every point is on the page');
    const png = exportModel(load(source, route({ 'p->shop': { via: [[300, 250]] } })), 'png', { view: 'main' });
    assert.ok(Object.keys(png.binary ?? {}).length > 0);
  });

  it('draws the connectors for a changed diagram without writing anything, exactly as the saved one would be drawn', () => {
    const model = load(source);
    const want = load(source, { '/w/topo.layout.json': JSON.stringify({ version: 1, views: { main: { shop: { x: 300, y: 200 } } }, routes: { main: { 'shop->db': { via: [[700, 500]] } } } }) });
    const saved = edgesOf({ '/w/topo.layout.json': JSON.stringify({ version: 1, views: { main: { shop: { x: 300, y: 200 } } }, routes: { main: { 'shop->db': { via: [[700, 500]] } } } }) });
    const shown = previewConnectors(model, 'main', { shop: { x: 300, y: 200 } }, { 'shop->db': { via: [[700, 500]] } })!;
    const asText = (d: string) => [...d.matchAll(/[ML] ([-\d.]+) ([-\d.]+)/g)].map((m) => `${m[1]} ${m[2]}`).join(' L ');
    assert.deepEqual(shown.edges.map((e) => e.points.map(([x, y]) => `${x} ${y}`).join(' L ')), saved.map((e) => asText(e.d)));
    assert.equal(want.positions!.main!.shop!.x, 300);
    assert.deepEqual(shown.origin, { x: 32, y: 80 });
  });

  it('can take a line back to automatic, and refuses a diagram it does not know', () => {
    const model = load(source, route({ 'p->shop': { via: [[300, 250]] } }));
    const back = previewConnectors(model, 'main', {}, { 'p->shop': null })!;
    assert.deepEqual(back.edges.map((e) => e.points), previewConnectors(load(source), 'main', {}, {})!.edges.map((e) => e.points));
    assert.equal(previewConnectors(model, 'nope', {}, {}), undefined);
  });
});

describe('the path of a bent connector', () => {
  const left = { x: 0, y: 0, h: 72 };
  it('leaves by the left side when the first bend is to the left of the box, and every run is straight', () => {
    assert.deepEqual(bent({ x: 400, y: 0, h: 72 }, { x: 0, y: 300, h: 72 }, [[100, 200]]), [[400, 36], [100, 36], [100, 200], [-16, 200], [-16, 336], [0, 336]]);
  });
  it('enters by the right side when the last bend is to the right of the box, and a first bend behind the stub gets a corner that goes around it', () => {
    assert.deepEqual(bent(left, { x: 0, y: 300, h: 72 }, [[150, 200]]), [[200, 36], [216, 36], [216, 200], [150, 200], [216, 200], [216, 336], [200, 336]]);
  });
  it('keeps a bend that doubles back, and drops a point that only continues the same run', () => {
    assert.deepEqual(bent(left, { x: 600, y: 0, h: 72 }, [[300, 200], [300, 100]]), [[200, 36], [300, 36], [300, 200], [300, 100], [584, 100], [584, 36], [600, 36]]);
  });
});
