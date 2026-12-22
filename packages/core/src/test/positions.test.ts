import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LAYOUT_FILE, jsonErrorAt, loadSources, printPositions } from '../index.js';

const load = (layout?: string) => loadSources({ '/w/workspace.topo': 'system s\n', ...(layout === undefined ? {} : { '/w/topo.layout.json': layout }) }, '/w/workspace.topo');
const warnings = (layout: string) => load(layout).diagnostics.filter((d) => d.code === 'layout-file').map((d) => d.message);

describe('where the author put the boxes', () => {
  it('has no positions when there is no layout file', () => {
    assert.equal(load().positions, undefined);
    assert.equal(LAYOUT_FILE, 'topo.layout.json');
  });

  it('reads the places boxes were dropped, by diagram and box', () => {
    const m = load('{"version":1,"views":{"overview":{"shop":{"x":40,"y":-8.5},"customer":{"x":0,"y":0}}}}');
    assert.deepEqual(m.positions, { overview: { shop: { x: 40, y: -8.5 }, customer: { x: 0, y: 0 } } });
    assert.deepEqual(m.diagnostics.filter((d) => d.code === 'layout-file'), []);
  });

  it('keeps what is good and warns about what is not', () => {
    assert.match(warnings('{nope')[0]!, /not valid JSON/);
    assert.match(warnings('null')[0]!, /should hold/);
    assert.match(warnings('5')[0]!, /should hold/);
    assert.equal(load('{"version":1,"views":{"v":{"a":null}}}').positions?.v, undefined);
    assert.equal(warnings('{"version":1,"views":{"v":null,"w":[]}}').length, 2);
    assert.match(warnings('{"version":1,"views":null}')[0]!, /should hold/);
    assert.match(warnings('{"version":1,"views":[]}')[0]!, /should hold/);
    assert.match(warnings('[]')[0]!, /should hold "version": 1 and "views"/);
    assert.match(warnings('{"version":2,"views":{}}')[0]!, /should hold "version": 1 and "views"/);
    assert.match(warnings('{"version":1,"views":{"v":5}}')[0]!, /diagram v/);
    const mixed = load('{"version":1,"views":{"v":{"a":{"x":1,"y":2},"b":{"x":"1","y":2},"c":{"x":1e9,"y":0},"d":null,"e":{"x":1,"y":"2"},"f":{"x":1,"y":-1e9}}}}');
    assert.deepEqual(mixed.positions, { v: { a: { x: 1, y: 2 } } });
    assert.equal(mixed.diagnostics.filter((d) => d.code === 'layout-file').length, 5);
  });

  it('is not fooled by names that are special in objects', () => {
    const m = load('{"version":1,"views":{"__proto__":{"a":{"x":1,"y":1}},"v":{"__proto__":{"x":3,"y":3},"constructor":{"x":2,"y":2}}}}');
    assert.deepEqual(Object.keys(m.positions!), ['v']);
    assert.deepEqual(Object.keys(m.positions!.v!), ['constructor']);
    assert.equal(({} as { x?: number }).x, undefined);
    assert.equal(m.diagnostics.filter((d) => d.code === 'layout-file').length, 2);
  });

  it('writes the file the same way every time: sorted, rounded, one box per line', () => {
    const text = printPositions({ views: { b: { z: { x: 1.26, y: 2 }, a: { x: 0, y: -3 } }, a: { q: { x: 8, y: 8 } } } });
    assert.equal(text, '{\n  "version": 1,\n  "views": {\n    "a": {\n      "q": { "x": 8, "y": 8 }\n    },\n    "b": {\n      "a": { "x": 0, "y": -3 },\n      "z": { "x": 1.3, "y": 2 }\n    }\n  }\n}\n');
    assert.equal(printPositions({}), '{\n  "version": 1,\n  "views": {}\n}\n');
    assert.deepEqual(load(text).positions, { a: { q: { x: 8, y: 8 } }, b: { a: { x: 0, y: -3 }, z: { x: 1.3, y: 2 } } });
  });

  it('sorts views and boxes whatever order they come in', () => {
    const at = { x: 1, y: 1 };
    const text = printPositions({ views: { m: { d: at, b: at, c: at, a: at }, c: { z: at, y: at }, a: { q: at }, b: { r: at, s: at } } });
    const keys = [...text.matchAll(/^ {4,6}"(\w)"/gm)].map((m) => m[1]);
    assert.deepEqual(keys, ['a', 'q', 'b', 'r', 's', 'c', 'y', 'z', 'm', 'a', 'b', 'c', 'd']);
  });

  it('reads how the author bent connectors and where they put the text', () => {
    const m = load('{"version":1,"views":{},"routes":{"main":{"shop->db":{"via":[[10,20],[30.55,40]],"label":[5,6]},"p->shop":{"label":[1,2]},"a->b":{"via":[[1,1]]}}}}');
    assert.deepEqual(m.routes, { main: { 'shop->db': { via: [[10, 20], [30.55, 40]], label: [5, 6] }, 'p->shop': { label: [1, 2] }, 'a->b': { via: [[1, 1]] } } });
    assert.deepEqual(m.diagnostics.filter((d) => d.code === 'layout-file'), []);
    assert.deepEqual(load('{"version":1,"views":{}}').routes, {});
  });

  it('keeps the good routes and warns about each bad one', () => {
    const many = JSON.stringify(Array.from({ length: 13 }, (_, i) => [i, i]));
    const bad = `{"version":1,"views":{},"routes":{"v":{"a->b":{"via":[[1,"2"]]},"c->d":{},"e->f":{"label":[1]},"g->h":{"via":[[1,2,3]]},"i->j":{"via":{}},"k->l":{"via":${many}},"m->n":{"via":[],"label":[9,9]},"o->p":{"via":[]},"q->r":5,"__proto__":{"label":[1,1]},"ok->ok":{"via":[[1,1]]}},"w":5,"__proto__":{},"x":null}}`;
    const m = load(bad);
    assert.deepEqual(m.routes, { v: { 'm->n': { label: [9, 9] }, 'ok->ok': { via: [[1, 1]] } } });
    assert.equal(m.diagnostics.filter((d) => d.code === 'layout-file').length, 11);
    assert.deepEqual(load('{"version":1,"views":{},"routes":5}').routes, {});
    assert.deepEqual(load('{"version":1,"views":{},"routes":{"v":{"a->b":{"via":[[1e9,0]]}}}}').routes, {});
  });

  it('writes routes in order, one connector a row, and they read back the same', () => {
    const text = printPositions({ views: { m: { a: { x: 1, y: 2 } } }, routes: { z: { 'b->c': { label: [3, 4.04] } }, a: { 'x->y': { via: [[1, 2], [3.33, 4]], label: [0, 0] }, 'a->b': { via: [[9, 9]] } } } });
    assert.equal(text, '{\n  "version": 1,\n  "views": {\n    "m": {\n      "a": { "x": 1, "y": 2 }\n    }\n  },\n  "routes": {\n    "a": {\n      "a->b": { "via": [[9, 9]] },\n      "x->y": { "via": [[1, 2], [3.3, 4]], "label": [0, 0] }\n    },\n    "z": {\n      "b->c": { "label": [3, 4] }\n    }\n  }\n}\n');
    assert.deepEqual(load(text).routes, { a: { 'a->b': { via: [[9, 9]] }, 'x->y': { via: [[1, 2], [3.3, 4]], label: [0, 0] } }, z: { 'b->c': { label: [3, 4] } } });
  });

  it('reads how big the author made a box: a width, a height or both', () => {
    const m = load('{"version":1,"views":{},"sizes":{"main":{"shop":{"w":300.4,"h":120},"db":{"w":200},"p":{"h":90}}}}');
    assert.deepEqual(m.sizes, { main: { shop: { w: 300, h: 120 }, db: { w: 200 }, p: { h: 90 } } });
    assert.deepEqual(m.diagnostics.filter((d) => d.code === 'layout-file'), []);
    assert.deepEqual(load('{"version":1,"views":{}}').sizes, {});
    assert.equal(load().sizes, undefined);
  });

  it('keeps the good sizes, and warns about a size that is missing, not a number or too small or large', () => {
    const bad = '{"version":1,"views":{},"sizes":{"v":{"a":{},"b":{"w":50},"c":{"w":9999},"d":{"h":10},"e":{"h":"9"},"f":null,"g":{"w":200,"h":9999},"ok":{"w":400,"h":100},"__proto__":{"w":200}},"__proto__":{"a":{"w":200}},"x":5}}';
    const m = load(bad);
    assert.deepEqual(m.sizes, { v: { ok: { w: 400, h: 100 } } });
    assert.equal(m.diagnostics.filter((d) => d.code === 'layout-file').length, 10);
    assert.deepEqual(load('{"version":1,"views":{},"sizes":5}').sizes, {});
  });

  it('writes sizes after the places, sorted, and they read back the same', () => {
    const text = printPositions({ views: { m: { a: { x: 1, y: 2 } } }, sizes: { z: { b: { w: 300 } }, a: { y: { h: 90.4 }, x: { w: 250, h: 100 } } } });
    assert.equal(text, '{\n  "version": 1,\n  "views": {\n    "m": {\n      "a": { "x": 1, "y": 2 }\n    }\n  },\n  "sizes": {\n    "a": {\n      "x": { "w": 250, "h": 100 },\n      "y": { "h": 90 }\n    },\n    "z": {\n      "b": { "w": 300 }\n    }\n  }\n}\n');
    assert.deepEqual(load(text).sizes, { a: { x: { w: 250, h: 100 }, y: { h: 90 } }, z: { b: { w: 300 } } });
    assert.ok(!printPositions({ views: {}, sizes: {} }).includes('sizes'));
  });

  it('says where JSON stops making sense', () => {
    const at = (text: string) => jsonErrorAt(text);
    assert.equal(at('{"a": 1}'), undefined);
    assert.equal(at(' [1, 2.5e3, -4, true, false, null, "x\\"y", {}, []] '), undefined);
    assert.equal(at('{"a": }'), 6);
    assert.equal(at('{"a" 1}'), 5);
    assert.equal(at('{"a": 1,}'), 8);
    assert.equal(at('{a: 1}'), 1);
    assert.equal(at('{"a": 1 "b": 2}'), 8);
    assert.equal(at('[1 2]'), 3);
    assert.equal(at('[1,'), 3);
    assert.equal(at('{"a": "open'), 11);
    assert.equal(at('{"a": "two\nlines"}'), 10);
    assert.equal(at('{} extra'), 3);
    assert.equal(at(''), 0);
    assert.equal(at('{"a": nope}'), 6);
    assert.equal(at('{'), 1);
  });

  it('points a warning at the mistake in the file, and at the name it is about', () => {
    const mistake = load('{\n  "version": 1,\n  "views": {\n    "v": { "a": { "x": 1, "y": } }\n  }\n}\n').diagnostics.find((d) => d.code === 'layout-file')!;
    assert.equal(mistake.span.start, 62);
    assert.equal(mistake.span.end, 63);
    const text = '{"version":1,"views":{"v":{"a":{"x":"1","y":2}}}}';
    const named = load(text).diagnostics.find((d) => d.code === 'layout-file')!;
    assert.equal(text.slice(named.span.start, named.span.end), '"a"');
    const unnamed = load('{"version":2,"views":{}}').diagnostics.find((d) => d.code === 'layout-file')!;
    assert.deepEqual(unnamed.span, { start: 0, end: 0 });
    const escaped = load('{"version":1,"views":{"v":{"\\u0061":{"x":"1","y":2}}}}').diagnostics.find((d) => d.code === 'layout-file')!;
    assert.deepEqual(escaped.span, { start: 0, end: 0 }, 'a name written with an escape is not found in the text, so the warning is for the whole file');
  });
});
