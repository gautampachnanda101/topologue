import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  allViews, computeView, formatDiagnostic, LineIndex, loadSources, memoryFileSystem, nodeFileSystem, unifiedDiff, Vocabulary,
} from '../index.js';
import { loadContract } from '../contracts.js';
import { expandGlob } from '../fs.js';
import { parentPath } from '../model.js';

describe('line positions and messages', () => {
  const index = new LineIndex('one\ntwo\nthree');

  it('converts between offsets and lines', () => {
    assert.deepEqual(index.position(5), { line: 2, column: 2 });
    assert.equal(index.lineCount, 3);
    assert.equal(index.startOfLine(5), 4);
    assert.equal(index.endOfLine(5), 8);
    assert.equal(index.endOfLine(9), 13);
    assert.equal(index.lineStart(99), 8);
  });

  it('formats a diagnostic with or without the source text', () => {
    const d = { severity: 'error' as const, code: 'x', message: 'bad', file: '/f', span: { start: 4, end: 5 } };
    assert.equal(formatDiagnostic(d), '/f error [x] bad');
    assert.equal(formatDiagnostic(d, index.text), '/f:2:1 error [x] bad');
  });
});

describe('unified diff', () => {
  const file = Array.from({ length: 30 }, (_, i) => `line ${i}`).join('\n');

  it('is empty for identical texts', () => assert.equal(unifiedDiff(file, file, 'a'), ''));

  it('writes separate hunks for distant changes and joins near ones', () => {
    const far = file.replace('line 2\n', 'two\n').replace('line 25\n', 'x\n');
    assert.equal(unifiedDiff(file, far, 'a').match(/^@@/gm)!.length, 2);
    const near = file.replace('line 2\n', 'two\n').replace('line 5\n', 'five\n');
    assert.equal(unifiedDiff(file, near, 'a', 'b').match(/^@@/gm)!.length, 1);
  });

  it('numbers hunks that only add or only remove', () => {
    assert.match(unifiedDiff('', 'new', 'a', 'a', 0), /@@ -1,1 \+1,1 @@/);
    assert.match(unifiedDiff('a\nb', 'a\nnew\nb', 'f', 'f', 0), /@@ -1,0 \+2,1 @@/);
    assert.match(unifiedDiff('a\nold\nb', 'a\nb', 'f', 'f', 0), /@@ -2,1 \+1,0 @@/);
    assert.match(unifiedDiff('a\nb\nc', 'a\nb', 'f'), /^-c$/m);
  });
});

describe('file systems', () => {
  const fs = memoryFileSystem({ '/w/a.topo': '', '/w/s/b.topo': '', '/w/s/deep/c.topo': '', '/w/.git/x.topo': '', '/w/node_modules/y.topo': '', '/o/d.topo': '' });

  it('expands names, stars, double stars and parents', () => {
    assert.deepEqual(expandGlob(fs, '/w', 'a.topo'), ['/w/a.topo']);
    assert.deepEqual(expandGlob(fs, '/w', 's'), []);
    assert.deepEqual(expandGlob(fs, '/w', './**/*.topo'), ['/w/a.topo', '/w/s/b.topo', '/w/s/deep/c.topo']);
    assert.deepEqual(expandGlob(fs, '/w', '../o/?.topo'), ['/o/d.topo']);
    assert.deepEqual(expandGlob(fs, '/w', 's/deep/*'), ['/w/s/deep/c.topo']);
    assert.deepEqual(expandGlob(fs, '/w', 'a.topo/*'), []);
    assert.deepEqual(expandGlob(fs, '/w', '**/a.topo/**'), ['/w/a.topo']);
    assert.deepEqual(expandGlob(fs, '/w', '*/deep'), []);
  });

  it('behaves like a disk', () => {
    assert.throws(() => fs.readFile('/nope'), /ENOENT/);
    assert.equal(fs.relative('/w', '/w/s/b.topo'), 's/b.topo');
    assert.equal(fs.dirname('/w/s'), '/w');
  });

  it('reads the real disk', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-fs-'));
    try {
      writeFileSync(join(dir, 'f'), 'hi');
      assert.equal(nodeFileSystem.readFile(join(dir, 'f')), 'hi');
      assert.deepEqual(nodeFileSystem.readdir(dir), ['f']);
      assert.equal(nodeFileSystem.isDirectory(join(dir, 'none')), false);
      assert.equal(nodeFileSystem.relative(dir, join(dir, 'f')), 'f');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('contracts', () => {
  const read = (format: 'openapi' | 'asyncapi' | 'jsonschema', body: string) =>
    loadContract(memoryFileSystem({ '/c': body }), format, './c', '/c');

  it('lists the members of each format', () => {
    assert.deepEqual(read('openapi', 'info: {title: T, version: "2"}\npaths:\n  /a:\n    summary: s\n    get: {operationId: getA}\ndefinitions: {Old: {}}\nwebhooks: {ping: {}}\ncomponents: {schemas: {S: {}}}\n').info.members,
      ['GET /a', 'Old', 'S', 'getA', 'webhook ping']);
    assert.deepEqual(read('asyncapi', 'channels: {c: {address: a.b, messages: {M: {}}}}\noperations: {send: {}}\ncomponents: {messages: {N: {}}, schemas: {S: {}}}\n').info.members,
      ['M', 'N', 'S', 'a.b', 'c', 'send']);
    assert.deepEqual(read('jsonschema', 'title: Root\n$defs: {A: {}}\ndefinitions: {B: {}}\n').info.members, ['A', 'B', 'Root']);
    assert.deepEqual(read('jsonschema', '[1]\n').info.members, []);
  });

  it('explains a missing or broken file', () => {
    assert.match(loadContract(memoryFileSystem({}), 'openapi', './x', '/x').error!, /not found/);
    assert.match(read('openapi', 'a: [\n').error!, /Could not parse/);
  });
});

describe('vocabulary', () => {
  it('can be extended without losing what was added before', () => {
    const first = new Vocabulary([{ kind: 'one', group: 'software' }]);
    first.add({ kind: 'two', group: 'software' });
    const second = first.extend([{ kind: 'three', group: 'software' }]);
    for (const kind of ['one', 'two', 'three', 'system']) assert.ok(second.isElementKind(kind), kind);
    assert.equal(second.info('three')!.group, 'software');
    assert.equal(second.all().filter((k) => k.kind === 'system').length, 1);
  });
});

describe('views and paths', () => {
  it('splits paths outside quotes', () => {
    assert.equal(parentPath('a.b."c.d"'), 'a.b');
    assert.equal(parentPath('a'), '');
  });

  it('copes with unknown ends, wildcard filters and name clashes', () => {
    const model = loadSources({ '/w/workspace.topo': 'system s {\n  container a\n  flow f {\n    s.a -> t "go"\n  }\n}\nsystem t\ns.a -> t\nview f {\n  type landscape\n  exclude kind == person\n}\nview h {\n}\n' }, '/w/workspace.topo');
    const ids = allViews(model).map((v) => v.id);
    assert.deepEqual(ids, ['f', 'h', 'container-s', 'dynamic-s.f']);
    assert.equal(allViews(model)[1]!.type, 'container');
    model.relationships.push({ ...model.relationships[0]!, target: 'ghost' });
    assert.equal(computeView(model, { type: 'landscape' }).edges.length, 1);
    assert.equal(computeView(model, { type: 'container', scope: 'gone' }).edges.length >= 0, true);
  });
});

describe('what saved views leave out', () => {
  const views = (source: string, extra: Record<string, string> = {}) => allViews(loadSources({ '/w/workspace.topo': source, ...extra }, '/w/workspace.topo')).map((v) => v.id);

  it('still draws the containers of a system and the components of a container', () => {
    const ids = views('system s {\n  container a {\n    component k\n  }\n  datastore d\n}\nview l {\n  type landscape\n}\n');
    assert.deepEqual(ids, ['l', 'container-s', 'component-s.a']);
    const container = allViews(loadSources({ '/w/workspace.topo': 'system s {\n  container a\n  datastore d\n}\nview l {\n  type landscape\n}\n' }, '/w/workspace.topo')).find((v) => v.id === 'container-s')!;
    assert.deepEqual(container.elements.map((e) => e.path), ['s.a', 's.d']);
  });

  it('leaves out what a saved view already covers, and what has nothing inside', () => {
    assert.deepEqual(views('system s {\n  container a {\n    component k\n  }\n}\nsystem t\nview mine {\n  type container\n  scope s\n}\nview parts {\n  type component\n  scope s.a\n}\n'), ['mine', 'parts']);
    assert.deepEqual(views('system t\nview l {\n  type landscape\n}\n'), ['l']);
    assert.deepEqual(views('system s {\n  container a\n}\nview l {\n  type landscape\n}\n').includes('component-s.a'), false);
  });

  it('does not draw imported systems for the importer', () => {
    const ids = views('workspace w {\n  import lib from "./lib"\n}\nview l {\n  type landscape\n}\n', { '/w/lib/workspace.topo': 'system ledger {\n  container db\n}\n' });
    assert.deepEqual(ids, ['l']);
  });
});

describe('view computation', () => {
  const model = loadSources({ '/w/workspace.topo': 'system s "S" {\n  container a {\n    component k\n  }\n  container b\n}\nsystem t {\n  container c\n}\nperson p\ns.a.k -> s.b\ns.b -> t.c\np -> s.a\np -> s.a\ns.a -> s.b "one"\ns.a -> s.b "two"\nview scoped "Scoped" {\n  scope s\n  include kind == container\n  exclude technology == "x"\n}\n' }, '/w/workspace.topo');

  it('lifts hidden ends, merges parallel edges and filters', () => {
    assert.deepEqual(allViews(model)[0]!.elements.map((e) => e.path), ['s.a', 's.b']);
    const context = computeView(model, { type: 'context', scope: 's' });
    assert.ok(context.elements.some((e) => e.path === 't'));
    const components = computeView(model, { type: 'component', scope: 's.a' });
    assert.ok(components.elements.some((e) => e.path === 's.a.k'));
    model.relationships.push({ ...model.relationships[0]!, source: 'ghost', target: 's.b' }, { ...model.relationships[0]!, source: 's.a', target: '' });
    assert.ok(computeView(model, { type: 'container', scope: 's' }).edges.length);
    assert.ok(computeView(model, { type: 'deployment' }));
  });
});

describe('view diagnostics', () => {
  const codes = (body: string) => loadSources({ '/w/workspace.topo': `system s {\n  owner t\n  container c\n}\nteam t\nview v {\n${body}\n}\n` }, '/w/workspace.topo').diagnostics.map((d) => d.code);

  it('rejects a view type that does not exist', () => {
    assert.deepEqual(codes('  type nonsense\n  scope s'), ['invalid-view-type']);
    assert.deepEqual(codes('  type\n  scope s'), ['invalid-view-type']);
  });

  it('warns when a view that needs a scope has none, because it draws nothing', () => {
    for (const type of ['context', 'container', 'component', 'dynamic']) assert.deepEqual(codes(`  type ${type}`), ['view-without-scope'], type);
    assert.deepEqual(codes(''), ['view-without-scope']);
    for (const type of ['landscape', 'deployment']) assert.deepEqual(codes(`  type ${type}`), [], type);
  });
});

describe('edges to things that are not software', () => {
  it('leaves an edge out of a landscape when its end is neither a person, a system nor part of one', () => {
    const model = loadSources({ '/w/workspace.topo': 'team t\nsystem s {\n  owner t\n}\ns -> t\nt -> s\n' }, '/w/workspace.topo');
    const landscape = allViews(model).find((v) => v.type === 'landscape')!;
    assert.deepEqual(landscape.elements.map((e) => e.path), ['s']);
    assert.deepEqual(landscape.edges, []);
  });
});
