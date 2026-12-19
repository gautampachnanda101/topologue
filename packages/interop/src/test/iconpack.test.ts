import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel } from '../index.js';
import { loadSources } from '@topologue/core';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg>';
const model = loadSources({
  '/w/workspace.topo': 'workspace w "W" {\n  icons "./icons"\n}\nsystem s {\n  container flow { icon aws:step-functions }\n  container plain { icon aws:lambda }\n}\nview v "V" {\n  type container\n  scope s\n}\n',
  '/w/icons/aws/step-functions.svg': SVG,
}, '/w/workspace.topo');

describe("drawing the author's own icons", () => {
  const svg = exportModel(model, 'svg').files['v.svg']!;

  it('draws the file where the icon name matches, and Topologue\'s shape where it does not', () => {
    const images = [...svg.matchAll(/<image href="(data:image\/svg\+xml;base64,[A-Za-z0-9+/=]+)" x="\d+" y="\d+" width="32" height="32"\/>/g)];
    assert.equal(images.length, 1);
    assert.equal(Buffer.from(images[0]![1]!.split(',')[1]!, 'base64').toString(), SVG);
    assert.match(svg, /<g class="node"[^>]*><title>plain\./, 'the other box is still drawn');
    assert.equal([...svg.matchAll(/<image /g)].length, 1, 'only the box with a matching file has an image');
  });

  it('lets the page show those images and nothing else from outside', () => {
    const page = exportModel(model, 'html').files['architecture.html']!;
    assert.match(page, /content="default-src 'none'; img-src data:;/);
    assert.match(page, /<image href="data:image\/svg\+xml;base64,/);
  });

  it('still writes PNG and PDF, which draw Topologue\'s own shape', () => {
    for (const format of ['png', 'pdf'] as const) assert.ok(Object.keys(exportModel(model, format).binary ?? {}).length > 0, format);
  });

  it('is the same bytes every time', () => {
    assert.equal(exportModel(model, 'svg').files['v.svg'], svg);
  });
});
