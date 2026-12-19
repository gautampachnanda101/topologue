/** What is tested for every example workspace. Shared by the files that run the examples side by side. */
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { allViews, check, loadWorkspace } from '@topologue/core';
import { EXPORT_FORMATS, exportModel } from '@topologue/interop';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

/** The examples that take longest to draw. Each has its own test file, so each runs on a core of its own. */
export const SLOW_EXAMPLES = ['banking', 'icon-catalogue'];

export const exampleNames = (): string[] =>
  readdirSync(join(repo, 'examples'), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(repo, 'examples', e.name, 'workspace.topo'))).map((e) => e.name);

/** Each chosen example loads with no errors or warnings, draws every view, and exports in every format. */
export function exampleSuite(pick: (name: string) => boolean): void {
  describe('examples', () => {
    for (const name of exampleNames().filter(pick)) {
      it(`${name} loads with no errors or warnings, draws every view, and exports in every format`, () => {
        const model = loadWorkspace(join(repo, 'examples', name));
        assert.deepEqual(check(model).map((d) => `${d.severity} ${d.code}: ${d.message}`), []);
        for (const view of allViews(model)) assert.ok(view.elements.length > 0, `${name}: view '${view.id}' is empty`);
        for (const format of EXPORT_FORMATS) assert.doesNotThrow(() => exportModel(model, format), `${name}: ${format}`);
      });
    }
  });
}
