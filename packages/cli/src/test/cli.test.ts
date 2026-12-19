import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

describe('telling people what to do with an export', () => {
  const FORMATS = ['json', 'jsonschema', 'backstage', 'structurizr', 'likec4', 'mermaid', 'html', 'svg', 'png', 'pdf', 'docx', 'markdown', 'confluence', 'notion', 'plantuml', 'c4plantuml', 'd2', 'graphviz', 'excalidraw', 'tikz', 'nomnoml', 'pikchr', 'ditaa', 'svgbob', 'goat', 'umlet', 'dbml', 'erd', 'bpmn', 'actdiag', 'seqdiag', 'blockdiag', 'nwdiag', 'vega', 'vegalite'];

  it('topo formats says what to do next with every format', () => {
    const result = topo('formats');
    assert.equal(result.code, 0, result.err);
    const lines = result.out.trim().split('\n');
    for (const f of FORMATS) assert.ok(lines.some((l) => l.startsWith(f.padEnd(12) + ' ')), `a line for ${f}`);
    assert.equal(lines.length, FORMATS.length);
    for (const l of lines) assert.ok(l.slice(13).trim().length > 15, `${l} says something useful`);
  });

  it('topo formats <name> explains one format, and refuses a name it does not know', () => {
    const one = topo('formats', 'notion');
    assert.equal(one.code, 0, one.err);
    assert.match(one.out, /^notion\b[^\n]*\n/);
    assert.match(one.out, /import notion\.md as Markdown/);
    assert.match(one.out, /use-your-exports/, 'and points to the full guide');
    const bad = topo('formats', 'visio');
    assert.equal(bad.code, 1);
    assert.match(bad.err, /unknown format 'visio'/);
    const extra = topo('formats', 'notion', 'drawio');
    assert.equal(extra.code, 1);
    assert.match(extra.err, /unexpected argument 'drawio'/);
  });

  it('topo export prints the next step for a few formats, on stderr so the file list stays clean', () => inTemp((dir) => {
    const result = topo('export', retail, '--format', 'notion,dbml', '--out', dir);
    assert.equal(result.code, 0, result.err);
    assert.match(result.err, /Next: notion: /);
    assert.match(result.err, /Next: dbml: /);
    assert.doesNotMatch(result.out, /Next:/, 'the list of files on stdout is only paths');
  }));

  it('topo export points to topo formats when many formats were written', () => inTemp((dir) => {
    const result = topo('export', retail, '--format', 'all', '--out', dir);
    assert.match(result.err, /Next: run `topo formats`/);
    assert.doesNotMatch(result.err, /Next: notion: /);
  }));

  it('says nothing about next steps when the text goes to the screen', () => {
    assert.doesNotMatch(topo('export', retail, '--format', 'dbml').err, /Next:/);
  });

  it('lists the formats command in the help', () => {
    assert.match(topo('--help').out, /topo formats \[format\]/);
  });
});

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
    assert.match(topo('bogus').err, /^Usage/);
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

describe('topo check', () => {
  const security = join(resolve(dirname(fileURLToPath(import.meta.url)), '../../../..'), 'examples/security-architecture');
  const copy = (dir: string) => { const to = join(dir, 'ws'); cpSync(security, to, { recursive: true }); return to; };

  it('passes a clean workspace and says so', () => {
    const result = topo('check', security);
    assert.equal(result.code, 0, result.err);
    assert.match(result.out, /No problems/);
  });

  it('prints a rule warning with its file, and still passes unless --strict', () => inTemp((dir) => {
    const ws = copy(dir);
    appendFileSync(join(ws, 'workspace.topo'), '\nanalyst -> payments.api "opens the case tool directly"\n');
    const result = topo('check', ws);
    assert.equal(result.code, 0);
    assert.match(result.out, /warning \[rule:people-go-through-the-edge\]/);
    assert.match(result.out, /1 warning/);
    const strict = topo('check', ws, '--strict');
    assert.equal(strict.code, 1);
    assert.match(strict.err, /--strict/);
  }));

  it('fails on an error', () => inTemp((dir) => {
    const ws = copy(dir);
    appendFileSync(join(ws, 'workspace.topo'), '\nghost -> nowhere.at.all "x"\n');
    const result = topo('check', ws);
    assert.equal(result.code, 1);
    assert.match(result.out, / error \[/);
    assert.match(result.err, /error/);
  }));

  it('fails when committed diagrams no longer match the spec, and passes when they do', () => inTemp((dir) => {
    const out = join(dir, 'diagrams');
    assert.equal(topo('export', security, '--format', 'mermaid,svg', '--out', out).code, 0);
    const same = topo('check', security, '--against', out, '--format', 'mermaid,svg');
    assert.equal(same.code, 0, same.err);
    assert.match(same.out, /match/);
    const files = topo('export', security, '--format', 'mermaid', '--out', join(dir, 'x')).out.trim().split('\n');
    const stale = join(out, 'mermaid', files[0]!.split('/').pop()!);
    writeFileSync(stale, 'old');
    const rm = topo('check', security, '--against', out, '--format', 'mermaid,svg');
    assert.equal(rm.code, 1);
    assert.match(rm.out, /out of date: mermaid\//);
    rmSync(stale);
    const missing = topo('check', security, '--against', out, '--format', 'mermaid,svg');
    assert.equal(missing.code, 1);
    assert.match(missing.out, /missing: mermaid\//);
  }));

  it('compares a single format straight under the folder, and reads binary files', () => inTemp((dir) => {
    assert.equal(topo('export', security, '--format', 'png', '--out', dir).code, 0);
    assert.equal(topo('check', security, '--against', dir, '--format', 'png').code, 0);
  }));

  it('accepts --format all', () => inTemp((dir) => {
    assert.equal(topo('export', security, '--format', 'all', '--out', dir).code, 0);
    const result = topo('check', security, '--against', dir, '--format', 'all');
    assert.equal(result.code, 0, result.err);
  }));

  it('needs --format with --against, refuses --against with a bad format, and refuses stray arguments', () => {
    assert.match(topo('check', security, '--against', '.').err, /--against needs --format/);
    assert.match(topo('check', security, '--against', '.', '--format', 'visio').err, /unknown format 'visio'/);
    assert.match(topo('check', security, 'extra').err, /unexpected argument 'extra'/);
  });

  it('is listed in the help', () => {
    assert.match(topo('--help').out, /topo check \[workspace\]/);
  });
});
