import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel } from '../index.js';
import { load } from './fixture.js';

const nested = 'org acme "Acme" {\n  system shop "Shop" {\n    container web "Web"\n  }\n}\nperson p "P"\np -> acme.shop.web "uses"\n';
const loose = 'system shop "Shop"\ndatastore db "Loose store"\nshop -> db "writes"\n';

describe('elements declared in unusual places', () => {
  it('keeps a system declared inside an organisation block', () => {
    assert.match(exportModel(load(nested), 'structurizr').files['workspace.dsl']!, /softwareSystem "Shop"[\s\S]*p -> shop\.web "uses"/);
    assert.match(exportModel(load(nested), 'likec4').files['model.c4']!, /shop = system "Shop"[\s\S]*p -> shop\.web "uses"/);
  });

  it('says so when Structurizr cannot hold an element, and writes no dangling arrow', () => {
    const result = exportModel(load(loose), 'structurizr');
    assert.ok(result.notes.some((n) => n.level === 'dropped' && n.item === 'db'));
    assert.doesNotMatch(result.files['workspace.dsl']!, /-> db\b/);
  });
});
