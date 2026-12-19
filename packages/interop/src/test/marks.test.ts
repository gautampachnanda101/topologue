import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadSources } from '@topologue/core';
import { exportModel } from '../index.js';

const model = loadSources({
  '/w/workspace.topo': [
    'workspace w "W" {\n}',
    'system s {',
    '  container fn { icon aws:lambda }',
    '  container eye { icon aws:rekognition }',
    '  container same { shape function }',
    '}',
    'deployment prod "Prod" {',
    '  region r "Region" {',
    '    cluster c "Cluster" {',
    '      icon aws:eks',
    '      run s.fn',
    '      run s.eye',
    '    }',
    '  }',
    '}',
  ].join('\n'),
}, '/w/workspace.topo');

/** The lines drawn in the icon tile after the named text. */
const icons = (svg: string) => [...svg.matchAll(/<g class="icon"[^>]*>(.*?)<\/g>/g)].map((m) => (m[1]!.match(/<polyline/g) ?? []).length);

describe('a cloud service icon in every output', () => {
  it('draws the service mark and provider badge in SVG, on boxes and on boundaries', () => {
    const svg = exportModel(model, 'svg').files['container-s.svg']!;
    const [fn, eye, same] = icons(svg);
    assert.ok(fn! > same!, 'a service has more lines than its bare shape');
    assert.notEqual(fn, eye, 'two services of different jobs are not drawn alike');
    const deployed = icons(exportModel(model, 'svg').files['prod.svg']!);
    assert.ok(deployed.length >= 3);
    assert.ok(deployed[1]! > deployed[0]!, 'the cluster boundary carries its own mark, the plain region does not');
  });

  it('draws them in PNG and PDF too, so they differ from the plain shape', () => {
    const plain = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n}\nsystem s {\n  container fn { shape function }\n}' }, '/w/workspace.topo');
    const marked = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n}\nsystem s {\n  container fn { icon aws:lambda }\n}' }, '/w/workspace.topo');
    for (const format of ['png', 'pdf'] as const) {
      const a = exportModel(plain, format).binary ?? {};
      const b = exportModel(marked, format).binary ?? {};
      const name = format === 'png' ? 'container-s.png' : 'architecture.pdf';
      assert.ok(a[name] && b[name], name);
      assert.notDeepEqual(Buffer.from(a[name]), Buffer.from(b[name]), format);
    }
  });
});
