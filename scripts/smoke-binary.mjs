#!/usr/bin/env node
/**
 * Runs dist/topo the way an end user would, with no Node.js on the path and nothing else installed.
 * Used by CI after scripts/build-binary.mjs. Exits non-zero on the first thing that is wrong.
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
const exe = join(repo, 'dist', process.platform === 'win32' ? 'topo.exe' : 'topo');
const home = mkdtempSync(join(tmpdir(), 'topo-smoke-'));
// A bare environment: no Node.js, no npm, no node_modules anywhere near.
const env = { PATH: process.platform === 'win32' ? process.env.SystemRoot ?? '' : '/usr/bin:/bin', HOME: home };

function topo(...args) {
  const r = spawnSync(exe, args, { cwd: home, env, encoding: 'utf8' });
  return { code: r.status, out: r.stdout ?? '', err: r.stderr ?? '' };
}
function expect(name, ok, detail = '') {
  console.log(ok ? 'ok   ' + name : 'FAIL ' + name);
  if (!ok) { console.log(String(detail).replace(/[^\x20-\x7e]/g, ' ')); rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); process.exit(1); }
}

const version = topo('--version');
expect('--version', version.code === 0 && /^\d+\.\d+\.\d+/.test(version.out), JSON.stringify(version));
expect('language', topo('language').out.includes('Topo'), 'no language reference');
expect('examples lists them', /^acme-retail +Acme Retail/m.test(topo('examples').out));
const written = topo('examples', 'acme-retail', '--out', join(home, 'ex'));
expect('examples --out', written.code === 0 && existsSync(join(home, 'ex', 'acme-retail', 'workspace.topo')), written.err);
const checked = topo('check', join(home, 'ex', 'acme-retail'));
expect('check', checked.code === 0, checked.out + checked.err);
const exported = topo('export', join(home, 'ex', 'acme-retail'), '--format', 'svg,html,pdf', '--out', join(home, 'out'));
expect('export svg, html and pdf', exported.code === 0 && existsSync(join(home, 'out')), exported.err);
const agent = topo('agent', '--out', join(home, 'kit'));
expect('agent --out', agent.code === 0 && existsSync(join(home, 'kit', 'VERSION')), agent.err);

const port = 43000 + Math.floor(Math.random() * 1000);
const server = spawn(exe, ['serve', join(home, 'ex', 'acme-retail'), '--port', String(port)], { cwd: home, env, stdio: 'ignore' });
let page = '';
for (let i = 0; i < 50 && !page; i++) {
  await new Promise((r) => setTimeout(r, 200));
  try { page = await (await fetch(`http://127.0.0.1:${port}/`)).text(); } catch { /* not up yet */ }
}
// Windows will not delete a folder while a program still has it as its working folder, so wait for the server to end first.
const ended = new Promise((resolve) => server.once('exit', resolve));
server.kill();
await ended;
expect('serve answers with the editor', page.includes('Topologue'), page.slice(0, 200));
rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
