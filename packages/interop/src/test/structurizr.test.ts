/** Structurizr takes a dynamic view only in the shapes its language allows. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadSources } from '@topologue/core';
import { exportModel } from '../index.js';

const load = (source: string) => loadSources({ '/w/workspace.topo': source }, '/w/workspace.topo');
const dsl = (source: string) => exportModel(load(source), 'structurizr').files['workspace.dsl']!;

describe('Structurizr dynamic views', () => {
  it('is scoped to the system whose containers the steps use, because a view for everything allows only people and systems', () => {
    const text = dsl([
      'workspace w "W" {}', 'person u "User"',
      'system shop "Shop" {', '  container web "Web"', '  container api "API"', '}',
      'external pay "Payments"',
      'flow buy "Buy" {', '  u -> shop.web "pays"', '  shop.web -> shop.api "sends"', '  shop.api -> pay "charges"', '}', '',
    ].join('\n'));
    assert.match(text, /\n {4}dynamic shop buy "Buy" \{/);
    assert.doesNotMatch(text, /dynamic \* /);
    assert.match(text, /u -> shop\.web "pays"/);
  });

  it('stays workspace-wide when every step is between people and systems', () => {
    const text = dsl(['workspace w "W" {}', 'person u "User"', 'system a "A"', 'system b "B"', 'flow go "Go" {', '  u -> a "asks"', '  a -> b "calls"', '}', ''].join('\n'));
    assert.match(text, /\n {4}dynamic \* go "Go" \{/);
  });

  it('shows another system by itself when a step reaches into its containers, and drops a step that would then point at itself', () => {
    const text = dsl([
      'workspace w "W" {}', 'person u "User"',
      'system shop "Shop" {', '  container web "Web"', '  container api "API"', '}',
      'system bank "Bank" {', '  container ledger "Ledger"', '  container audit "Audit"', '}',
      'flow pay "Pay" {', '  u -> shop.web "pays"', '  shop.web -> shop.api "sends"', '  shop.api -> bank.ledger "books"', '  bank.ledger -> bank.audit "records"', '}', '',
    ].join('\n'));
    assert.match(text, /dynamic shop pay "Pay" \{/);
    assert.match(text, /shop\.api -> bank "books"/);
    assert.doesNotMatch(text, /bank\.ledger|bank\.audit/, 'a container of another system cannot be in this view');
    assert.equal((text.match(/bank "records"/g) ?? []).length, 0, 'a step from the system to itself is left out');
  });
});

describe('Structurizr relationships and names', () => {
  it('has a relationship in the model for every step of a dynamic view, because a step must follow one', () => {
    const text = dsl([
      'workspace w "W" {}', 'person u "User"',
      'system shop "Shop" {', '  container web "Web"', '  container api "API"', '}',
      'flow buy "Buy" {', '  u -> shop.web "pays"', '  shop.web -> shop.api "sends"', '}', '',
    ].join('\n'));
    const model = text.slice(0, text.indexOf('  views {'));
    assert.match(model, /\n {4}u -> shop\.web "pays"/);
    assert.match(model, /\n {4}shop\.web -> shop\.api "sends"/);
    assert.equal((model.match(/shop\.web -> shop\.api/g) ?? []).length, 1);
  });

  it('does not repeat a relationship the model already has', () => {
    const text = dsl([
      'workspace w "W" {}', 'system shop "Shop" {', '  container web "Web"', '  container api "API"', '}',
      'shop.web -> shop.api "sends"',
      'flow buy "Buy" {', '  shop.web -> shop.api "sends"', '}', '',
    ].join('\n'));
    assert.equal((text.match(/shop\.web -> shop\.api "sends"/g) ?? []).length, 2, 'once in the model, once in the view');
  });

  it('gives containers and components of one parent different names, because Structurizr refuses two with the same name', () => {
    const text = dsl([
      'workspace w "W" {}', 'system s "S" {', '  container a "Decision"', '  container b "Decision"', '  container c "Other"', '}', '',
    ].join('\n'));
    assert.match(text, /a = container "Decision"/);
    assert.match(text, /b = container "Decision \(b\)"/);
    assert.match(text, /c = container "Other"/);
  });

  it('does not add a relationship that one between the same elements, or their insides, already implies', () => {
    const text = dsl([
      'workspace w "W" {}', 'system shop "Shop" {', '  container web "Web"', '}', 'system bank "Bank" {', '  container ledger "Ledger"', '}',
      'shop.web -> bank.ledger "books"',
      'flow pay "Pay" {', '  shop.web -> bank.ledger "books"', '}', '',
    ].join('\n'));
    const model = text.slice(0, text.indexOf('  views {'));
    assert.equal((model.match(/"books"/g) ?? []).length, 1, 'the model keeps its own relationship and adds none');
    assert.match(text.slice(text.indexOf('  views {')), /\n {6}shop(\.web)? -> bank(\.ledger)? "books"/);
  });
});
