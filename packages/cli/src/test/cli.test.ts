import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { inside, run } from '../index.js';

const retail = join(resolve(dirname(fileURLToPath(import.meta.url)), '../../../..'), 'examples/acme-retail');

const topo = (...argv: string[]) => {
  let out = '', err = '';
  const code = run(argv, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
const inTemp = (test: (dir: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-'));
  try { test(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};

describe('topo export', () => {
  it('writes files, including binary ones, under --out', () => inTemp((dir) => {
    const result = topo('export', retail, '--format', 'pdf,markdown', '--out', dir);
    assert.equal(result.code, 0, result.err);
    assert.equal(readFileSync(join(dir, 'pdf/architecture.pdf')).subarray(0, 4).toString(), '%PDF');
    assert.ok(existsSync(join(dir, 'markdown/images/landscape.svg')));
  }));

  it('writes every format with --format all', () => inTemp((dir) => {
    const result = topo('export', retail, '--format', 'all', '--out', dir);
    assert.equal(result.code, 0, result.err);
    for (const file of ['html/architecture.html', 'docx/architecture.docx', 'graphviz/landscape.dot']) assert.ok(existsSync(join(dir, file)), file);
  }));

  it('prints a single text file when there is no --out', () => {
    const result = topo('export', retail, '--format', 'dbml');
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, /^Table /m);
  });

  it('explains what is wrong', () => {
    assert.match(topo('export', retail, '--format', 'pdf').err, /add --out/);
    assert.match(topo('export', retail, '--format', 'gif').err, /unknown format 'gif'/);
    assert.match(topo('export', '/no/such/folder', '--format', 'json').err, /workspace\.topo/);
    assert.match(topo('export', retail, '--format', 'svg', '--view', 'nope').err, /no such view/);
    assert.equal(topo('export', retail).code, 1);
  });
});

describe('topo, the program', () => {
  const bin = join(dirname(fileURLToPath(import.meta.url)), '../bin.js');
  const spawn = (...argv: string[]) => spawnSync(process.execPath, [bin, ...argv], { encoding: 'utf8' });

  it('prints help and results to stdout, problems to stderr', () => {
    assert.match(spawn('--help').stdout, /^Usage: topo serve[^]*topo export/);
    const failed = spawn('export', retail);
    assert.equal(failed.status, 1);
    assert.match(failed.stderr, /needs --format/);
  });
});

describe('topo arguments and failures', () => {
  it('rejects what it does not understand', () => {
    assert.match(topo('--nope').err, /Unknown option/);
    assert.match(topo('check').err, /^Usage/);
    assert.match(topo().err, /^Usage/);
    assert.match(topo('export', retail, 'extra', '--format', 'json').err, /unexpected argument 'extra'/);
  });

  it('uses the current folder when no workspace is given', () => {
    assert.match(topo('export', '--format', 'json').err, /workspace\.topo/);
  });

  it('writes a single format straight into --out', () => inTemp((dir) => {
    const result = topo('export', retail, '--format', 'dbml', '--out', `${dir}/`);
    assert.equal(result.out, join(dir, 'schema.dbml') + '\n');
  }));

  it('asks for --out for several formats, and reports a format that fails', () => inTemp((dir) => {
    assert.match(topo('export', retail, '--format', 'dbml,erd').err, /add --out/);
    const file = join(dir, 'taken');
    writeFileSync(file, '');
    const result = topo('export', retail, '--format', 'dbml,erd', '--out', file);
    assert.equal(result.code, 1);
    assert.match(result.err, /topo: dbml: /);
  }));

  it('fails when one format has nothing to draw, but not when it is one of many', () => inTemp((dir) => {
    writeFileSync(join(dir, 'workspace.topo'), 'system s\n');
    assert.match(topo('export', dir, '--format', 'dbml').err, /nothing to export/);
    assert.equal(topo('export', dir, '--format', 'dbml,json', '--out', join(dir, 'out')).code, 0);
  }));
});

describe('output paths', () => {
  it('stay inside the output folder', () => {
    assert.equal(inside('/out', 'images/a.svg'), '/out/images/a.svg');
    assert.equal(inside('/', 'a'), '/a');
    assert.throws(() => inside('/out', '../a'), /refusing to write outside/);
    assert.throws(() => inside('/out', '/etc/a'), /refusing to write outside/);
  });
});

describe('topo icons', () => {
  it('lists every shape and says which ones are drawn on a box', () => {
    const result = topo('icons');
    assert.equal(result.code, 0, result.err);
    const lines = result.out.trimEnd().split('\n');
    assert.ok(lines.length >= 28);
    assert.match(result.out, /^database\s+drawn on the box$/m);
    assert.match(result.out, /^person\s+not drawn \(the kind says it\)$/m);
  });

  it('writes a sheet with every shape under --out', () => inTemp((dir) => {
    const result = topo('icons', '--out', dir);
    assert.equal(result.code, 0, result.err);
    const sheet = readFileSync(join(dir, 'icons.svg'), 'utf8');
    assert.match(sheet, /^<svg /);
    assert.match(sheet, /aria-label="Every shape Topologue draws"/);
    for (const line of topo('icons').out.trimEnd().split('\n')) assert.ok(sheet.includes(`>${line.split(/\s+/)[0]}</text>`), line);
    assert.equal(result.out.trimEnd().split('\n').pop(), join(dir, 'icons.svg'));
  }));

  it('refuses a stray argument', () => {
    const result = topo('icons', 'extra');
    assert.equal(result.code, 1, result.err);
    assert.match(result.err, /unexpected argument 'extra'/);
  });
});
