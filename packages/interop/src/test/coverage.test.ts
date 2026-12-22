import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { allViews, computeView, type ComputedView } from '@topologue/core';
import { asciiArt } from '../ascii.js';
import { graphOf, type Graph } from '../graph.js';
import { aroundDrawing, exportModel, EXPORT_FORMATS, mermaidExtras, mermaidForView, toDiagram, toMermaid } from '../index.js';
import { pdf } from '../pdf.js';
import { png } from '../png.js';
import { scene } from '../scene.js';
import { all, load } from './fixture.js';

const text = (files: Record<string, string>) => Object.values(files).join('\n');
const node = (id: string, label: string, extra: Partial<Graph['nodes'][number]> = {}) =>
  ({ id, path: id, label, kind: 'container', technology: '', description: '', external: false, lane: 'Unowned', ...extra });
const graph = (nodes: Graph['nodes'], edges: Graph['edges']): Graph =>
  ({ name: 'g', title: 'G', view: { id: 'g', title: 'G', type: 'container', elements: [], edges: [] }, nodes, edges });

describe('every format on a workspace that uses everything', () => {
  it('loads without errors', () => {
    assert.deepEqual(all().diagnostics.filter((d) => d.severity === 'error'), []);
  });

  it('exports, for the whole workspace and for each view', () => {
    const model = all();
    for (const format of EXPORT_FORMATS) {
      const result = exportModel(model, format);
      assert.ok(Object.keys({ ...result.files, ...result.binary }).length, format);
      for (const view of allViews(model)) exportModel(model, format, { view: view.id });
    }
  });

  it('keeps schema detail in the data formats', () => {
    const model = all();
    const dbml = text(exportModel(model, 'dbml').files);
    assert.match(dbml, /Ref: Order\.lines_id <> Line\.id/);
    assert.match(dbml, /Ref: Order\.customer_id > Customer\.id/);
    assert.match(dbml, /Table Customer \{\n  id uuid \[pk\]/);
    assert.match(text(exportModel(model, 'erd').files), /Order \*--\? Customer\n/);
    assert.match(text(exportModel(model, 'umlet').files), /<id>Relation<\/id>/);
    const schemas = JSON.parse(exportModel(model, 'jsonschema').files['schemas.json']!) as { $defs: Record<string, { properties: Record<string, unknown> }> };
    assert.deepEqual(schemas.$defs.Order!.properties.mystery, { type: 'string', 'x-topo-unknown-type': 'Blob' });
  });

  it('says what it could not keep', () => {
    const notes = (format: 'pdf' | 'png') => exportModel(all(), format).notes.map((n) => n.item);
    assert.ok(notes('pdf').includes('pdf'));
    assert.ok(notes('png').includes('png'));
  });

  it('draws one Mermaid system by name, and reports an unknown one', () => {
    assert.match(text(toMermaid(all(), 'shop').files), /^C4Container/);
    assert.equal(toMermaid(all(), 'nope').notes[0]?.level, 'info');
    assert.deepEqual(mermaidExtras(all(), 'land').files['classes.mmd'], undefined);
    assert.equal(toDiagram(all(), 'svg', 'nope').notes[0]?.message, 'no such view');
  });

  it('falls back to system views when none was saved for a format that needs one', () => {
    const model = load('system s {\n  container a\n}\nview land {\n  type landscape\n}\n');
    assert.ok(Object.keys(exportModel(model, 'blockdiag').files).length);
  });
});

describe('an empty workspace', () => {
  it('has nothing to draw, and says so without failing', () => {
    for (const source of ['', 'workspace w {}\n', 'workspace {}\n']) {
      for (const format of EXPORT_FORMATS) assert.doesNotThrow(() => exportModel(load(source), format), format);
    }
  });

  it('titles documents even without a workspace statement', () => {
    const model = load('system s\n');
    assert.match(exportModel(model, 'markdown').files['architecture.md']!, /^# Architecture/);
    assert.match(exportModel(model, 'structurizr').files['workspace.dsl']!, /^workspace "Workspace"/);
    assert.match(exportModel(load('workspace w {}\nsystem s\n'), 'markdown').files['architecture.md']!, /^# w/);
  });
});

describe('the steps of a sequence in Markdown', () => {
  it('are a numbered list, not a bullet that holds a number', () => {
    const model = load('workspace w {}\nperson a "A"\nsystem b "B"\nflow f "F" {\n  a -> b "asks"\n  b -> a "answers"\n}\nview s "S" {\n  type dynamic\n  scope f\n}\n');
    for (const [format, file] of [['markdown', 'architecture.md'], ['notion', 'notion.md']] as const) {
      const out = exportModel(model, format).files[file]!;
      assert.match(out, /^1\. A to B: asks$/m, format);
      assert.match(out, /^2\. B to A: answers$/m, format);
      assert.doesNotMatch(out, /^- \d+\. /m, format);
    }
  });
});

describe('drawing edge cases', () => {
  it('names elements a view mentions but the model lacks', () => {
    const view: ComputedView = { id: '!', title: '', type: 'dynamic', elements: [], edges: [{ source: 'ghost', target: 'ghost', async: true, relationships: [] }] };
    const g = graphOf(load(''), view);
    assert.equal(g.name, '_');
    assert.deepEqual([g.nodes[0]!.label, g.nodes[0]!.kind, g.edges[0]!.label], ['ghost', 'element', 'publishes/subscribes']);
  });

  it('labels boxes whose titles have no drawable characters, and crosses connectors cleanly', () => {
    const art = asciiArt(graph(
      [node('n0', '|'), node('n1', 'b'), node('n2', 'c')],
      [{ from: 'n0', to: 'n2', label: 'x', async: false }, { from: 'n1', to: 'n2', label: 'y', async: true }, { from: 'n2', to: 'n0', label: 'z', async: false }],
    ));
    assert.match(art, /\| n0 /);
    assert.match(asciiArt(graph([node('n0', 'a')], [])), /^\+-+\+\n\| a/);
  });

  it('routes connectors forwards, backwards and within a column', () => {
    const at = new Map([['n0', { x: 0, y: 0 }], ['n1', { x: 0, y: 200 }], ['n2', { x: 400, y: 0 }]]);
    const s = scene(graph(
      [node('n0', 'a'), node('n1', 'b'), node('n2', 'c')],
      [{ from: 'n0', to: 'n1', label: 'down', async: false }, { from: 'n2', to: 'n0', label: 'back', async: false }, { from: 'n0', to: 'n2', label: 'on', async: false }],
    ), at);
    assert.deepEqual(s.edges.map((e) => e.direction), [-1, -1, 1]);
  });

  it('names a connection by its kind when it has no label of its own', () => {
    const model = load('workspace w "W" {\n}\nsystem a "A" {\n  container c "C"\n  container d "D"\n}\nsystem b "B"\na -> b\na -> b "pays" type=depends-on\na.c -> a.d type=depends-on\n');
    const labels = (scope: string, follow: string[]) => graphOf(model, computeView(model, { type: 'neighbourhood', scope, hops: 1, follow })).edges.map((e) => e.label).sort();
    assert.deepEqual(labels('a.c', ['part-of', 'depends-on']), ['depends on', 'part of', 'part of']);
    assert.deepEqual(labels('a', ['uses', 'depends-on']), ['pays', 'uses']);
  });

  it('draws what is around one element as the markup of a view, and not at all for an unknown element', () => {
    const model = load('workspace w "W" {\n}\nsystem a "A"\nsystem b "B"\nsystem c "C"\na -> b "calls"\nb -> c\n');
    const near = aroundDrawing(model, 'a', { hops: 1, follow: ['uses'] })!;
    assert.deepEqual([near.title, near.count], ['Around A', 2]);
    assert.match(near.markup, /^<svg [^>]*data-view/);
    assert.match(near.markup, /data-path="a"/);
    assert.doesNotMatch(near.markup, /data-path="c"/);
    const far = aroundDrawing(model, 'a', { hops: Infinity, direction: 'uses' })!;
    assert.equal(far.count, 3);
    assert.match(far.markup, /id="around-t"/, 'its ids cannot clash with the diagrams in the page');
    assert.equal(aroundDrawing(model, 'nowhere', {}), undefined);
  });

  it('draws a box at the width and height it was given, and the usual size where none was', () => {
    const at = new Map([['n0', { x: 0, y: 0 }], ['n1', { x: 400, y: 0 }], ['n2', { x: 800, y: 0 }]]);
    const g = graph([node('n0', 'a'), node('n1', 'b'), node('n2', 'c')], []);
    const sizes = new Map([['n0', { w: 320, h: 120 }], ['n1', { w: 260 }], ['n2', { h: 90 }]]);
    const box = (s: ReturnType<typeof scene>, id: string) => s.nodes.find((n) => n.node.id === id)!;
    const plain = scene(g, at), sized = scene(g, at, new Map(), { sizes });
    assert.deepEqual([box(sized, 'n0').w, box(sized, 'n0').h], [320, 120]);
    assert.equal(box(sized, 'n1').w, 260);
    assert.equal(box(sized, 'n1').h, box(plain, 'n1').h);
    assert.equal(box(sized, 'n2').w, box(plain, 'n2').w);
    assert.equal(box(sized, 'n2').h, 90);
  });

  it('refuses a PNG that would be too large, and draws a zero-length line', () => {
    const at = (x: number) => new Map([['n0', { x: 0, y: 0 }], ['n1', { x, y: x }]]);
    const g = graph([node('n0', 'é'), node('n1', '☃')], []);
    assert.throws(() => png(scene(g, at(10_000))), /too large for PNG \(\d+×\d+ pixels, the limit is 40,000,000\)\. Export it as SVG or PDF instead \(add --format svg\), or split it into smaller views\./);
    const s = scene(g, at(0));
    s.edges.push({ from: 'n0', to: 'n0', points: [[5, 5], [5, 5]], direction: 1, async: false, label: '☃\u0001', x: 9, y: 9, description: '', key: 'a->a' });
    assert.ok(png(s).data.length);
    assert.match(pdf([s]).toString('latin1'), /\(\?/);
  });
});

describe('models with mistakes in them', () => {
  it('still export what resolves', () => {
    const model = load('system s {\n  owner nobody.here\n  container a\n}\ns.a -> ghost "calls"\nflow f {\n  ghost -> s.a "x"\n}\ndeployment {\n  node n {\n    run missing\n    run s.a\n  }\n}\n');
    for (const format of EXPORT_FORMATS) assert.doesNotThrow(() => exportModel(model, format), format);
  });

  it('lets an asynchronous connector cross a later one', () => {
    const art = asciiArt(graph(
      [node('n0', 'a'), node('n1', 'b'), node('n2', 'c'), node('n3', 'd')],
      [{ from: 'n0', to: 'n3', label: 'long', async: true }, { from: 'n1', to: 'n2', label: 'short', async: false }],
    ));
    assert.match(art, /:/);
  });
});

describe('names and owners', () => {
  it('labels imported containers and untitled participants', () => {
    const model = load('import pay from "../pay"\nsystem s {\n  container a\n}\ns.a -> pay.ledger.core\nflow f {\n  ghost -> s.a "x"\n}\n', { '/pay/workspace.topo': 'system ledger {\n  visibility public\n  container core {\n    visibility public\n  }\n}\n' });
    for (const format of ['mermaid', 'actdiag', 'structurizr'] as const) assert.doesNotThrow(() => exportModel(model, format));
    const view = allViews(model).find((v) => v.type === 'container')!;
    view.elements.push(model.elements.get('pay.ledger.core')!);
    assert.match(mermaidForView(model, view), /Container_Ext\(pay__ledger__core/);
  });
});
