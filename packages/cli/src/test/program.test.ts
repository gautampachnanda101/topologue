/** Every `topo` command, run as the real program in its own process, the way a person runs it. */
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

// No test reads or writes the real home folder of whoever runs them.
process.env.TOPO_HOME = '/nonexistent/topo-home';

const here = dirname(fileURLToPath(import.meta.url));
const bin = join(here, '../bin.js');
const examples = join(resolve(here, '../../../..'), 'examples');
const security = join(examples, 'security-architecture');
const topo = (...argv: string[]) => spawnSync(process.execPath, [bin, ...argv], { encoding: 'utf8' });
const inTemp = async (test: (dir: string) => void | Promise<void>) => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-program-'));
  try { await test(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const freePort = () => new Promise<number>((done) => {
  const probe = createServer().listen(0, '127.0.0.1', () => { const { port } = probe.address() as { port: number }; probe.close(() => done(port)); });
});

describe('the topo program, command by command', () => {
  it('--help lists every command', () => {
    const help = topo('--help');
    assert.equal(help.status, 0);
    for (const command of ['serve', 'export', 'check', 'formats', 'icons']) assert.match(help.stdout, new RegExp(`topo ${command}`), command);
  });

  it('no command prints the usage on stderr and fails', () => {
    const none = topo();
    assert.equal(none.status, 1);
    assert.match(none.stderr, /^Usage/);
  });

  it('export prints one text format to the screen', () => {
    const result = topo('export', join(examples, 'acme-retail'), '--format', 'dbml');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^Table /m);
    assert.equal(topo('export', security, '--format', 'mermaid').status, 1, 'a format that writes several files needs --out');
  });

  it('export writes files with --out, names them, and says what to do next', () => inTemp((dir) => {
    const result = topo('export', security, '--format', 'svg,notion', '--out', dir);
    assert.equal(result.status, 0, result.stderr);
    assert.ok(readdirSync(join(dir, 'svg')).some((n) => n.endsWith('.svg')), 'svg files were written under svg/');
    assert.ok(existsSync(join(dir, 'notion')), 'the notion files went to their own folder');
    assert.match(result.stderr, /Next: svg: /);
    assert.match(result.stderr, /Next: notion: /);
  }));

  it('export fails clearly when the workspace has errors, and writes nothing', () => inTemp((dir) => {
    const result = topo('export', join(dir, 'nowhere'), '--format', 'json', '--out', join(dir, 'out'));
    assert.equal(result.status, 1);
    assert.match(result.stderr, /workspace\.topo/);
    assert.equal(existsSync(join(dir, 'out')), false);
  }));

  it('formats lists every format, and explains one', () => {
    const all = topo('formats');
    assert.equal(all.status, 0);
    assert.ok(all.stdout.split('\n').filter((l) => /^[a-z0-9]+ +\S/.test(l)).length >= 35);
    const one = topo('formats', 'dbml');
    assert.equal(one.status, 0);
    assert.match(one.stdout, /^dbml /);
    assert.equal(topo('formats', 'visio').status, 1);
  });

  it('check passes a clean workspace, and fails a stale diagram folder', () => inTemp((dir) => {
    const clean = topo('check', security);
    assert.equal(clean.status, 0, clean.stderr);
    assert.match(clean.stdout, /No problems/);
    assert.equal(topo('export', security, '--format', 'mermaid', '--out', dir).status, 0);
    assert.equal(topo('check', security, '--against', dir, '--format', 'mermaid').status, 0);
    const empty = join(dir, 'empty');
    const stale = topo('check', security, '--against', empty, '--format', 'mermaid');
    assert.equal(stale.status, 1);
    assert.match(stale.stdout, /missing: /);
  }));

  it('icons lists the shapes and writes a sheet with --out', () => inTemp((dir) => {
    const list = topo('icons');
    assert.equal(list.status, 0);
    assert.ok(list.stdout.length > 100);
    const sheet = topo('icons', '--out', dir);
    assert.equal(sheet.status, 0, sheet.stderr);
    assert.match(readFileSync(join(dir, 'icons.svg'), 'utf8'), /^<svg/);
  }));

  it('serve starts, answers with the page, and stops when asked', async () => {
    const port = await freePort();
    const child = spawn(process.execPath, [bin, 'serve', security, '--port', String(port)], { stdio: ['ignore', 'pipe', 'pipe'] });
    try {
      await new Promise<void>((done, fail) => {
        let seen = '';
        child.stdout.on('data', (d) => { seen += d; if (seen.includes('Press Ctrl+C')) done(); });
        child.on('exit', (code) => fail(new Error(`serve stopped with ${code}`)));
        setTimeout(() => fail(new Error('serve did not start in 20 seconds')), 20_000).unref();
      });
      const page = await fetch(`http://127.0.0.1:${port}/`);
      assert.equal(page.status, 200);
      const body = await page.text();
      assert.match(body, /Team|Landscape|Security/i);
      assert.match(body, /id="viewsbtn"/);
    } finally {
      child.kill();
    }
  });

  it('serve refuses a bad port and a folder with no workspace', () => inTemp((dir) => {
    assert.match(topo('serve', security, '--port', 'abc').stderr, /not a port number/);
    assert.match(topo('serve', dir, '--port', '4999').stderr, /no workspace\.topo found/);
  }));
});
