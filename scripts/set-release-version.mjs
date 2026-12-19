#!/usr/bin/env node
/**
 * Checks a release tag and makes the program report it: `node scripts/set-release-version.mjs v0.1.0-alpha.1`.
 * The tag is vMAJOR.MINOR.PATCH, optionally followed by a pre-release such as -alpha.1, -beta.2 or -rc.1, and
 * MAJOR.MINOR.PATCH must be the version in packages/cli/package.json. The version the program reports (the VERSION in
 * packages/cli/src/kit.ts) is rewritten to the whole tag, so an alpha says it is an alpha. With --check nothing is written. Without --check, --kit <file> says which file to rewrite (the workflow gives packages/cli/src/kit.ts).
 * It prints lines for $GITHUB_OUTPUT: version, prerelease (true or false) and disttag (the npm tag: alpha, beta, rc or latest).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const tag = process.argv[2];
const stop = (message) => { console.error(message); process.exit(1); };

const parts = /^v(\d+\.\d+\.\d+)(?:-([0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*))?$/.exec(tag ?? '');
if (!parts) stop(`bad tag ${tag}: use vMAJOR.MINOR.PATCH, or add a pre-release such as -alpha.1`);
const have = JSON.parse(readFileSync(join(repo, 'packages/cli/package.json'), 'utf8')).version;
if (parts[1] !== have) stop(`tag ${tag} does not match packages/cli/package.json (${have})`);

const version = tag.slice(1);
if (!process.argv.includes('--check')) {
  const at = process.argv.indexOf('--kit');
  if (at < 0) stop('say which file to rewrite: --kit packages/cli/src/kit.ts (or use --check to write nothing)');
  const file = process.argv[at + 1];
  const text = readFileSync(file, 'utf8');
  if (!/export const VERSION = "[^"]*";/.test(text)) stop(`${file} has no VERSION; run node scripts/embed-kit.mjs`);
  writeFileSync(file, text.replace(/export const VERSION = "[^"]*";/, `export const VERSION = ${JSON.stringify(version)};`));
}
console.log(`version=${version}\nprerelease=${parts[2] !== undefined}\ndisttag=${parts[2] === undefined ? 'latest' : parts[2].split('.')[0].toLowerCase()}`);
