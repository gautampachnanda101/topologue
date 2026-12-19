import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { MAX_ICON_BYTES, iconKey, loadSources } from '../index.js';

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><circle cx="12" cy="12" r="6"/></svg>';
const WORKSPACE = 'workspace w "W" {\n  icons "./icons"\n}\nsystem s { container c { icon aws:step-functions } }\n';
const load = (files: Record<string, string>, source = WORKSPACE) => loadSources({ '/w/workspace.topo': source, ...files }, '/w/workspace.topo');
const warnings = (files: Record<string, string>) => load(files).diagnostics.filter((d) => d.code === 'icon-pack').map((d) => d.message);

describe("the author's own icon pack", () => {
  it('reads each good SVG as an image, found however the name is spelled', () => {
    const m = load({ '/w/icons/aws/step-functions.svg': SVG, '/w/icons/azure/Cosmos DB.SVG': SVG, '/w/icons/aws/notes.txt': 'not an icon' });
    assert.deepEqual(Object.keys(m.iconPack!), ['aws:stepfunctions', 'azure:cosmosdb']);
    assert.equal(m.iconPack!['aws:stepfunctions'], `data:image/svg+xml;base64,${Buffer.from(SVG).toString('base64')}`);
    assert.equal(iconKey('AWS:Step-Functions'), 'aws:stepfunctions');
    assert.deepEqual(m.diagnostics.filter((d) => d.code === 'icon-pack'), []);
  });

  it('has no pack when the workspace names no folder', () => {
    assert.equal(load({}, 'system s\n').iconPack, undefined);
  });

  it('warns when the folder is missing, and still loads', () => {
    const m = load({});
    assert.deepEqual(m.iconPack, {});
    assert.match(warnings({})[0]!, /does not exist/);
  });

  it('skips a file that is too big, not an SVG, or has a script, an event handler or a reference outside the file', () => {
    const files = {
      '/w/icons/aws/big.svg': SVG + ' '.repeat(MAX_ICON_BYTES),
      '/w/icons/aws/plain.svg': 'hello',
      '/w/icons/aws/script.svg': '<svg><script>alert(1)</script></svg>',
      '/w/icons/aws/handler.svg': '<svg onload="x()"></svg>',
      '/w/icons/aws/link.svg': '<svg><a href="javascript:x()"/></svg>',
      '/w/icons/aws/ok.svg': SVG,
      '/w/icons/loose.svg': SVG,
    };
    const m = load(files);
    assert.deepEqual(Object.keys(m.iconPack!), ['aws:ok']);
    const messages = warnings(files);
    assert.equal(messages.length, 5);
    assert.ok(messages.some((t) => /larger than 64 KB/.test(t)));
    assert.ok(messages.some((t) => /aws\/plain\.svg is not an SVG/.test(t)));
    assert.equal(messages.filter((t) => /script, an event handler/.test(t)).length, 3);
  });

  it('does not call the icons line a stray property', () => {
    assert.deepEqual(load({ '/w/icons/aws/x.svg': SVG }).diagnostics.filter((d) => /property/i.test(d.message)), []);
  });
});
