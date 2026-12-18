import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel } from '../index.js';
import { pdf } from '../pdf.js';
import { png } from '../png.js';
import { scene } from '../scene.js';
import type { Drawable } from '../graph.js';
import { load } from './fixture.js';

const source = 'system s {\n  container web {\n    shape browser\n  }\n  datastore db\n  container plain\n  container odd {\n    shape no-such-shape\n  }\n}\nperson who\ns.web -> s.db "reads"\nview v {\n  type container\n  scope s\n}\ndeployment {\n  node region eu {\n    shape region\n    node box {\n      run s.web\n    }\n  }\n}\n';
const icons = (svg: string) => (svg.match(/<g class="icon"/g) ?? []).length;

describe('icons on the drawing', () => {
  it('draws an icon on a box from its shape, and none for a quiet shape', () => {
    const svg = exportModel(load(source), 'svg').files['v.svg'];
    assert.equal(icons(svg), 2, 'the browser and the database, not the plain container or the unknown shape');
    assert.match(svg, /<g class="icon" aria-hidden="true"><rect class="tile"[^>]*style="fill:#[0-9a-f]{6};stroke:none"\/><polyline style="stroke:#fff;stroke-width:1.6" points=/);
    assert.match(svg, /polyline\{fill:none;stroke:/);
  });

  it('draws the icon of a deployment node on its boundary', () => {
    const files = exportModel(load(source), 'svg').files;
    const deployed = Object.entries(files).find(([name]) => /deploy|production|eu/i.test(name) || files[name].includes('class="boundary"') && files[name].includes('eu'));
    assert.ok(deployed, 'a deployment drawing exists');
    assert.match(deployed[1], /<g class="boundary"[^>]*>.*<g class="icon"/);
  });

  it('draws the same shapes in PNG and PDF, and nothing extra without a shape', () => {
    const base: Drawable = {
      name: 'g', title: 'G', edges: [],
      nodes: [{ id: 'n0', path: 'n0', label: 'a', kind: 'container', technology: '', description: '', external: false, lane: '' }],
    };
    const at = new Map([['n0', { x: 0, y: 0 }]]);
    const plain = scene(base, at), iconic = scene({ ...base, nodes: [{ ...base.nodes[0], shape: 'database' }] }, at), quiet = scene({ ...base, nodes: [{ ...base.nodes[0], shape: 'person' }] }, at);
    assert.notDeepEqual(png(iconic).data, png(plain).data);
    assert.deepEqual(png(quiet).data, png(plain).data);
    assert.notEqual(pdf([iconic]).toString('latin1'), pdf([plain]).toString('latin1'));
    assert.equal(pdf([quiet]).toString('latin1'), pdf([plain]).toString('latin1'));
  });

  it('is the same every time', () => {
    const model = load(source);
    assert.deepEqual(exportModel(model, 'svg').files, exportModel(model, 'svg').files);
  });
});
