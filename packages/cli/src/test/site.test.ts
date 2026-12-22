/** Keeps the documentation site honest: every page in the menu exists, every picture is what Topologue draws now, and every example parses. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadWorkspace, parse } from '@topologue/core';
import { exportModel } from '@topologue/interop';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (file: string) => readFileSync(join(repo, file), 'utf8');
const pages = (dir: string): string[] => readdirSync(join(repo, dir), { withFileTypes: true }).flatMap((e) => {
  const path = `${dir}/${e.name}`;
  return e.isDirectory() ? pages(path) : e.name.endsWith('.md') ? [path] : [];
});
const site = pages('docs').filter((p) => p !== 'docs/README.md');

describe('documentation site', () => {
  it('every page in the menu exists, and every page is in the menu', () => {
    const listed = [...read('mkdocs.yml').matchAll(/:\s+([\w/.-]+\.md)\s*$/gm)].map((m) => `docs/${m[1]}`);
    assert.ok(listed.length >= 25);
    for (const page of listed) assert.ok(existsSync(join(repo, page)), `${page} is in mkdocs.yml but missing`);
    for (const page of site) assert.ok(listed.includes(page), `${page} is not in the menu`);
  });

  it('every page has one title and a description', () => {
    for (const page of site) {
      const text = read(page).replace(/```[\s\S]*?```/g, '');
      assert.equal([...text.matchAll(/^# \S/gm)].length, 1, `${page} needs exactly one title`);
      if (page !== 'docs/dsl.md' && page !== 'docs/user-guide.md') assert.match(text, /^description: \S/m, `${page} has no description`);
    }
  });

  it('every picture on the site exists, and is what Topologue draws today', () => {
    const pictures = JSON.parse(read('scripts/site-pictures.json')) as [string, string, string][];
    assert.ok(pictures.length >= 15);
    const drawn = new Map<string, Record<string, string>>();
    for (const [example, file, name] of pictures) {
      if (!drawn.has(example)) drawn.set(example, exportModel(loadWorkspace(join(repo, 'examples', example)), 'svg').files as Record<string, string>);
      assert.equal(read(`docs/assets/diagrams/${name}`), drawn.get(example)![file], `${name} is out of date: run make site-assets`);
    }
    const names = pictures.map((p) => p[2]);
    assert.deepEqual(readdirSync(join(repo, 'docs/assets/diagrams')).sort(), [...names].sort(), 'a picture is not in site-pictures.json');
    const used = site.flatMap((page) => [...read(page).matchAll(/src="(?:\.\.\/)*assets\/diagrams\/([\w-]+\.svg)"/g)].map((m) => m[1]!));
    assert.ok(used.length >= 15);
    for (const name of used) assert.ok(names.includes(name), `${name} is not a picture Topologue draws`);
  });

  it('every complete topo example on the site parses without errors', () => {
    let count = 0;
    for (const page of site) {
      for (const m of read(page).matchAll(/```topo\n([\s\S]*?)```/g)) {
        count++;
        const errors = parse(m[1]!, page).diagnostics.filter((d) => d.severity === 'error');
        assert.deepEqual(errors, [], page);
      }
    }
    assert.ok(count >= 10);
  });

  it('names a coding assistant only where it says where topo agent install writes for it', () => {
    // The pages that say where `topo agent install` writes for each assistant have to name them; no other page does.
    const names = ['docs/guides/ai-agents.md', 'docs/user-guide.md', 'docs/reference/cli.md'];
    for (const page of [...site, 'README.md', 'SPEC.md', 'CONTRIBUTING.md', 'QA.md']) if (!names.includes(page)) assert.doesNotMatch(read(page), /claude|anthropic|copilot|chatgpt|codex/i, page);
  });
});
