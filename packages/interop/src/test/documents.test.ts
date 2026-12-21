/** The text beside each picture: what every box is, who owns it, and how the boxes connect. */
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources, loadWorkspace } from '@topologue/core';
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
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const retailModel = () => loadWorkspace(join(repo, 'examples/acme-retail'));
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

  it('writes Confluence pages that are well formed XML whatever the text holds', () => {
    const rude = 'A&B <b>x</b> \'q\' ]]> -- \u0001\u000b\u001f\ufffe\ud83d\ude00 \u00e9';
    const text = (v: string) => `"${v}"`;
    const source = `workspace w "W" {}\nsystem s ${text(rude)} ${text(rude)}\nperson p ${text(rude)}\np -> s ${text(rude)}\n`;
    const page = exportModel(loadSources({ '/w/workspace.topo': source }, '/w/workspace.topo'), 'confluence').files['page.xhtml']!;
    assert.doesNotMatch(page, /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/, 'a character XML does not allow');
    assert.doesNotMatch(page, /&(?!(amp|lt|gt|quot|apos);)/, 'only the five XML entities');
    assert.doesNotMatch(page, /<b>|<script/, 'text is escaped, never markup');
    assert.match(page, /<strong>A&amp;B &lt;b&gt;x&lt;\/b&gt; 'q' \]\]&gt; -- +\u{1F600} \u00e9<\/strong> \(system\): A&amp;B &lt;b&gt;x&lt;\/b&gt; 'q' \]\]&gt; -- +\u{1F600} \u00e9\.<\/li>/u, 'each piece of text is escaped once');
  });

  it('only uses the elements Confluence storage format takes, and every picture it names is attached', () => {
    const result = exportModel(retailModel(), 'confluence');
    const page = result.files['page.xhtml']!;
    const allowed = new Set(['h2', 'p', 'strong', 'ul', 'li', 'ac:image', 'ri:attachment']);
    for (const tag of new Set([...page.matchAll(/<\/?([A-Za-z][\w:-]*)/g)].map((m) => m[1]!))) assert.ok(allowed.has(tag), `<${tag}> is not one Topologue writes for Confluence`);
    const named = [...page.matchAll(/ri:filename="([^"]+)"/g)].map((m) => m[1]!);
    assert.ok(named.length > 3);
    for (const file of named) assert.ok(`attachments/${file}` in (result.binary ?? {}), `${file} is named but not attached`);
    assert.equal(new Set(named).size, named.length, 'each picture is named once');
  });
});
