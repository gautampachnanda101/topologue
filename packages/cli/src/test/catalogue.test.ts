/** The icon catalogue example must show every different icon, and nothing that is not an icon. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { SERVICE_MARKS, SERVICE_SHAPES, loadWorkspace } from '@topologue/core';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const text = readFileSync(join(repo, 'examples/icon-catalogue/workspace.topo'), 'utf8');
const listed = new Set([...text.matchAll(/^ {4}icon (\S+)$/gm)].map((m) => m[1]!));

describe('the icon catalogue example', () => {
  it('draws every different cloud and platform icon, so none can be added without being seen', () => {
    const drawings = new Set(Object.keys(SERVICE_SHAPES).map((k) => `${k.split(':')[0]}|${SERVICE_SHAPES[k]}|${SERVICE_MARKS[k]}`));
    const shown = new Set([...listed].map((k) => `${k.split(':')[0]}|${SERVICE_SHAPES[k]}|${SERVICE_MARKS[k]}`));
    assert.deepEqual([...drawings].filter((d) => !shown.has(d)), [], 'run make icon-catalogue');
    assert.ok(shown.size >= 1600);
  });

  it('names only services that exist, once each, from every provider', () => {
    for (const key of listed) assert.ok(SERVICE_SHAPES[key], `${key} is not a known service`);
    assert.equal(listed.size, [...text.matchAll(/^ {4}icon /gm)].length, 'an icon is listed twice');
    const providers = new Set([...listed].map((k) => k.split(':')[0]));
    assert.equal(providers.size, 21);
  });

  it('is loaded with every icon on a box', () => {
    const model = loadWorkspace(join(repo, 'examples/icon-catalogue'));
    const boxes = [...model.elements.values()].filter((e) => e.kind === 'container');
    assert.equal(boxes.length, listed.size);
    assert.ok(boxes.every((e) => e.icon !== undefined && e.shape !== undefined));
  });
});
