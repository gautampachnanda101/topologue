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
 *
 * `node scripts/build-binary.mjs --npm <dir>` writes the npm package instead: the same bundle as one
 * script (topo.cjs) with a package.json, for `npm publish`. It needs Node.js 22.8 or later to run.
 */
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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
const npmAt = process.argv[2] === '--npm' ? process.argv[3] : undefined;
if (process.argv[2] === '--npm' && !npmAt) { console.error('--npm needs a folder'); process.exit(1); }
const { inject } = npmAt ? {} : await tool('postject');

const work = mkdtempSync(join(tmpdir(), 'topo-binary-'));
try {
  const entry = join(work, 'entry.mjs');
  writeFileSync(entry, `import { run } from ${JSON.stringify(join(repo, 'packages/cli/dist/index.js'))};\nprocess.exitCode = run(process.argv.slice(2));\n`);
  const bundle = join(work, 'topo.cjs');
  await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', target: 'node22', minify: true, outfile: bundle, logLevel: 'warning' });

  if (npmAt) {
    const { version } = JSON.parse(readFileSync(join(repo, 'packages/cli/package.json'), 'utf8'));
    mkdirSync(npmAt, { recursive: true });
    await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', target: 'node22', minify: true, outfile: join(npmAt, 'topo.cjs'), banner: { js: '#!/usr/bin/env node' }, logLevel: 'warning' });
    // the library: `require('@gpachnanda/topologue')` gives render(), which draws a workspace from text. It runs nothing on load.
    const lib = join(work, 'topologue-lib.mjs');
    writeFileSync(lib, `export { render } from ${JSON.stringify(join(repo, 'packages/cli/dist/render.js'))};\n`);
    await build({ entryPoints: [lib], bundle: true, platform: 'node', format: 'cjs', target: 'node22', minify: true, outfile: join(npmAt, 'topologue.cjs'), logLevel: 'warning' });
    copyFileSync(join(repo, 'LICENSE'), join(npmAt, 'LICENSE'));
    writeFileSync(join(npmAt, 'package.json'), JSON.stringify({
      name: '@gpachnanda/topologue', version, description: 'Describe your software in plain text; get diagrams and documents', license: 'BUSL-1.1',
      homepage: 'https://gautampachnanda101.github.io/topologue/', repository: { type: 'git', url: 'git+https://github.com/gautampachnanda101/topologue.git' },
      main: 'topologue.cjs', bin: { topo: 'topo.cjs' }, files: ['topo.cjs', 'topologue.cjs', 'LICENSE'], engines: { node: '>=22.8' },
    }, null, 2) + '\n');
    console.log(npmAt);
    process.exit(0);
  }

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
