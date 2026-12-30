import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import type { Server } from 'node:http';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { EXAMPLES, KIT, VERSION } from '../kit.js';
import { topoHome } from '../home.js';
import { inside, run } from '../index.js';

// No test reads or writes the real home folder of whoever runs them.
process.env.TOPO_HOME = '/nonexistent/topo-home';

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
  const FORMATS = ['json', 'jsonschema', 'backstage', 'structurizr', 'likec4', 'mermaid', 'html', 'svg', 'png', 'pdf', 'docx', 'markdown', 'confluence', 'notion', 'plantuml', 'c4plantuml', 'd2', 'graphviz', 'excalidraw', 'tikz', 'nomnoml', 'pikchr', 'ditaa', 'svgbob', 'goat', 'umlet', 'dbml', 'erd', 'bpmn', 'actdiag', 'seqdiag', 'blockdiag', 'nwdiag', 'vega', 'vegalite', 'cyclonedx', 'spdx', 'cyclonedx-xml'];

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
    assert.match(topo('bogus').err, /unknown command 'bogus'[^]*Usage:/);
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

  it('writes manifest.json beside an export: the workspace, the source with its hashes, and every file written', () => inTemp((dir) => {
    const sha = (text: string | Buffer) => createHash('sha256').update(text).digest('hex');
    assert.equal(topo('export', security, '--format', 'svg,mermaid', '--out', dir).code, 0);
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    assert.equal(manifest.schema, 'topologue-manifest/1');
    assert.deepEqual(manifest.workspace, { id: 'security-architecture', uuid: null, title: 'Payments security architecture' });
    // Where the source is, from the folder that holds the manifest, so a reader can find it from there.
    assert.equal(manifest.source.root, relative(dir, security).split(sep).join('/'));
    assert.deepEqual(manifest.tool, { name: 'topo', version: VERSION });
    assert.deepEqual(manifest.formats, ['svg', 'mermaid']);
    // The source: each file with the hash of its text (line endings as LF), and one hash over them all.
    const source = readFileSync(join(security, 'workspace.topo'), 'utf8').replace(/\r\n/g, '\n');
    assert.deepEqual(manifest.source.files, [{ path: 'workspace.topo', sha256: sha(source) }]);
    assert.equal(manifest.source.sha256, sha(`workspace.topo\n${sha(source)}\n`));
    // Every file written is listed once, by the path under the folder, with the hash of its bytes. The manifest does not list itself.
    assert.ok(manifest.files.length > 0);
    for (const f of manifest.files) {
      assert.ok(['svg', 'mermaid'].includes(f.format), f.format);
      assert.ok(f.path.startsWith(`${f.format}/`), f.path);
      assert.equal(f.sha256, sha(readFileSync(join(dir, f.path))));
    }
    assert.equal(manifest.files.some((f: { path: string }) => f.path === 'manifest.json'), false);
    assert.equal(new Set(manifest.files.map((f: { path: string }) => f.path)).size, manifest.files.length);
    // Nothing in it depends on the time or the machine, so the same workspace gives the same manifest.
    const again = join(dir, '..', `${dir.split('/').pop()}-again`);
    try {
      assert.equal(topo('export', security, '--format', 'svg,mermaid', '--out', again).code, 0);
      assert.equal(readFileSync(join(again, 'manifest.json'), 'utf8'), readFileSync(join(dir, 'manifest.json'), 'utf8'));
    } finally { rmSync(again, { recursive: true, force: true }); }
  }));

  it('lists every source file of a workspace that imports others, sorted by path, and hashes them together', () => inTemp((dir) => {
    const sha = (text: string) => createHash('sha256').update(text).digest('hex');
    assert.equal(topo('export', retail, '--format', 'mermaid', '--out', dir).code, 0);
    const { source } = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    const paths: string[] = source.files.map((f: { path: string }) => f.path);
    assert.ok(paths.length > 1 && paths.includes('workspace.topo') && paths.includes('systems/shop.topo'), paths.join());
    assert.deepEqual(paths, [...paths].sort());
    assert.equal(source.sha256, sha(source.files.map((f: { path: string; sha256: string }) => `${f.path}\n${f.sha256}\n`).join('')));
  }));

  it('names a workspace that has no workspace block after its folder, and hashes the same text whatever the line endings', () => inTemp((dir) => {
    const lines = 'system shop "Shop"\n';
    const lf = join(dir, 'lf-shop'), crlf = join(dir, 'crlf-shop'), titled = join(dir, 'titled');
    for (const [folder, text] of [[lf, lines], [crlf, lines.replace(/\n/g, '\r\n')], [titled, 'workspace only-id\nsystem shop "Shop"\n']] as const) {
      mkdirSync(folder);
      writeFileSync(join(folder, 'workspace.topo'), text);
    }
    const read = (folder: string) => {
      const out = join(dir, `out-${folder.split('/').pop()}`);
      assert.equal(topo('export', folder, '--format', 'mermaid', '--out', out).code, 0);
      return JSON.parse(readFileSync(join(out, 'manifest.json'), 'utf8'));
    };
    assert.deepEqual(read(lf).workspace, { id: 'lf-shop', uuid: null, title: 'lf-shop' });
    assert.equal(read(lf).source.files[0].sha256, read(crlf).source.files[0].sha256);
    assert.deepEqual(read(titled).workspace, { id: 'only-id', uuid: null, title: 'only-id' });
    // The workspace's own uuid is recorded, in lower case, and the source folder is the one that holds it.
    const named = join(dir, 'named');
    mkdirSync(named);
    writeFileSync(join(named, 'workspace.topo'), 'workspace n "N" {\n  uuid "3F2B8C1E-5D4A-4E6B-9C7D-1A2B3C4D5E6F"\n}\n');
    assert.equal(read(named).workspace.uuid, '3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f');
    assert.equal(read(named).source.root, '../named');
    // Exported into the workspace's own folder, the source is right there.
    assert.equal(topo('export', named, '--format', 'mermaid', '--out', named).code, 0);
    assert.equal(JSON.parse(readFileSync(join(named, 'manifest.json'), 'utf8')).source.root, '.');
  }));

  it('lists a single format straight under the folder in the manifest, and writes none when nothing goes to a folder', () => inTemp((dir) => {
    assert.equal(topo('export', security, '--format', 'png', '--out', dir).code, 0);
    const manifest = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
    assert.deepEqual(manifest.formats, ['png']);
    for (const f of manifest.files) assert.ok(!f.path.includes('/'), f.path);
    const printed = topo('export', security, '--format', 'mermaid', '--view', 'landscape');
    assert.equal(existsSync(join(dir, '..', 'manifest.json')), false);
    assert.ok(printed.code === 0 || printed.code === 1);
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

describe('topo language, agent and --version', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
  const text = (file: string) => readFileSync(join(root, file), 'utf8');

  it('--version prints the version of this program', () => {
    const result = topo('--version');
    assert.equal(result.code, 0);
    assert.equal(result.out, `${(JSON.parse(text('packages/cli/package.json')) as { version: string }).version}\n`);
    assert.equal(topo('-v').out, result.out);
  });

  it('language prints the language reference that belongs to this program, and takes no argument', () => {
    const result = topo('language');
    assert.equal(result.code, 0);
    assert.equal(result.out, text('docs/dsl.md'));
    assert.match(topo('language', 'x').err, /unexpected argument 'x'/);
  });

  it('agent lists the steering and each skill, and prints one when it is named', () => {
    const list = topo('agent');
    assert.equal(list.code, 0);
    for (const item of ['steering', 'scan-repository', 'draw-architecture', 'check-architecture', 'write-architecture-docs', 'import-bills', 'review-compliance']) assert.match(list.out, new RegExp(`^${item} `, 'm'), item);
    assert.equal(topo('agent', 'steering').out, text('agent-kit/steering.md'));
    assert.equal(topo('agent', 'scan-repository').out, text('agent-kit/skills/scan-repository/SKILL.md'));
    assert.match(topo('agent', 'nope').err, /unknown item 'nope'/);
    assert.match(topo('agent', 'steering', 'extra').err, /unexpected argument 'extra'/);
  });

  it('agent --out writes the whole kit with the language reference and the version, and says what to do next', () => inTemp((dir) => {
    const out = join(dir, 'kit');
    const result = topo('agent', '--out', out);
    assert.equal(result.code, 0, result.err);
    for (const file of ['steering.md', 'language.md', 'README.md', 'skills/draw-architecture/SKILL.md', 'skills/scan-repository/SKILL.md', 'skills/check-architecture/SKILL.md', 'skills/write-architecture-docs/SKILL.md', 'skills/import-bills/SKILL.md', 'skills/review-compliance/SKILL.md']) {
      assert.equal(readFileSync(join(out, file), 'utf8'), KIT[file], file);
      assert.ok(result.out.includes(join(out, file)), `${file} is listed`);
    }
    assert.match(readFileSync(join(out, 'VERSION'), 'utf8'), /^topo \d+\.\d+\.\d+\n$/);
    assert.match(result.err, /Next: copy .*steering\.md/);
    assert.match(topo('agent', 'steering', '--out', out).err, /--out writes everything/);
  }));

  it('embeds the files as they are now, so what a remote agent gets matches the repository', () => {
    for (const [name, source] of [['language.md', 'docs/dsl.md'], ['steering.md', 'agent-kit/steering.md'], ['README.md', 'agent-kit/README.md'], ['skills/scan-repository/SKILL.md', 'agent-kit/skills/scan-repository/SKILL.md'], ['skills/draw-architecture/SKILL.md', 'agent-kit/skills/draw-architecture/SKILL.md'], ['skills/check-architecture/SKILL.md', 'agent-kit/skills/check-architecture/SKILL.md'], ['skills/import-bills/SKILL.md', 'agent-kit/skills/import-bills/SKILL.md'], ['skills/review-compliance/SKILL.md', 'agent-kit/skills/review-compliance/SKILL.md'], ['skills/write-architecture-docs/SKILL.md', 'agent-kit/skills/write-architecture-docs/SKILL.md']] as const) {
      assert.equal(KIT[name], text(source), `${name} is out of date; run make kit`);
    }
  });

  it('examples lists every example with its title, and prints one when it is named', () => {
    const list = topo('examples');
    assert.equal(list.code, 0);
    assert.match(list.out, /^starter +A tiny online shop$/m);
    assert.match(list.out, /^federated +Three teams, one picture$/m);
    assert.equal(topo('examples', 'starter').out, text('examples/starter/workspace.topo'));
    assert.match(topo('examples', 'nope').err, /unknown example 'nope'/);
    assert.match(topo('examples', 'starter', 'extra').err, /unexpected argument 'extra'/);
  });

  it('examples --out writes an example that loads, with the examples it imports, and says how to open it', () => inTemp((dir) => {
    const result = topo('examples', 'acme-retail', '--out', dir);
    assert.equal(result.code, 0, result.err);
    assert.ok(existsSync(join(dir, 'acme-retail', 'workspace.topo')));
    assert.ok(existsSync(join(dir, 'acme-payments', 'workspace.topo')), 'the example it imports comes too');
    assert.equal(existsSync(join(dir, 'starter')), false, 'and nothing else');
    assert.match(result.err, /Next: topo serve .*acme-retail/);
    assert.equal(topo('check', join(dir, 'acme-retail')).code, 0);
    const nested = join(dir, 'all');
    assert.equal(topo('examples', '--out', nested).code, 0);
    assert.ok(existsSync(join(nested, 'federated', 'team-orders', 'workspace.topo')));
    assert.equal(Object.keys(EXAMPLES).every((n) => existsSync(join(nested, n, 'workspace.topo'))), true);
  }));

  it('embeds every example but the icon catalogue, as they are now', () => {
    const folders = readdirSync(join(root, 'examples')).filter((n) => n !== 'icon-catalogue' && existsSync(join(root, 'examples', n, 'workspace.topo'))).sort();
    assert.deepEqual(Object.keys(EXAMPLES).sort(), folders);
    for (const [name, files] of Object.entries(EXAMPLES)) for (const [file, body] of Object.entries(files)) assert.equal(body, text(`examples/${name}/${file}`), `${name}/${file} is out of date; run make kit`);
  });

  it('lists the new commands in the help', () => {
    const help = topo('--help').out;
    for (const line of ['topo examples [name]', 'topo language', 'topo agent [name]', 'topo --version']) assert.ok(help.includes(line), line);
  });
});

describe('topo home', () => {
  const withHome = (test: (home: string) => void) => inTemp((dir) => {
    const before = process.env.TOPO_HOME, cwd = process.cwd();
    const home = join(dir, 'home');
    process.env.TOPO_HOME = home;
    try { test(home); } finally { process.env.TOPO_HOME = before; process.chdir(cwd); }
  });
  const started = (...argv: string[]) => {
    let out = '', err = '', server: Server | undefined;
    const code = run(argv, { out: (t) => (out += t), err: (t) => (err += t), started: (s) => (server = s) });
    server?.close();
    return { code, out, err };
  };

  it('is ~/.topo unless TOPO_HOME says otherwise', () => {
    assert.equal(topoHome({ TOPO_HOME: '/somewhere' }), '/somewhere');
    assert.equal(topoHome({}), join(homedir(), '.topo'));
    assert.equal(topoHome({ TOPO_HOME: '' }), join(homedir(), '.topo'));
  });

  it('says where it is, and that it is not there yet, without creating it', () => withHome((home) => {
    const result = topo('home');
    assert.equal(result.code, 0);
    assert.equal(result.out, `${home}\nIt does not exist yet. Run topo home --init to create it.\n`);
    assert.equal(existsSync(home), false);
    assert.match(topo('home', 'extra').err, /unexpected argument 'extra'/);
  }));

  it('--init creates the settings, the workspaces folder and a copy of the examples, and never overwrites', () => withHome((home) => {
    const first = topo('home', '--init');
    assert.equal(first.code, 0);
    assert.match(first.out, /^Wrote \d+ files\. Nothing that was already there was changed\.$/m);
    assert.match(first.err, /Next: topo serve .*examples/);
    assert.equal(readFileSync(join(home, 'config.json'), 'utf8'), '{\n  "port": 4321\n}\n');
    assert.ok(existsSync(join(home, 'workspaces')));
    assert.equal(readFileSync(join(home, 'examples/starter/workspace.topo'), 'utf8'), EXAMPLES['starter']!['workspace.topo']);
    writeFileSync(join(home, 'config.json'), '{"port": 5000}');
    assert.match(topo('home', '--init').out, /Everything was already there\. Nothing was changed\./);
    assert.equal(readFileSync(join(home, 'config.json'), 'utf8'), '{"port": 5000}');
    rmSync(join(home, 'config.json'));
    assert.match(topo('home', '--init').out, /Wrote 1 file\./);
    const listed = topo('home').out;
    assert.match(listed, /settings +config\.json\nworkspaces +0\nexamples +\d+\n/);
    rmSync(join(home, 'config.json'));
    assert.match(topo('home').out, /settings +none/);
  }));

  it('says so when it cannot create the folder', () => withHome((home) => {
    mkdirSync(dirname(home), { recursive: true });
    writeFileSync(home, 'a file, not a folder');
    const result = topo('home', '--init');
    assert.equal(result.code, 1);
    assert.match(result.err, /could not create /);
  }));

  it('reads port and format from config.json, and refuses what it does not understand', () => withHome((home) => {
    mkdirSync(home, { recursive: true });
    const config = (text: string) => writeFileSync(join(home, 'config.json'), text);
    config('{"format":"dbml"}');
    const exported = topo('export', retail);
    assert.equal(exported.code, 0, exported.err);
    assert.match(exported.out, /^Table /m);
    assert.match(topo('export', retail, '--format', 'nope').err, /unknown format 'nope'/, 'a flag beats the setting');
    config('{"port":70000}');
    assert.match(topo('serve', retail).err, /'70000' is not a port number/);
    for (const [text, message] of [['{oops', /is not valid JSON/], ['[]', /must hold a JSON object/], ['null', /must hold a JSON object/], ['{"colour":1}', /unknown setting 'colour'/], ['{"port":"80"}', /port must be a whole number/], ['{"port":1.5}', /port must be a whole number/], ['{"format":3}', /format must be text/]] as const) {
      config(text);
      const result = topo('export', retail, '--format', 'dbml');
      assert.equal(result.code, 1, text);
      assert.match(result.err, message, text);
    }
    assert.equal(topo('check', retail).code, 0, 'check does not need the settings');
  }));

  it('serve with no workspace uses this folder, then your workspaces, then the examples, in the home folder', () => withHome((home) => {
    const empty = join(home, '..', 'empty');
    mkdirSync(empty, { recursive: true });
    process.chdir(empty);
    assert.equal(existsSync(home), false, 'nothing exists yet');
    const first = started('serve', '--port', '4390');
    assert.equal(first.code, 0, first.err);
    assert.ok(first.out.startsWith(`Serving ${join(home, 'workspaces')}\n`), 'a first run opens a new workspaces folder, so there is a page to make a workspace on');
    assert.match(first.out, new RegExp(`Made ${join(home, 'workspaces').replace(/[/\\]/g, '.')} for your workspaces`));
    assert.ok(existsSync(join(home, 'workspaces')));
    assert.deepEqual(readdirSync(home), ['workspaces'], 'nothing else is made in the home folder');
    rmSync(home, { recursive: true });
    mkdirSync(join(home, 'examples/one'), { recursive: true });
    writeFileSync(join(home, 'examples/one/workspace.topo'), 'workspace one "One"\n');
    const examples = started('serve', '--port', '4390').out;
    assert.ok(examples.startsWith(`Serving ${join(home, 'examples')}\n`));
    assert.doesNotMatch(examples, /New workspaces are saved in/, 'nothing new is made in the examples copy');
    assert.match(examples, /examples are a copy to look at/);
    mkdirSync(join(home, 'workspaces'), { recursive: true });
    const mine = started('serve', '--port', '4390').out;
    assert.ok(mine.startsWith(`Serving ${join(home, 'workspaces')}\n`), 'your own workspaces folder wins even when it is empty, so what you make is always found again');
    assert.match(mine, new RegExp(`New workspaces are saved in ${join(home, 'workspaces').replace(/[/\\]/g, '.')}`));
    assert.match(started('serve', join(home, 'workspaces'), '--port', '4390').out, /Serving /, 'an empty workspaces folder can be named');
    assert.match(started('serve', empty, '--port', '4390').err, /no workspace\.topo found/, 'any other empty folder is still an error');
    mkdirSync(join(home, 'workspaces/mine'), { recursive: true });
    writeFileSync(join(home, 'workspaces/mine/workspace.topo'), 'workspace mine "Mine"\n');
    assert.match(started('serve', '--port', '4390').out, /workspaces\n/);
    process.chdir(retail);
    assert.match(started('serve', '--port', '4390').out, /acme-retail\n/);
    process.chdir(join(home, 'workspaces'));
    assert.match(started('serve', '--port', '4390').out, /Serving .*workspaces\n/);
    assert.match(started('serve', '.', '--port', '4390').out, /Serving /);
  }));

  it('says what to do when the home folder cannot be made', () => withHome((home) => {
    writeFileSync(home, 'a file where the folder should be');
    const empty = join(home, '..', 'empty');
    mkdirSync(empty, { recursive: true });
    process.chdir(empty);
    const result = started('serve', '--port', '4390');
    assert.equal(result.code, 1);
    assert.match(result.err, /could not make .*workspaces/);
    assert.match(result.err, /topo home --init|name a folder/);
  }));

  it('is in the help', () => {
    assert.match(topo('--help').out, /topo home \[--init\]/);
  });
});

describe('topo uuid', () => {
  const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
  const write = (dir: string, text: string) => { writeFileSync(join(dir, 'workspace.topo'), text); return join(dir, 'workspace.topo'); };

  it('gives a workspace a new uuid in each way a workspace block can be written, and the workspace still checks clean', () => {
    for (const header of ['workspace shop "Shop" {\n  version "1"\n}\n', 'workspace shop "Shop" {}\n', 'workspace shop "Shop"\n', 'workspace shop "Shop" { version "1" }\n', 'workspace shop "Shop" {\n}\n']) {
      inTemp((dir) => {
        const file = write(dir, header + '\nperson buyer "Buyer"\n');
        const r = topo('uuid', dir);
        assert.equal(r.code, 0, header);
        const id = r.out.trim();
        assert.match(id, UUID);
        const text = readFileSync(file, 'utf8');
        assert.ok(text.includes(`uuid "${id}"`), header);
        assert.ok(text.includes('person buyer "Buyer"'), 'the rest of the file stays');
        assert.match(r.err, /Added a uuid/);
        const checked = topo('check', dir);
        assert.equal(checked.code, 0, header + checked.out);
      });
    }
  });

  it('never changes a uuid that is already there: it prints it and leaves the file alone', () => {
    inTemp((dir) => {
      const text = 'workspace shop "Shop" {\n  uuid "3F2B8C1E-5D4A-4E6B-9C7D-1A2B3C4D5E6F"\n}\n';
      const file = write(dir, text);
      const r = topo('uuid', dir);
      assert.equal(r.code, 0);
      assert.equal(r.out, '3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f\n');
      assert.match(r.err, /already/);
      assert.equal(readFileSync(file, 'utf8'), text);
    });
  });

  it('refuses, and leaves the file alone, when there is no workspace block, no workspace, or an error', () => {
    inTemp((dir) => {
      const text = 'person buyer "Buyer"\n';
      const file = write(dir, text);
      const r = topo('uuid', dir);
      assert.equal(r.code, 1);
      assert.match(r.err, /no workspace block/);
      assert.equal(readFileSync(file, 'utf8'), text);
    });
    inTemp((dir) => {
      const r = topo('uuid', dir);
      assert.equal(r.code, 1);
      assert.match(r.err, /no workspace/i);
    });
    inTemp((dir) => {
      const text = 'workspace shop "Shop" {\n  uuid "nope"\n}\n';
      const file = write(dir, text);
      const r = topo('uuid', dir);
      assert.equal(r.code, 1);
      assert.match(r.err, /topo check/);
      assert.equal(readFileSync(file, 'utf8'), text);
    });
  });
});

describe('topo check --against and the manifest', () => {
  const security = join(resolve(dirname(fileURLToPath(import.meta.url)), '../../../..'), 'examples/security-architecture');
  const exportTo = (ws: string, dir: string) => assert.equal(topo('export', ws, '--format', 'svg', '--out', dir).code, 0);
  const copyOf = (dir: string) => { const ws = join(dir, 'ws'); cpSync(security, ws, { recursive: true }); return ws; };

  it('counts the manifest as one of the files it compares, and passes when it is current', () => inTemp((dir) => {
    const out = join(dir, 'out');
    exportTo(security, out);
    const result = topo('check', security, '--against', out, '--format', 'svg');
    assert.equal(result.code, 0, result.out + result.err);
    const files = readdirSync(out).filter((f) => f.endsWith('.svg')).length;
    assert.match(result.out, new RegExp(`All ${files + 1} diagram files`));
  }));

  it('fails when the manifest is out of date, is not JSON, or lists a format that does not exist', () => inTemp((dir) => {
    const out = join(dir, 'out');
    exportTo(security, out);
    const path = join(out, 'manifest.json');
    const good = readFileSync(path, 'utf8');
    for (const bad of [good.replace('"topologue-manifest/1"', '"topologue-manifest/9"'), 'not json', JSON.stringify({ ...JSON.parse(good), formats: ['svg', 'visio'] }, null, 2) + '\n', '{"formats":"svg"}']) {
      writeFileSync(path, bad);
      const result = topo('check', security, '--against', out, '--format', 'svg');
      assert.equal(result.code, 1, bad);
      assert.match(result.out, /out of date: manifest\.json/);
    }
  }));

  it('fails when the source changed, because the manifest records its hash, and says so for the manifest too', () => inTemp((dir) => {
    const ws = copyOf(dir), out = join(dir, 'out');
    exportTo(ws, out);
    assert.equal(topo('check', ws, '--against', out, '--format', 'svg').code, 0);
    appendFileSync(join(ws, 'workspace.topo'), '\n// a comment changes the source but not the pictures\n');
    const result = topo('check', ws, '--against', out, '--format', 'svg');
    assert.equal(result.code, 1);
    assert.match(result.out, /out of date: manifest\.json/);
  }));

  it('still passes for a folder with no manifest, as exports from before it was added', () => inTemp((dir) => {
    const out = join(dir, 'out');
    exportTo(security, out);
    rmSync(join(out, 'manifest.json'));
    assert.equal(topo('check', security, '--against', out, '--format', 'svg').code, 0);
  }));
});

describe('topo export and the missing uuid', () => {
  const make = (dir: string, header: string) => { writeFileSync(join(dir, 'workspace.topo'), header + '\nperson buyer "Buyer"\n'); return dir; };

  it('suggests topo uuid when a workspace exported to a folder has none, and says nothing when it has one', () => inTemp((dir) => {
    mkdirSync(join(dir, 'a'));
    const ws = make(join(dir, 'a'), 'workspace shop "Shop"');
    const without = topo('export', ws, '--format', 'svg', '--out', join(dir, 'out1'));
    assert.equal(without.code, 0, without.err);
    assert.match(without.err, /topo uuid/);
    assert.equal(topo('uuid', ws).code, 0);
    const withIt = topo('export', ws, '--format', 'svg', '--out', join(dir, 'out2'));
    assert.doesNotMatch(withIt.err, /topo uuid/);
  }));

  it('does not suggest it when nothing is written to a folder', () => inTemp((dir) => {
    mkdirSync(join(dir, 'a'));
    make(join(dir, 'a'), 'workspace shop "Shop"');
    assert.doesNotMatch(topo('export', join(dir, 'a'), '--format', 'mermaid').err, /topo uuid/);
  }));
});

describe('topo scan', () => {
  const U1 = '3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f', U2 = '9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
  const tree = (dir: string, files: Record<string, string>) => {
    for (const [path, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), text); }
  };
  const ws = (id: string, uuid?: string) => `workspace ${id} "${id}"${uuid ? ` {\n  uuid "${uuid}"\n}` : ''}\n\nperson buyer "Buyer"\n`;

  it('lists each workspace with its uuid and export, and says what each is missing', () => inTemp((dir) => {
    tree(dir, { 'a/workspace.topo': ws('alpha', U1), 'b/workspace.topo': ws('beta'), 'c/workspace.topo': ws('gamma', U2),
      'node_modules/x/workspace.topo': ws('ignored'), '.hidden/workspace.topo': ws('hidden') });
    assert.equal(topo('export', join(dir, 'a'), '--format', 'svg', '--out', join(dir, 'a/out')).code, 0);
    assert.equal(topo('export', join(dir, 'c'), '--format', 'svg', '--out', join(dir, 'c/out')).code, 0);
    assert.equal(topo('export', join(dir, 'a'), '--format', 'svg', '--out', join(dir, 'a/second')).code, 0);
    appendFileSync(join(dir, 'c/workspace.topo'), '\nperson seller "Seller"\n');
    const r = topo('scan', dir);
    assert.equal(r.code, 0, r.err + r.out);
    assert.match(r.out, new RegExp(`^a  alpha  ${U1}\\n  export a/out: current\\n  export a/second: current`, 'm'));
    assert.match(r.out, /^b {2}beta {2}no uuid$/m);
    assert.match(r.out, /^warning: b: no uuid; run topo uuid b$/m);
    assert.match(r.out, /^warning: b: no export; run topo export b /m);
    assert.match(r.out, /^ {2}export c\/out: out of date$/m);
    assert.match(r.out, /^warning: c\/out: out of date; run topo export again$/m);
    assert.doesNotMatch(r.out, /ignored|hidden/);
    assert.match(r.out, /^3 workspaces, 0 errors, 3 warnings$/m);
    assert.equal(topo('scan', dir, '--strict').code, 1);
  }));

  it('fails on two workspaces with one uuid, and on a workspace with errors, and says what is not ours', () => inTemp((dir) => {
    tree(dir, { 'a/workspace.topo': ws('alpha', U1), 'copy/workspace.topo': ws('alpha', U1), 'bad/workspace.topo': ws('bad', U2) + 'nowhere -> gone "x"\n',
      'nb/workspace.topo': 'person lone "Lone"\n', 'w/manifest.json': '{}', 'v/manifest.json': '{"schema":"topologue-manifest/1"}', 'x/manifest.json': '{"schema":"other/1"}', 'y/manifest.json': 'not json', 'z/manifest.json': '{"schema":"topologue-manifest/1","source":{"root":"../nothing"}}' });
    const r = topo('scan', dir);
    assert.equal(r.code, 1);
    assert.match(r.out, new RegExp(`^error: the uuid ${U1} is in a and copy; a copied folder keeps it`, 'm'));
    assert.match(r.out, /^error: bad: the workspace has \d+ errors?; run topo check$/m);
    assert.match(r.out, /^warning: z\/manifest\.json: an export of a workspace that is not under here$/m);
    assert.match(r.out, /^nb {2}\(no id\) {2}no uuid$/m);
    assert.doesNotMatch(r.out, /[vwxy]\/manifest/);
  }));

  it('says it cannot tell whether an export is current when the workspace has errors', () => inTemp((dir) => {
    tree(dir, { 'a/workspace.topo': ws('alpha', U1) });
    assert.equal(topo('export', join(dir, 'a'), '--format', 'svg', '--out', join(dir, 'a/out')).code, 0);
    appendFileSync(join(dir, 'a/workspace.topo'), 'nowhere -> gone "x"\n');
    assert.match(topo('scan', dir).out, /^ {2}export a\/out: cannot tell$/m);
  }));

  it('works on an empty folder, and refuses a path that is not a folder', () => inTemp((dir) => {
    const r = topo('scan', dir);
    assert.equal(r.code, 0);
    assert.match(r.out, /^0 workspaces, 0 errors, 0 warnings$/m);
    assert.match(topo('scan', join(dir, 'nope')).err, /is not a folder/);
    writeFileSync(join(dir, 'f'), 'x');
    assert.match(topo('scan', join(dir, 'f')).err, /is not a folder/);
    tree(dir, { 'one/workspace.topo': ws('one', U1) });
    assert.match(topo('scan', dir).out, /^1 workspace, 0 errors, 1 warning$/m);
    assert.match(topo('scan', dir, '--strict').err, /--strict: 1 warning found/);
  }));

  it('names a workspace at the folder itself with a dot', () => inTemp((dir) => {
    tree(dir, { 'workspace.topo': ws('root', U1) });
    assert.match(topo('scan', dir).out, new RegExp(`^\\.  root  ${U1}$`, 'm'));
  }));

  it('counts one error as one error', () => inTemp((dir) => {
    tree(dir, { 'c/workspace.topo': ws('c', U1) + 'buyer -> gone "x"\n' });
    const r = topo('scan', dir);
    assert.equal(r.code, 1);
    assert.match(r.out, /^1 workspace, 1 error, 1 warning$/m);
    assert.match(r.err, /1 error found/);
  }));
});
