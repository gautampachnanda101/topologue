import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { layerNames, layerOf, layerOwner, layerTitle, loadSources } from '../index.js';

const model = loadSources({
  '/w/workspace.topo': `workspace w "W" {
}
system shop {
  layer experience
  container web "Web"
  container api "Api" {
    layer "Public API"
  }
}
system core {
  layer data-access
  container db
}
system loose
`,
}, '/w/workspace.topo');

describe('architecture layers', () => {
  it('are listed top to bottom in the order the files first name them', () => {
    assert.deepEqual(layerNames(model), ['experience', 'Public API', 'data-access']);
  });

  it('put an element, and what is inside it, in a layer, unless something nearer says otherwise', () => {
    assert.equal(layerOf(model, 'shop'), 'experience');
    assert.equal(layerOf(model, 'shop.web'), 'experience');
    assert.equal(layerOf(model, 'shop.api'), 'Public API');
    assert.equal(layerOf(model, 'core.db'), 'data-access');
    assert.equal(layerOf(model, 'loose'), undefined);
    assert.equal(layerOf(model, 'nowhere'), undefined);
  });

  it('say which element puts a thing in its layer', () => {
    assert.equal(layerOwner(model, 'shop.web'), 'shop');
    assert.equal(layerOwner(model, 'shop.api'), 'shop.api');
    assert.equal(layerOwner(model, 'loose'), undefined);
  });

  it('are titled for people', () => {
    assert.equal(layerTitle('data-access'), 'Data access');
    assert.equal(layerTitle('Public API'), 'Public API');
    assert.equal(layerTitle('platform_services'), 'Platform services');
  });

  it('ignore an empty layer', () => {
    const empty = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n}\nsystem s {\n  layer ""\n}\n' }, '/w/workspace.topo');
    assert.deepEqual(layerNames(empty), []);
  });
});
