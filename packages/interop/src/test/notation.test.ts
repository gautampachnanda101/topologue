import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NOTATION_SHAPES, loadSources } from '@topologue/core';
import { exportModel } from '../index.js';

const one = (shape: string) => loadSources({ '/w/workspace.topo': `workspace w "W" {\n}\nsystem s {\n  container c "Thing" {\n    shape ${shape}\n  }\n}` }, '/w/workspace.topo');
const plain = one('service');

describe('notation shapes in every output', () => {
  it('draws each one as its outline in SVG, with a transparent area to click, and no rectangle', () => {
    for (const shape of NOTATION_SHAPES) {
      const svg = exportModel(one(shape), 'svg').files['container-s.svg']!;
      const node = svg.match(/<g class="node"[\s\S]*?<\/g>/)![0];
      assert.match(node, /class="hit"/, shape);
      assert.match(node, /<polygon|<polyline/, shape);
      assert.doesNotMatch(node, /class="accent"/, shape);
      assert.match(node, />Thing</, shape);
    }
  });

  it('keeps the plain rectangle and its accent for any other shape', () => {
    const node = exportModel(plain, 'svg').files['container-s.svg']!.match(/<g class="node"[\s\S]*?<\/g>/)![0];
    assert.match(node, /class="accent"/);
    assert.doesNotMatch(node, /class="hit"/);
  });

  it('shows a diamond as a diamond, with only the name, and a class with its details', () => {
    const diamond = exportModel(one('flow-decision'), 'svg').files['container-s.svg']!;
    assert.doesNotMatch(diamond.match(/<g class="node"[\s\S]*?<\/g>/)![0], /class="detail"/);
    const klass = exportModel(one('uml-class'), 'svg').files['container-s.svg']!;
    assert.match(klass.match(/<g class="node"[\s\S]*?<\/g>/)![0], /class="detail"/);
  });

  it('colours the outline from the page when the picture sits in HTML', () => {
    const html = exportModel(one('uml-usecase'), 'html').files['architecture.html']!;
    assert.match(html, /polygon\.outline\{fill:var\(--box\)/);
    assert.match(html, /\.node\.selected>polygon\.outline/);
  });

  it('draws every one in PNG and PDF, different from the plain box', () => {
    const png = (m: ReturnType<typeof one>) => Buffer.from(exportModel(m, 'png').binary!['container-s.png']!);
    const pdf = (m: ReturnType<typeof one>) => Buffer.from(exportModel(m, 'pdf').binary!['architecture.pdf']!);
    for (const shape of NOTATION_SHAPES) {
      const m = one(shape);
      assert.notDeepEqual(png(m), png(plain), `${shape} in PNG`);
      assert.notDeepEqual(pdf(m), pdf(plain), `${shape} in PDF`);
    }
  });
});
