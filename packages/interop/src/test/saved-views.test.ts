import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadSources } from '@topologue/core';
import { exportModel } from '../index.js';

const source = `workspace w "W" {}
system shop "Shop" {
  container web "Web"
  container api "API"
}
shop.web -> shop.api "calls"
flow buy "Buying" {
  shop.web -> shop.api "buys"
}
deployment prod "Production" {
  node box "Box" {
    run shop.web
  }
}
view only "Only the landscape" {
  type landscape
}
`;
const model = () => loadSources({ '/w/workspace.topo': source }, '/w/workspace.topo');

describe('a workspace with its own views', () => {
  it('still exports its flows and deployments to Mermaid', () => {
    const { files } = exportModel(model(), 'mermaid');
    assert.match(Object.values(files).join('\n'), /^sequenceDiagram/m);
    assert.match(Object.values(files).join('\n'), /^C4Deployment/m);
  });

  it('still exports its flows and deployments to Structurizr', () => {
    const dsl = exportModel(model(), 'structurizr').files['workspace.dsl']!;
    assert.match(dsl, /^ {4}dynamic shop buy /m);
    assert.match(dsl, /^ {4}deployment \* /m);
  });
});
