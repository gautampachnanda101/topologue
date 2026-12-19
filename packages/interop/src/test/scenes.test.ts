/** The pictures of a model are laid out once and shared by every format that draws them, and sharing changes no output. */
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadWorkspace } from '@topologue/core';
import { EXPORT_FORMATS, exportModel } from '../index.js';
import { scenes } from '../diagrams.js';
import type { MappingNote } from '../types.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const retail = () => loadWorkspace(join(repo, 'examples/acme-retail'));
const bytes = (r: ReturnType<typeof exportModel>) => JSON.stringify([r.files, Object.fromEntries(Object.entries(r.binary ?? {}).map(([k, v]) => [k, Buffer.from(v).toString('base64')])), r.notes]);

describe('the scenes of a model', () => {
  it('are laid out once for each model and each view, and not again', () => {
    const model = retail();
    const first = scenes(model, undefined, []);
    assert.ok(first.length > 3);
    assert.equal(scenes(model, undefined, []), first, 'the same model asked twice gives the same scenes');
    const one = scenes(model, first[0]!.name, []);
    assert.notEqual(one, first, 'one view is a different set of scenes');
    assert.equal(scenes(model, first[0]!.name, []), one);
    assert.notEqual(scenes(retail(), undefined, []), first, 'a model loaded again is laid out again, so an edit is never shown stale');
  });

  it('still report what could not be mapped, every time they are asked for', () => {
    const model = loadWorkspace(join(repo, 'examples/views-gallery'));
    const a: MappingNote[] = [], b: MappingNote[] = [];
    scenes(model, undefined, a);
    scenes(model, undefined, b);
    assert.deepEqual(b, a, 'the notes of the first call are replayed on the second');
  });

  it('give every format the same output whichever order the formats run in, and on a repeat', () => {
    const forward = retail(), backward = retail();
    const first = EXPORT_FORMATS.map((f) => bytes(exportModel(forward, f)));
    const second = [...EXPORT_FORMATS].reverse().map((f) => bytes(exportModel(backward, f))).reverse();
    assert.deepEqual(second, first, 'a format drawn after the others is not changed by them');
    assert.deepEqual(EXPORT_FORMATS.map((f) => bytes(exportModel(forward, f))), first, 'the same model exported twice gives the same bytes');
  });
});
