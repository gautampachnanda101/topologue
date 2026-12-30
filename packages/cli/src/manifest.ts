import { createHash } from 'node:crypto';
import { basename, dirname, relative, sep } from 'node:path';
import type { Model } from '@topologue/core';

/** The name of the file that says what an export folder holds. */
export const MANIFEST_NAME = 'manifest.json';
/** The shape of the manifest. A change that breaks a reader gets a new number. */
export const MANIFEST_SCHEMA = 'topologue-manifest/1';

/** One file an export wrote, by its path under the export folder. */
export interface ListedFile { format: string; path: string; sha256: string }

const sha256 = (data: string | Uint8Array): string => createHash('sha256').update(data).digest('hex');

/**
 * What an export folder holds, and the source it was made from. Nothing in it depends on the time or the machine,
 * so the same workspace always gives the same manifest and `topo check --against` can compare it.
 *
 * The source hash is `sha256` over one line pair per source file, sorted by path: `<path>\n<sha256 of its text>\n`.
 * Line endings are read as LF, so a checkout with CRLF gives the same hash. A reader that can fetch the source files
 * (from git, say) can work out the same hash and tell whether the export is out of date.
 */
export function manifestFor(model: Model, version: string, formats: string[], files: ListedFile[], outDir: string): string {
  const root = dirname(model.workspace.root);
  // Where the source is, as seen from the folder that holds the manifest. If either moves, the reader can tell it cannot check.
  const from = relative(outDir, root).split(sep).join('/') || '.';
  const source = model.files
    .map((f) => ({ path: relative(root, f.file.path).split(sep).join('/'), sha256: sha256(f.file.text.replace(/\r\n/g, '\n')) }))
    // By code unit, not by locale, so every machine gives the same order. A path is listed once, so none are equal.
    .sort((a, b) => (a.path < b.path ? -1 : 1));
  return JSON.stringify({
    schema: MANIFEST_SCHEMA,
    // The uuid never changes, so it is how a tool finds this workspace again after its files move. The id is for people.
    workspace: { id: model.workspace.id ?? basename(root), uuid: model.workspace.uuid ?? null, title: model.workspace.title ?? model.workspace.id ?? basename(root) },
    tool: { name: 'topo', version },
    formats,
    source: { root: from, files: source, sha256: sha256(source.map((f) => `${f.path}\n${f.sha256}\n`).join('')) },
    files,
  }, null, 2) + '\n';
}

/** The hash of a file's bytes, as the manifest records it. */
export const hashOf = sha256;
