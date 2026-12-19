#!/usr/bin/env node
/**
 * Builds `dist/topo` (`dist/topo.exe` on Windows): one executable that needs nothing installed.
 *
 * 1. esbuild bundles the built CLI, its two packages, the language reference, the examples and the
 *    agent kit into one script. Nothing is read from node_modules at run time.
 * 2. Node's single-executable support turns that script into a blob.
 * 3. postject copies the blob into a copy of the node program on this computer.
 *
 * esbuild and postject are build tools only. They are not inside the result.
 * Run `npm run build` first, then `node scripts/build-binary.mjs`.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(repo, 'dist');
const exe = join(dist, process.platform === 'win32' ? 'topo.exe' : 'topo');

async function tool(name) {
  try { return await import(name); } catch {
    console.error(`Building the binary needs ${name}. Run: npm install --save-dev esbuild postject`);
    process.exit(1);
  }
}

if (!existsSync(join(repo, 'packages/cli/dist/index.js'))) {
  console.error('Run npm run build first.');
  process.exit(1);
}
const { build } = await tool('esbuild');
const { inject } = await tool('postject');

const work = mkdtempSync(join(tmpdir(), 'topo-binary-'));
try {
  const entry = join(work, 'entry.mjs');
  writeFileSync(entry, `import { run } from ${JSON.stringify(join(repo, 'packages/cli/dist/index.js'))};\nprocess.exitCode = run(process.argv.slice(2));\n`);
  const bundle = join(work, 'topo.cjs');
  await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', target: 'node22', minify: true, outfile: bundle, logLevel: 'warning' });

  const config = join(work, 'sea-config.json');
  const blob = join(work, 'topo.blob');
  writeFileSync(config, JSON.stringify({ main: bundle, output: blob, disableExperimentalSEAWarning: true }));
  execFileSync(process.execPath, ['--experimental-sea-config', config], { stdio: 'inherit' });

  mkdirSync(dist, { recursive: true });
  copyFileSync(process.execPath, exe);
  const mac = process.platform === 'darwin';
  if (mac) execFileSync('/usr/bin/codesign', ['--remove-signature', exe]);
  await inject(exe, 'NODE_SEA_BLOB', (await import('node:fs')).readFileSync(blob), {
    sentinelFuse: 'NODE_SEA_FUSE_fce680ab2cc467b6e072b8b5df1996b2',
    ...(mac ? { machoSegmentName: 'NODE_SEA' } : {}),
  });
  if (mac) execFileSync('/usr/bin/codesign', ['--sign', '-', exe]);
  console.log(exe);
} finally {
  rmSync(work, { recursive: true, force: true });
}
