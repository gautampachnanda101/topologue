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
    assert.equal(res.body.files.length, 2, 'the text, and the file of places');
    assert.deepEqual(res.body.files[0], { file: 'workspace.topo', text: GOOD, saved: GOOD, dirty: false, changedOnDisk: false });
    assert.equal(typeof res.body.version, 'string');
  }));

  it('leaves out files that belong to another workspace and cannot be changed here', () => {
    const parent = mkdtempSync(join(tmpdir(), 'topo-source-'));
    try {
      mkdirSync(join(parent, 'shop'));
      mkdirSync(join(parent, 'pay'));
      writeFileSync(join(parent, 'pay', 'workspace.topo'), 'system ledger "Ledger"\n');
      writeFileSync(join(parent, 'shop', 'workspace.topo'), 'import pay from "../pay"\n' + GOOD);
      assert.deepEqual(api(join(parent, 'shop')).get('/api/source').body.files.map((f: { file: string }) => f.file), ['workspace.topo', 'topo.layout.json']);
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

describe('cards that write text', () => {
  const connect = { op: 'addRelationship', source: 'user', target: 'app', label: 'asks' };
  it('shows exactly what a card would write, without keeping it', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const res = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addElement', kind: 'person', id: 'admin', title: 'Admin' }], dry: true });
    assert.equal(res.status, 200);
    assert.match(res.body.diff, /\+person admin "Admin"/);
    assert.equal(s.get('/api/source').body.files[0].dirty, false);
  }));

  it('writes the same text into the draft, in the same place, and says which line to show', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const op = { ops: [{ op: 'addElement', kind: 'person', id: 'admin', title: 'Admin' }] };
    const shown = s.call('POST', '/api/draft/ops', { ...op, dry: true }).body;
    const res = s.call('POST', '/api/draft/ops', op);
    assert.equal(res.status, 200);
    assert.equal(res.body.diff, shown.diff);
    assert.equal(res.body.files[0].file, 'workspace.topo');
    assert.equal(res.body.files[0].text, s.get('/api/source').body.files[0].text);
    assert.match(res.body.files[0].text, /person admin "Admin"/);
    assert.equal(res.body.files[0].line, res.body.files[0].text.split('\n').findIndex((l: string) => l.startsWith('person admin')) + 1);
    assert.equal(readFileSync(join(dir, 'workspace.topo'), 'utf8'), GOOD);
  }));

  it('lets a connection go to a box added in the same step', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const ops = [{ op: 'addElement', kind: 'person', id: 'admin', title: 'Admin' }, { op: 'addRelationship', source: 'admin', target: 'app', label: 'runs' }];
    const res = s.call('POST', '/api/draft/ops', { ops });
    assert.equal(res.status, 200);
    assert.match(res.body.files[0].text, /person admin "Admin"/);
    assert.match(res.body.files[0].text, /admin -> app "runs"/);
    const bad = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addRelationship', source: 'ghost', target: 'app' }, { op: 'addElement', kind: 'person', id: 'late', title: 'Late' }] });
    assert.equal(bad.status, 422);
    assert.match(bad.body.errors[0], /ghost/);
  }));

  it('keeps the landscape when the first diagram is added, by writing it down as well', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const res = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addView', id: 'inner', type: 'container', scope: 'app', title: 'Inside' }] });
    assert.equal(res.status, 200);
    assert.match(res.body.files[0].text, /view landscape "System landscape" \{\n  type landscape/);
    assert.match(res.body.files[0].text, /view inner "Inside"/);
    const again = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addView', id: 'more', type: 'context', scope: 'app' }] });
    assert.doesNotMatch(again.body.files[0].text.replace(/view landscape[^}]*\}/, ''), /view landscape/);
  }));

  it('builds on the text already typed, not on the saved file', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + 'person boss "Boss"\n');
    const res = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addRelationship', source: 'boss', target: 'app', label: 'runs' }] });
    assert.equal(res.status, 200);
    assert.match(res.body.files[0].text, /person boss "Boss"/);
    assert.match(res.body.files[0].text, /boss -> app "runs"/);
  }));

  it('refuses what cannot be written, saying why', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const self = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addRelationship', source: 'app', target: 'app' }] });
    assert.equal(self.status, 422);
    assert.ok(self.body.errors.length > 0);
    assert.match(self.body.errors[0], /itself/);
    const again = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addRelationship', source: 'user', target: 'app', label: 'uses' }] });
    assert.match(again.body.errors[0], /already connects/);
    const asked = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addRelationship', source: 'app', target: 'app' }], dry: true });
    assert.equal(asked.status, 200, 'a dry run only answers, so a refusal is not a failed request');
    assert.match(asked.body.errors[0], /itself/);
    assert.equal(s.call('POST', '/api/draft/ops', { ops: [{ op: 'nothing' }] }).status, 400);
    assert.equal(s.call('POST', '/api/draft/ops', { ops: [{ op: 'setTitle', element: 'app', title: 'App' }] }).status, 422, 'nothing changes');
  }));

  it('waits while the text has a mistake in it', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + 'buyer -> app\n');
    const res = s.call('POST', '/api/draft/ops', { ops: [connect] });
    assert.equal(res.status, 422);
    assert.match(res.body.errors[0], /Fix the problems/);
  }));

  it('needs the token and JSON like every other change', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    assert.equal(s.call('POST', '/api/draft/ops', { ops: [connect] }, { 'x-topologue-token': 'nope' }).status, 403);
    assert.equal(s.call('POST', '/api/draft/ops', { dry: true }).status, 400);
  }));
});

describe('the page while the text has a mistake', () => {
  it('keeps drawing the last text that worked, and carries the diagram data the editor needs', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD.replace('"App"', '"Shop"'));
    s.draft('workspace.topo', GOOD.replace('"App"', '"Shop"') + 'buyer -> app\n');
    const page = s.get('/').text;
    assert.match(page, /Shop/);
    assert.doesNotMatch(page, /This workspace has errors/);
    const data = JSON.parse(/<script type="application\/json" id="topo-data">(.*?)<\/script>/s.exec(page)![1]!.replace(/\\u003c/g, '<'));
    assert.deepEqual(data.views.map((v: { id: string; type: string }) => [v.id, v.type]), [['landscape', 'landscape'], ['context-app', 'context'], ['container-app', 'container']]);
    assert.ok(data.elements.some((e: { path: string; kind: string }) => e.path === 'app' && e.kind === 'system'));
    assert.deepEqual(data.drafts, ['workspace.topo']);
    assert.ok(data.views.every((v: { empty: boolean }) => typeof v.empty === 'boolean'));
    assert.ok(Array.isArray(data.kinds) && data.kinds.includes('system'));
  }));

  it('falls back to the saved files when the very first thing typed was a mistake', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + 'buyer -> app\n');
    const page = s.get('/').text;
    assert.match(page, /App/);
    assert.doesNotMatch(page, /This workspace has errors/);
  }));

  it('still says so when the saved files themselves have errors', withWorkspace('buyer -> app\n', (dir) => {
    assert.match(api(dir).get('/').text, /This workspace has errors/);
  }));

  it('follows the draft when the text is fine', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD.replace('"App"', '"Shop"'));
    assert.match(s.get('/').text, /Shop/);
  }));
});

describe('the less usual ways the text is edited', () => {
  const several = (test: (dir: string) => void) => () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-source-'));
    try { cpSync(join(repo, 'examples'), dir, { recursive: true }); test(join(dir, 'acme-retail')); } finally { rmSync(dir, { recursive: true, force: true }); }
  };

  it('reads the files nobody has changed from disk while another one is a draft, also across several cards', several((dir) => {
    const s = api(dir);
    const text = readFileSync(join(dir, 'workspace.topo'), 'utf8');
    assert.equal(s.draft('workspace.topo', text + '\n// a note\n').body.dirty, true);
    const two = s.call('POST', '/api/draft/ops', { ops: [{ op: 'addElement', kind: 'person', id: 'first', title: 'First' }, { op: 'addElement', kind: 'person', id: 'second', title: 'Second' }] });
    assert.equal(two.status, 200);
    assert.ok(two.body.diff.includes('first') && two.body.diff.includes('second'));
  }));

  it('says what stays behind when a box is removed that other files use, and still removes it', several((dir) => {
    const res = api(dir).call('POST', '/api/draft/ops', { ops: [{ op: 'removeElement', element: 'shop' }] });
    assert.equal(res.status, 200);
    assert.match(res.body.warnings[0], /reference\(s\) to 'shop' remain/);
  }));

  it('keeps answering when a file with unsaved text has gone from disk, and still shows the text that is being kept', several((dir) => {
    const s = api(dir);
    s.draft('governance.topo', readFileSync(join(dir, 'governance.topo'), 'utf8') + '\n// more\n');
    rmSync(join(dir, 'governance.topo'));
    const res = s.get('/api/source');
    assert.equal(res.status, 200);
    assert.equal(typeof res.body.version, 'string');
    const file = res.body.files.find((f: { file: string }) => f.file === 'governance.topo');
    assert.equal(file.saved, '');
    assert.equal(file.dirty, true);
  }));

  it('does not let the old save run while text is being edited', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + '// more\n');
    const res = s.call('POST', '/api/save', { ops: [] });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Save or discard/);
  }));

  it('asks for JSON when a request says nothing about what it sends, and for an object when it sends something else', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    assert.equal(s.call('POST', '/api/draft', { file: 'workspace.topo', text: GOOD }, { 'content-type': undefined as unknown as string }).status, 415);
    const list = s.call('POST', '/api/draft', '[1, 2]');
    assert.equal(list.status, 400);
    assert.match(list.body.error, /JSON object/);
  }));

  it('works when it was given the workspace file itself rather than its folder', withWorkspace(GOOD, (dir) => {
    const s = api(join(dir, 'workspace.topo'));
    assert.deepEqual(s.get('/api/source').body.files.map((f: { file: string }) => f.file), ['workspace.topo', 'topo.layout.json']);
  }));

  it('points a problem in a layout file that is not JSON at the place where it stops making sense', withWorkspace(GOOD, (dir) => {
    writeFileSync(join(dir, 'topo.layout.json'), '{bad');
    const res = api(dir).draft('workspace.topo', GOOD + '// more\n');
    const layout = res.body.problems.find((p: { message: string }) => /not valid JSON/.test(p.message));
    assert.deepEqual([layout.line, layout.column], [1, 2], 'where the JSON stops making sense');
  }));

  it('counts the problems in words: one, then two', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('workspace.topo', GOOD + 'a -> b\n');
    assert.match(s.call('POST', '/api/draft/save', {}).body.error, /Fix 2 problems first/);
    s.draft('workspace.topo', GOOD + 'user -> nobody\n');
    assert.match(s.call('POST', '/api/draft/save', {}).body.error, /Fix 1 problem first/);
  }));

  it('refuses a second connection with no text between the same two boxes', withWorkspace('workspace w "W"\n\nperson user "User"\n\nsystem app "App"\n\nuser -> app\n', (dir) => {
    const res = api(dir).call('POST', '/api/draft/ops', { ops: [{ op: 'addRelationship', source: 'user', target: 'app' }] });
    assert.equal(res.status, 422);
    assert.match(res.body.errors[0], /already connects/);
  }));
});

describe('the positions file as one more file of the text', () => {
  const where = (x: number, y: number) => `{\n  "version": 1,\n  "views": {\n    "landscape": {\n      "app": { "x": ${x}, "y": ${y} }\n    }\n  }\n}\n`;

  it('is listed last, with a starter text when it does not exist yet, and is not a draft until it is changed', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const files = s.get('/api/source').body.files as { file: string; text: string; dirty: boolean }[];
    assert.deepEqual(files.map((f) => f.file), ['workspace.topo', 'topo.layout.json']);
    assert.match(files[1]!.text, /"version": 1/);
    assert.equal(files[1]!.dirty, false);
    const same = s.draft('topo.layout.json', files[1]!.text);
    assert.equal(same.body.dirty, false);
    assert.equal(existsSync(join(dir, 'topo.layout.json')), false, 'nothing written by looking');
  }));

  it('moves the picture while it is typed, and writes the file when it is saved, and the save can be undone', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    const typed = s.draft('topo.layout.json', where(600, 300));
    assert.equal(typed.body.ok, true);
    assert.equal(typed.body.dirty, true);
    assert.match(s.get('/').text, /<rect x="632" y="380"/);
    assert.equal(existsSync(join(dir, 'topo.layout.json')), false, 'not written until saved');
    assert.equal(s.call('POST', '/api/draft/save', {}).status, 200);
    assert.equal(readFileSync(join(dir, 'topo.layout.json'), 'utf8'), where(600, 300));
    assert.equal(s.call('POST', '/api/undo', {}).status, 200);
    assert.equal(existsSync(join(dir, 'topo.layout.json')), false);
  }));

  it('points at the mistake in the JSON, refuses to save it, and keeps drawing the last good picture', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('topo.layout.json', where(600, 300));
    const bad = s.draft('topo.layout.json', where(600, 300).replace('"y": 300', '"y": '));
    assert.equal(bad.body.ok, false);
    const mistake = bad.body.problems.find((p: { code: string }) => p.code === 'layout-file');
    assert.equal(mistake.severity, 'error');
    assert.equal(mistake.file, 'topo.layout.json');
    assert.equal(mistake.line, 5, 'the line with the mistake');
    assert.equal(s.call('POST', '/api/draft/save', {}).status, 422);
    assert.match(s.get('/').text, /<rect x="632" y="380"/, 'the last text that worked is still drawn');
    assert.equal(existsSync(join(dir, 'topo.layout.json')), false);
  }));

  it('points at the box or the diagram that cannot be used', withWorkspace(GOOD, (dir) => {
    const res = api(dir).draft('topo.layout.json', '{\n  "version": 1,\n  "views": {\n    "landscape": {\n      "app": { "x": "far", "y": 3 }\n    }\n  }\n}\n');
    const p = res.body.problems.find((q: { code: string }) => q.code === 'layout-file');
    assert.equal(p.line, 5);
    assert.equal(p.column, 7);
    assert.equal(res.body.ok, false);
  }));

  it('keeps a drag from writing over positions that are being typed', withWorkspace(GOOD, (dir) => {
    const s = api(dir);
    s.draft('topo.layout.json', where(10, 10));
    const res = s.call('POST', '/api/layout', { view: 'landscape', moves: { app: { x: 5, y: 5 } } });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /Save or discard/);
  }));
});
