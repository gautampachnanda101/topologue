/** The text of a workspace, edited in the page: a draft that is kept on the server until it is saved or thrown away. */
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createHandler, type Req } from '../serve.js';

process.env.TOPO_HOME = '/nonexistent/topo-home';
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const PORT = 4322;
const TOKEN = 'secret-token';

const GOOD = 'workspace w "W"\n\nperson user "User"\n\nsystem app "App"\n\nuser -> app "uses"\n';
const withWorkspace = (source: string, test: (dir: string) => void) => () => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-source-'));
  try {
    writeFileSync(join(dir, 'workspace.topo'), source);
    test(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const api = (workspace: string) => {
  const handle = createHandler({ workspace, token: TOKEN, port: PORT });
  const call = (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = handle({
      method, url, body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
      headers: { host: `127.0.0.1:${PORT}`, 'content-type': 'application/json', 'x-topologue-token': TOKEN, ...headers },
    } satisfies Req);
    return { status: res.status, type: res.type, text: res.body, body: res.type.startsWith('application/json') ? JSON.parse(res.body) as Record<string, any> : {} as Record<string, any> };
  };
  return { call, get: (url: string) => call('GET', url), draft: (file: string, text: string) => call('POST', '/api/draft', { file, text }) };
};

describe('reading the text of a workspace', () => {
  it('lists the files that can be edited, with their text, and says nothing is changed yet', withWorkspace(GOOD, (dir) => {
    const res = api(dir).get('/api/source');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.files, [{ file: 'workspace.topo', text: GOOD, saved: GOOD, dirty: false, changedOnDisk: false }]);
    assert.equal(typeof res.body.version, 'string');
  }));

  it('leaves out files that belong to another workspace and cannot be changed here', () => {
    const parent = mkdtempSync(join(tmpdir(), 'topo-source-'));
    try {
      mkdirSync(join(parent, 'shop'));
      mkdirSync(join(parent, 'pay'));
      writeFileSync(join(parent, 'pay', 'workspace.topo'), 'system ledger "Ledger"\n');
      writeFileSync(join(parent, 'shop', 'workspace.topo'), 'import pay from "../pay"\n' + GOOD);
      assert.deepEqual(api(join(parent, 'shop')).get('/api/source').body.files.map((f: { file: string }) => f.file), ['workspace.topo']);
    } finally { rmSync(parent, { recursive: true, force: true }); }
  });

  it('lists every file of a workspace that has several', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-source-'));
    try {
      cpSync(join(repo, 'examples', 'acme-retail'), dir, { recursive: true });
      const names = api(dir).get('/api/source').body.files.map((f: { file: string }) => f.file);
      assert.ok(names.includes('workspace.topo'));
      assert.ok(names.length > 1, 'more than one file');
      assert.ok(names.every((n: string) => !n.startsWith('/') && !n.includes('..')), 'names are relative to the workspace');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('keeping a draft while someone types', () => {
  it('keeps the text on the server, writes nothing, and says what is wrong with it', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const before = s.get('/api/version').body.version;
    const res = s.draft('workspace.topo', GOOD.replace('"App"', '"Shop"'));
    assert.equal(res.status, 200);
    assert.deepEqual({ ok: res.body.ok, dirty: res.body.dirty, errors: res.body.problems.filter((p: { severity: string }) => p.severity === 'error') }, { ok: true, dirty: true, errors: [] });
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), GOOD, 'the file is as it was');
    const read = s.get('/api/source').body.files[0];
    assert.equal(read.text.includes('"Shop"'), true);
    assert.equal(read.saved, GOOD);
    assert.equal(read.dirty, true);
    assert.notEqual(s.get('/api/version').body.version, before, 'the page follows the draft');
  }));

  it('reports a mistake with its line and column, and still keeps the draft', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const res = s.draft('workspace.topo', GOOD + 'buyer -> app "pays"\n');
    assert.equal(res.body.ok, false);
    const problem = res.body.problems.find((p: { severity: string }) => p.severity === 'error');
    assert.equal(problem.severity, 'error');
    assert.equal(problem.code, 'unresolved-reference');
    assert.equal(problem.file, 'workspace.topo');
    assert.equal(problem.line, 8);
    assert.equal(problem.column, 1);
    assert.equal(problem.endColumn, 6);
    assert.match(problem.message, /buyer/);
    assert.equal(s.get('/api/source').body.files[0].dirty, true);
  }));

  it('says which line a repeated name points back to', withWorkspace('person user "User"\nperson user "Again"\n', (dir) => {
    const res = api(dir).draft('workspace.topo', 'person user "User"\nperson user "Again"\n');
    const [problem] = res.body.problems;
    assert.equal(problem.line, 2);
    assert.deepEqual(problem.related, [{ file: 'workspace.topo', line: 1, message: problem.related[0].message }]);
  }));

  it('is no longer a draft when the text goes back to what is saved', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + '// x\n');
    const back = s.draft('workspace.topo', GOOD);
    assert.equal(back.body.dirty, false);
    assert.equal(s.get('/api/source').body.files[0].dirty, false);
  }));

  it('throws a draft away on request', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + '// x\n');
    const res = s.call('POST', '/api/draft/discard', {});
    assert.equal(res.status, 200);
    assert.equal(s.get('/api/source').body.files[0].dirty, false);
    assert.equal(s.get('/api/source').body.files[0].text, GOOD);
  }));

  it('refuses a file that is not part of the workspace, and a request that is not well formed', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    assert.equal(s.draft('../elsewhere.topo', 'x').status, 400);
    assert.equal(s.draft('/etc/passwd', 'x').status, 400);
    assert.equal(s.draft('notes.txt', 'x').status, 400);
    assert.equal(s.draft('missing.topo', 'x').status, 400);
    assert.equal(s.call('POST', '/api/draft', { file: 'workspace.topo' }).status, 400);
    assert.equal(s.call('POST', '/api/draft', { text: 'x' }).status, 400);
    assert.equal(s.call('POST', '/api/draft', 'not json').status, 400);
    assert.equal(s.call('POST', '/api/draft', { file: 'workspace.topo', text: 'x'.repeat(70000) }).status, 413);
    assert.equal(s.call('POST', '/api/draft', { file: 'workspace.topo', text: GOOD }, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(s.call('POST', '/api/draft', { file: 'workspace.topo', text: GOOD }, { 'content-type': 'text/plain' }).status, 415);
    assert.equal(existsSync(join(dir, 'notes.txt')), false);
  }));
});

describe('saving a draft', () => {
  it('writes the file, forgets the draft, and can be undone like any other save', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const text = GOOD.replace('"App"', '"Shop"');
    s.draft('workspace.topo', text);
    const res = s.call('POST', '/api/draft/save', {});
    assert.equal(res.status, 200);
    assert.deepEqual(res.body.saved, ['workspace.topo']);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), text);
    assert.equal(s.get('/api/source').body.files[0].dirty, false);
    assert.equal(s.call('POST', '/api/undo', {}).status, 200);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), GOOD);
    assert.equal(s.call('POST', '/api/redo', {}).status, 200);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), text);
  }));

  it('refuses to save text with a mistake in it, and keeps the draft so it can be fixed', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + 'buyer -> app "pays"\n');
    const res = s.call('POST', '/api/draft/save', {});
    assert.equal(res.status, 422);
    assert.match(res.body.error, /1 problem/);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), GOOD);
    assert.equal(s.get('/api/source').body.files[0].dirty, true);
  }));

  it('has nothing to save when nothing was changed', withWorkspace(GOOD, (dir) => {
    const res = api(dir).call('POST', '/api/draft/save', {});
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Nothing to save/);
  }));

  it('does not write over a file that someone else changed, unless told to', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD.replace('"App"', '"Shop"'));
    const theirs = GOOD + '// edited elsewhere\n';
    writeFileSync(join(dir, 'workspace.topo'), theirs);
    assert.equal(s.get('/api/source').body.files[0].changedOnDisk, true);
    const refused = s.call('POST', '/api/draft/save', {});
    assert.equal(refused.status, 409);
    assert.match(refused.body.error, /changed on disk/);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), theirs);
    const forced = s.call('POST', '/api/draft/save', { force: true });
    assert.equal(forced.status, 200);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8').includes('"Shop"'), true);
  }));

  it('lets the draft be dropped in favour of the file someone else changed', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD.replace('"App"', '"Shop"'));
    writeFileSync(join(dir, 'workspace.topo'), GOOD + '// theirs\n');
    s.call('POST', '/api/draft/discard', {});
    assert.equal(s.get('/api/source').body.files[0].text.endsWith('// theirs\n'), true);
  }));

  it('needs the token and JSON, like every other change', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + '// x\n');
    assert.equal(s.call('POST', '/api/draft/save', {}, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(s.call('POST', '/api/draft/discard', {}, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(s.call('POST', '/api/draft/save', 'not json').status, 400);
    assert.equal(s.call('POST', '/api/draft/save', {}, { 'content-type': 'text/plain' }).status, 415);
    assert.equal(s.call('POST', '/api/draft/save', { force: 'yes' }).status, 400);
  }));
});
