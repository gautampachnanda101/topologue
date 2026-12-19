// Draws the pictures on the documentation site from the real examples, so they are always what Topologue draws.
// Run `make site-assets` after a change that alters a drawing. A test fails when the files here are out of date.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorkspace } from '../packages/core/dist/index.js';
import { exportModel } from '../packages/interop/dist/index.js';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Each picture: the example, the file Topologue writes for the view, and the name used on the site (see site-pictures.json). */
export const PICTURES = JSON.parse(readFileSync(join(repo, 'scripts', 'site-pictures.json'), 'utf8'));

/** The bytes of every picture, by file name. */
export function pictures() {
  const out = {};
  const cache = new Map();
  for (const [example, file, name] of PICTURES) {
    if (!cache.has(example)) cache.set(example, exportModel(loadWorkspace(join(repo, 'examples', example)), 'svg').files);
    const svg = cache.get(example)[file];
    if (svg === undefined) throw new Error(`${example} has no ${file}`);
    out[name] = svg;
  }
  return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const dir = resolve(repo, process.argv[2] ?? join('docs', 'assets', 'diagrams'));
  const away = relative(repo, dir);
  if (away.startsWith('..') || isAbsolute(away)) throw new Error(`refusing to write outside the repository: ${dir}`);
  mkdirSync(dir, { recursive: true });
  for (const [name, svg] of Object.entries(pictures())) writeFileSync(join(dir, name), svg);
  console.log(`wrote ${PICTURES.length} pictures to ${dir}`);
}
