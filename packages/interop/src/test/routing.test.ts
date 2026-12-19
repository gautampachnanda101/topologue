import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dataModel, type Drawable } from '../graph.js';
import { exportModel } from '../index.js';
import { BOX, crossings, scene, type Scene } from '../scene.js';
import { everything, load } from './fixture.js';

const node = (id: string, label = id): Drawable['nodes'][number] =>
  ({ id, path: id, label, kind: 'container', technology: '', description: '', external: false, lane: '' });
const edge = (from: string, to: string, label = 'x'): Drawable['edges'][number] => ({ from, to, label, async: false });
const draw = (ids: Record<string, [number, number]>, edges: Drawable['edges']): Scene =>
  scene({ name: 'g', title: 'G', nodes: Object.keys(ids).map((id) => node(id)), edges }, new Map(Object.entries(ids).map(([id, [c, r]]) => [id, { x: c * 380, y: r * 120 }])));

type Segment = { i: number; a: [number, number]; b: [number, number] };
const segments = (s: Scene): Segment[] => s.edges.flatMap((e, i) => e.points.slice(1).map((b, k): Segment => ({ i, a: e.points[k], b })));

/** Every connector turns only at right angles, never runs through a box and never runs along another. */
function assertTidy(s: Scene) {
  const segs = segments(s);
  for (const g of segs) assert.ok(g.a[0] === g.b[0] || g.a[1] === g.b[1], 'only horizontal and vertical runs');
  for (const g of segs) {
    for (const n of s.nodes) {
      const inside = Math.max(g.a[0], g.b[0]) > n.x + 0.5 && Math.min(g.a[0], g.b[0]) < n.x + BOX.w - 0.5 && Math.max(g.a[1], g.b[1]) > n.y + 0.5 && Math.min(g.a[1], g.b[1]) < n.y + BOX.h - 0.5;
      assert.ok(!inside, `${s.edges[g.i].description} runs through ${n.node.label}`);
    }
  }
  for (const p of segs) {
    for (const q of segs) {
      if (p.i >= q.i) continue;
      const horizontal = p.a[1] === p.b[1] && q.a[1] === q.b[1], vertical = p.a[0] === p.b[0] && q.a[0] === q.b[0];
      if (!horizontal && !vertical) continue;
      const [k, l] = horizontal ? [1, 0] : [0, 1];
      const shared = Math.min(Math.max(p.a[l], p.b[l]), Math.max(q.a[l], q.b[l])) - Math.max(Math.min(p.a[l], p.b[l]), Math.min(q.a[l], q.b[l]));
      assert.ok(Math.abs(p.a[k] - q.a[k]) >= 0.5 || shared <= 0, `${s.edges[p.i].description} runs along ${s.edges[q.i].description}`);
    }
  }
}

describe('connector labels', () => {
  /** What a label needs: about seven pixels a letter, on the line beside the boxes. */
  const spanOf = (e: Scene['edges'][number]) => [e.x - ([...e.label].length * 7) / 2, e.x + ([...e.label].length * 7) / 2];
  const overlapping = (s: Scene) => s.edges.flatMap((e) => s.nodes.filter((n) => e.y - 12 < n.y + n.h && e.y + 4 > n.y && spanOf(e)[0] < n.x + BOX.w && spanOf(e)[1] > n.x).map((n) => `${e.label} over ${n.node.label}`));

  it('keeps a long label off the boxes either side of it', () => {
    const long = 'payment window ends for the customer today';
    const s = scene(
      { name: 'g', title: 'G', nodes: [node('a'), node('b'), node('c')], edges: [edge('a', 'b', long), edge('b', 'c', 'warehouse sends it out')] },
      new Map([['a', { x: 0, y: 0 }], ['b', { x: 380, y: 0 }], ['c', { x: 760, y: 0 }]]),
    );
    assert.deepEqual(overlapping(s), []);
    assert.ok([...s.edges[0].label].length <= 24, 'a label too long for the gap is shortened with an ellipsis');
    assert.match(s.edges[0].label, /…$/);
    assert.equal(s.edges[1].label, 'warehouse sends it out', 'a label that fits is left alone');
    assert.match(s.edges[0].description, /payment window ends for the customer today/, 'the description keeps the whole label');
  });

  it('keeps every label in a full workspace off the boxes', () => {
    {
      for (const f of Object.values(exportModel(load(everything), 'svg').files)) {
        const edges = [...f.matchAll(/<text class="label" x="([\d.]+)" y="([\d.]+)">([^<]*)</g)].map((m) => ({ x: +m[1]!, y: +m[2]!, text: m[3]! }));
        const nodes = [...f.matchAll(/<g class="node[^>]*>.*?<rect x="([\d.]+)" y="([\d.]+)" width="200" height="([\d.]+)"/g)].map((m) => ({ x: +m[1]!, y: +m[2]!, h: +m[3]! }));
        for (const e of edges) for (const n of nodes) {
          const half = ([...e.text].length * 7) / 2;
          assert.ok(!(e.y - 12 < n.y + n.h && e.y + 4 > n.y && e.x - half < n.x + 200 && e.x + half > n.x), `${e.text} overlaps a box`);
        }
      }
    }
  });
});

describe('connector routing', () => {
  it('runs a connector between neighbouring columns through the gap', () => {
    const s = draw({ a: [0, 0], b: [1, 1] }, [edge('a', 'b')]);
    const [first, ...rest] = s.edges[0].points;
    assert.equal(first[0], 32 + BOX.w);
    assert.equal(rest[rest.length - 1][0], 32 + 380);
    assert.equal(s.edges[0].direction, 1);
    assertTidy(s);
  });

  it('runs a connector that skips a column straight across when nothing is in the way', () => {
    const s = draw({ a: [0, 0], b: [1, 2], c: [2, 0] }, [edge('a', 'c')]);
    assert.equal(s.edges[0].points.length, 2);
    assert.equal(s.edges[0].y, s.edges[0].points[0][1] - 6);
    assertTidy(s);
  });

  it('takes a lane round a box that is in the way, below or above it', () => {
    const s = draw({ a: [0, 0], b: [1, 0], c: [2, 0], d: [2, 1] }, [edge('a', 'c', 'over'), edge('a', 'd', 'over too')]);
    assert.ok(s.edges.every((e) => e.points.length === 6));
    assert.notEqual(s.edges[0].points[2][1], s.edges[1].points[2][1], 'each connector has its own lane');
    assertTidy(s);
  });

  it('draws backward connectors, connectors within a column and connectors to self', () => {
    const s = draw({ a: [0, 0], b: [1, 0], c: [1, 1], d: [3, 0] }, [edge('b', 'a', 'back'), edge('b', 'c', 'down'), edge('c', 'c', 'self'), edge('d', 'a', 'far back')]);
    assert.deepEqual(s.edges.map((e) => e.direction), [-1, -1, -1, -1]);
    assertTidy(s);
  });

  it('keeps many connectors that share a gap and a box apart', () => {
    const ids: Record<string, [number, number]> = { hub: [0, 3], far: [2, 3] };
    const edges: Drawable['edges'] = [];
    for (let r = 0; r < 8; r++) { ids[`t${r}`] = [1, r]; ids[`s${r}`] = [0, r + 4]; edges.push(edge('hub', `t${r}`, `to ${r}`), edge(`s${r}`, 'far', `up ${r}`), edge(`t${r}`, 'hub', `back ${r}`)); }
    const s = draw(ids, edges);
    assertTidy(s);
    assert.ok(s.height >= Math.max(...s.nodes.map((n) => n.y)) + BOX.h);
  });

  it('puts the label on the longest run, above a flat one and on a tall one', () => {
    const s = draw({ a: [0, 0], b: [1, 3] }, [edge('a', 'b', 'tall')]);
    const e = s.edges[0];
    assert.equal(e.x, e.points[1][0]);
    assert.ok(e.y > e.points[1][1] && e.y < e.points[2][1]);
    const flat = draw({ a: [0, 0], b: [3, 0], m: [1, 1] }, [edge('a', 'b', 'wide')]);
    assert.equal(flat.edges[0].y, flat.edges[0].points[0][1] - 6);
  });

  it('keeps a right-hand end clear of a left-hand end across the same gap', () => {
    const s = draw({ a: [0, 0], b: [1, 0], c: [0, 1], d: [1, 1] }, [edge('a', 'b'), edge('d', 'c')]);
    const ys = s.edges.flatMap((e) => [e.points[0][1], e.points[e.points.length - 1][1]]);
    assert.equal(new Set(ys).size, 4);
    assertTidy(s);
  });

  it('counts the places where one connector crosses another', () => {
    const crossed = draw({ a: [0, 0], b: [0, 1], c: [1, 0], d: [1, 1] }, [edge('a', 'd'), edge('b', 'c')]);
    assert.equal(crossings(crossed), 1);
    const apart = draw({ a: [0, 0], b: [0, 1], c: [1, 0], d: [1, 1] }, [edge('a', 'c'), edge('b', 'd')]);
    assert.equal(crossings(apart), 0);
    assert.equal(crossings(draw({ a: [0, 0] }, [])), 0);
  });

  it('orders boxes so that two connectors that could cross do not', () => {
    const model = load('system s {\n  container a\n  container b\n  container c\n  container d\n}\ns.a -> s.d "x"\ns.b -> s.c "y"\nview v {\n  type container\n  scope s\n}\n');
    const svg = exportModel(model, 'svg').files['v.svg'];
    const rows = [...svg.matchAll(/<g class="node[^>]*><title>([a-d])[^<]*<\/title><rect x="([\d.]+)" y="([\d.]+)"/g)].map((m) => `${m[1]}${m[2]},${m[3]}`);
    const y = (id: string) => +rows.find((r) => r.startsWith(id))!.split(',')[1];
    assert.equal((y('a') - y('b')) * (y('d') - y('c')) > 0, true, 'a and d sit on the same side as b and c');
  });

  it('draws the same connectors for the same model every time', () => {
    const model = load('system s {\n  container a\n  container b\n  container c\n}\ns.a -> s.b "1"\ns.b -> s.c "2"\ns.a -> s.c "3"\n');
    const once = exportModel(model, 'svg').files, twice = exportModel(model, 'svg').files;
    assert.deepEqual(once, twice);
  });
});

describe('the data model view', () => {
  const source = 'schema Customer {\n  id: uuid required\n  name: string\n}\nschema Order {\n  id: uuid required\n  customer: Customer required\n  lines: Customer[]\n}\nsystem s {\n  container a\n}\nview v {\n  type landscape\n}\n';

  it('is drawn as boxes for schemas, joined where a field refers to another', () => {
    const data = dataModel(load(source))!;
    assert.deepEqual(data.nodes.map((n) => [n.label, n.technology, n.shape]), [['Customer', '2 fields', 'database'], ['Order', '3 fields', 'database']]);
    assert.deepEqual(data.edges.map((e) => e.label), ['customer', 'lines']);
    assert.equal(data.nodes[1].description, 'id: uuid, customer: Customer, lines: Customer[]');
  });

  it('says "1 field" for one field', () => {
    assert.equal(dataModel(load('schema One {\n  id: uuid\n}\n'))!.nodes[0].technology, '1 field');
  });

  it('has nothing to draw when there are no schemas', () => {
    assert.equal(dataModel(load('system s {\n  container a\n}\n')), undefined);
  });

  it('is in the web page, SVG, PNG and Notion export of a whole workspace, but not of one view', () => {
    const model = load(source);
    assert.match(exportModel(model, 'html').files['architecture.html'], /Data model/);
    assert.ok('data-model.svg' in exportModel(model, 'svg').files);
    assert.ok('data-model.png' in (exportModel(model, 'png').binary ?? {}));
    assert.match(exportModel(model, 'notion').files['notion.md'], /erDiagram/);
    assert.ok(!('data-model.svg' in exportModel(model, 'svg', { view: 'v' }).files));
  });
});

describe('boxes with no connectors', () => {
  it('are laid out as a grid when there are many, and in one column when there are few', () => {
    const some = (n: number) => `system s {\n${Array.from({ length: n }, (_, i) => `  container c${i}`).join('\n')}\n}\nview v "V" {\n  type container\n  scope s\n}\n`;
    const size = (n: number) => { const m = exportModel(load(some(n)), 'svg').files['v.svg']!.match(/<svg[^>]* width="(\d+)" height="(\d+)"/)!; return [+m[1]!, +m[2]!]; };
    const [fewW, fewH] = size(4), [manyW, manyH] = size(30);
    assert.ok(fewW < 300, 'four boxes stay in one column');
    assert.ok(manyW > 3 * fewW, 'thirty boxes spread over several columns');
    assert.ok(manyH < 30 * (fewH / 4), 'and are not one tall column');
  });
});
