/** The text beside each picture: what every box is, who owns it, and how the boxes connect. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadSources } from '@topologue/core';
import { exportModel } from '../index.js';

const source = [
  'workspace w "W" {}',
  'team core "Core team"',
  'system shop "Shop" "Sells things." {',
  '  owner core',
  '  container api "Shop API" "Takes the orders" {',
  '    technology "Node.js"',
  '  }',
  '  container web "Web *site*"',
  '}',
  'external pay "Payments" "Takes cards"',
  'shop.web -> shop.api "calls"',
  'shop.api -> pay "charges"',
  '',
].join('\n');
const model = () => loadSources({ '/w/workspace.topo': source }, '/w/workspace.topo');

describe('the words beside each picture', () => {
  it('lists every box with its kind, technology, description and owner, then how they connect', () => {
    const text = exportModel(model(), 'markdown').files['architecture.md']!;
    assert.match(text, /\*\*In this view\*\*/);
    assert.match(text, /- \*\*Shop API\*\* \(container, Node\.js\): Takes the orders\./, 'a description gets a full stop');
    assert.match(text, /- \*\*Shop\*\* \(system\): Sells things\. Owner: Core team\./, 'a description with a full stop does not get another');
    assert.match(text, /- \*\*Payments\*\* \(external\): Takes cards\.\n/, 'an unowned box names no owner');
    assert.match(text, /- \*\*Web \\\*site\\\*\*\* \(container\)\. Owner: Core team\./, 'a box with no description ends after its kind, and its name is escaped');
    assert.match(text, /\*\*How they connect\*\*\n\n- Web \\\*site\\\* to Shop API: calls/);
    assert.doesNotMatch(text, /Owner: Unowned/i);
  });

  it('says the same in Notion and Confluence', () => {
    const notion = exportModel(model(), 'notion').files['notion.md']!;
    assert.match(notion, /- \*\*Shop API\*\* \(container, Node\.js\): Takes the orders\./);
    assert.match(notion, /\*\*How they connect\*\*/);
    const page = exportModel(model(), 'confluence').files['page.xhtml']!;
    assert.match(page, /<p><strong>In this view<\/strong><\/p>/);
    assert.match(page, /<li><strong>Shop API<\/strong> \(container, Node\.js\): Takes the orders\. Owner: Core team\.<\/li>/);
    assert.match(page, /<li><strong>Web \*site\*<\/strong> \(container\)\. Owner: Core team\.<\/li>/, 'Confluence text is not Markdown, so nothing is escaped with a backslash');
    assert.match(page, /<p><strong>How they connect<\/strong><\/p>/);
  });

  it('lists the boxes of a view that has no connectors, and leaves out the connection list', () => {
    const lone = loadSources({ '/w/workspace.topo': 'workspace w "W" {}\nsystem alone "Alone" "Nothing calls it"\n' }, '/w/workspace.topo');
    const text = exportModel(lone, 'markdown').files['architecture.md']!;
    assert.match(text, /- \*\*Alone\*\* \(system\): Nothing calls it\./);
    assert.doesNotMatch(text, /How they connect/);
    assert.doesNotMatch(exportModel(lone, 'confluence').files['page.xhtml']!, /How they connect/);
  });

  it('names no owner for a data type, which has none', () => {
    const data = loadSources({ '/w/workspace.topo': 'workspace w "W" {}\nschema Money "An amount of money" {\n  amount: decimal required\n}\n' }, '/w/workspace.topo');
    const text = exportModel(data, 'markdown').files['architecture.md']!;
    assert.match(text, /\*\*Money\*\*/);
    assert.doesNotMatch(text, /Owner:/);
  });
});
