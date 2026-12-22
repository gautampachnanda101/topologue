import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { request, type Server } from 'node:http';
import { createServer as listen } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
import { loadWorkspace } from '@topologue/core';
import { run } from '../index.js';
import { JS, NEW_WS_JS } from '../ui.js';
import { MAX_BODY, createHandler, insertBefore, newWorkspaceSource, parseOps, workspaceTitle, workspacesIn, type Req } from '../serve.js';

// No test reads or writes the real home folder of whoever runs them.
process.env.TOPO_HOME = '/nonexistent/topo-home';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const PORT = 4321;
const TOKEN = 'secret-token';

/** A scratch copy of the examples, so saving never touches the real ones. */
const withExamples = (test: (retail: string, dir: string) => void | Promise<void>) => async () => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-serve-'));
  try {
    cpSync(join(repo, 'examples'), dir, { recursive: true });
    await test(join(dir, 'acme-retail'), dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const withWorkspace = (source: string, test: (dir: string) => void | Promise<void>) => async () => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-serve-'));
  try {
    writeFileSync(join(dir, 'workspace.topo'), source);
    await test(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};
const freePort = () => new Promise<number>((done) => {
  const probe = listen().listen(0, '127.0.0.1', () => {
    const { port } = probe.address() as { port: number };
    probe.close(() => done(port));
  });
});

const server = (workspace: string) => {
  const handle = createHandler({ workspace, token: TOKEN, port: PORT });
  const call = (method: string, url: string, body?: unknown, headers: Record<string, string> = {}) => handle({
    method, url, body: body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body),
    headers: { host: `127.0.0.1:${PORT}`, 'content-type': 'application/json', 'x-topologue-token': TOKEN, ...headers },
  } satisfies Req);
  const post = (kind: 'preview' | 'save', body: unknown, headers?: Record<string, string>) => {
    const res = call('POST', `/api/${kind}`, body, headers);
    return { status: res.status, body: JSON.parse(res.body) as Record<string, any> };
  };
  return { call, post, handle };
};

describe('noticing a change to a spec or a decision record', () => {
  const source = 'system s {\n  container c {\n    provides api a {\n      openapi "./a.yaml"\n    }\n  }\n}\ndecision "./d.md" {\n  affects [s]\n}\n';
  it('gives a new version when an OpenAPI file or a decision record changes, so the page reloads', withWorkspace(source, (dir) => {
    writeFileSync(join(dir, 'a.yaml'), 'paths: { /x: { get: {} } }');
    writeFileSync(join(dir, 'd.md'), '# One\n');
    const version = () => JSON.parse(server(dir).call('GET', '/api/version').body).version as string;
    const before = version();
    assert.equal(version(), before, 'the same files give the same version');
    writeFileSync(join(dir, 'a.yaml'), 'paths: { /x: { get: {} }, /y: { get: {} } }');
    const afterSpec = version();
    assert.notEqual(afterSpec, before, 'a changed spec is noticed');
    writeFileSync(join(dir, 'd.md'), '# Two\n');
    assert.notEqual(version(), afterSpec, 'a changed decision record is noticed');
  }));

  it('does not mind a file that is missing', withWorkspace(source, (dir) => {
    assert.match(JSON.parse(server(dir).call('GET', '/api/version').body).version, /^[0-9a-f]{16}$/);
  }));
});

describe('the page', () => {
  it('is the interactive page with an edit panel and a token', withExamples((retail) => {
    const res = server(retail).call('GET', '/');
    assert.equal(res.status, 200);
    assert.match(res.type, /^text\/html/);
    assert.match(res.body, /<meta name="topologue-token" content="secret-token">/);
    assert.match(res.body, /connect-src 'self'/);
    assert.match(res.body, /<aside id="inspector"/);
    assert.match(res.body, /<aside id="explorer"/);
    assert.match(res.body, /role="tablist"/);
    assert.doesNotThrow(() => new Script(JS), 'the editor script has a syntax error');
  }));

  it('lists the errors, escaped, when the workspace has some', withWorkspace('system s {\n  owner "<b>x</b>"\n}\nsystem "<i>t</i>" -> s\n', (dir) => {
    const res = server(dir).call('GET', '/');
    assert.match(res.body, /This workspace has errors/);
    assert.doesNotMatch(res.body, /<b>x/);
    assert.match(res.body, /<li>syntax-error: /);
    assert.match(res.body, /&#39;-&#62;&#39;/);
  }));

  it('says so when there is nothing to draw', withWorkspace('workspace w\n', (dir) => {
    assert.match(server(dir).call('GET', '/').body, /Nothing to draw yet/);
  }));

  it('refuses a page that has changed shape', () => {
    assert.throws(() => insertBefore('<a></a>', '</main>', 'x'), /exactly one <\/main>/);
    assert.throws(() => insertBefore('</main></main>', '</main>', 'x'), /exactly one/);
    assert.equal(insertBefore('a</main>b', '</main>', 'X'), 'aX</main>b');
  });
});

describe('who may ask', () => {
  it('refuses another host name, which is how a web page on the internet would try', withExamples((retail) => {
    const { call } = server(retail);
    assert.equal(call('GET', '/', undefined, { host: 'evil.example:4321' }).status, 403);
    assert.equal(call('GET', '/', undefined, { host: '127.0.0.1:9999' }).status, 403);
    assert.equal(call('GET', '/', undefined, { host: undefined as unknown as string }).status, 403);
    assert.equal(call('GET', '/', undefined, { host: `localhost:${PORT}` }).status, 200);
  }));

  it('only answers known addresses and methods', withExamples((retail) => {
    const { call } = server(retail);
    assert.equal(call('GET', '/nope').status, 404);
    assert.equal(call('POST', '/').status, 404);
    assert.equal(call('GET', '/api/save').status, 404);
    assert.equal(call('GET', '/?x=1').status, 200);
  }));

  it('needs the token, JSON and a small body to change anything', withExamples((retail) => {
    const { post } = server(retail);
    const ops = { ops: [{ op: 'removeElement', element: 'shop' }] };
    assert.equal(post('preview', ops, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(post('preview', ops, { 'x-topologue-token': 'secret-tokeX' }).status, 403);
    assert.equal(post('preview', ops, { 'x-topologue-token': undefined as unknown as string }).status, 403);
    assert.equal(post('save', ops, { 'content-type': 'text/plain' }).status, 415);
    assert.equal(post('save', ops, { 'content-type': undefined as unknown as string }).status, 415);
    assert.equal(post('save', 'x'.repeat(MAX_BODY + 1)).status, 413);
    assert.equal(post('save', '{oops').status, 400);
    assert.equal(post('save', 'null').status, 400);
  }));
});

describe('which edits are accepted', () => {
  it('takes the seven edits with text fields only (and a yes or no for async)', () => {
    const ok = parseOps([
      { op: 'rename', element: 'a', newId: 'b' }, { op: 'addElement', kind: 'system', id: 'x', title: 'X' }, { op: 'addRelationship', source: 'a', target: 'b', label: 'l' },
      { op: 'setProperty', element: 'a', key: 'k', value: 'v' }, { op: 'removeProperty', element: 'a', key: 'k' }, { op: 'removeElement', element: 'a' },
      { op: 'setTitle', element: 'a', title: 'T' }, { op: 'setTitle', element: 'a', description: 'D' }, { op: 'addRelationship', source: 'a', target: 'b', async: true },
      { op: 'addView', id: 'v', type: 'container', scope: 'a' },
    ]);
    assert.ok(Array.isArray(ok));
    assert.equal(ok.length, 10);
  });

  it('refuses everything else, and says why', () => {
    const refused = (input: unknown, why: RegExp) => assert.match(String(parseOps(input)), why, JSON.stringify(input));
    refused(undefined, /list of edits/);
    refused([], /list of edits/);
    refused('rename', /list of edits/);
    refused(Array.from({ length: 51 }, () => ({ op: 'removeElement', element: 'a' })), /at most 50/);
    refused([null], /unknown edit/);
    refused([{ op: 'constructor' }], /unknown edit/);
    refused([{ op: 7 }], /unknown edit/);
    refused([{ op: 'rename', element: 'a', newId: 'b', file: '/etc/passwd' }], /only element, newId/);
    refused([{ op: 'rename', element: 'a', newId: 4 }], /as text/);
    refused([{ op: 'addRelationship', source: 'a', target: 'b', async: 'yes' }], /async is true or false/);
    refused([{ op: 'setTitle', element: 'a', title: true }], /as text/);
    refused([{ op: 'setTitle', title: 'T' }], /needs element/);
    refused([{ op: 'rename', element: 'a' }], /needs element and newId/);
    refused([{ op: 'rename', element: '', newId: 'b' }], /needs element and newId/);
  });
});

describe('previewing and saving', () => {
  const rename = { ops: [{ op: 'rename', element: 'shop', newId: 'store' }] };

  it('shows the diff and writes nothing on preview', withExamples((retail) => {
    const { post } = server(retail);
    const before = readFileSync(join(retail, 'systems/shop.topo'), 'utf8');
    const { status, body } = post('preview', rename);
    assert.equal(status, 200);
    assert.equal(body.ok, true, JSON.stringify(body));
    assert.match(body.diff, /^-system shop/m);
    assert.match(body.diff, /^\+system store/m);
    assert.equal(readFileSync(join(retail, 'systems/shop.topo'), 'utf8'), before);
  }));

  it('writes the files on save, and the page and version follow', withExamples((retail) => {
    const { post, call } = server(retail);
    const { body } = post('preview', rename);
    const saved = post('save', { ...rename, version: body.version });
    assert.equal(saved.status, 200, JSON.stringify(saved.body));
    assert.match(readFileSync(join(retail, 'systems/shop.topo'), 'utf8'), /^system store/m);
    assert.notEqual(saved.body.version, body.version);
    assert.deepEqual(JSON.parse(call('GET', '/api/version').body), { version: saved.body.version });
    assert.match(call('GET', '/').body, /store/);
  }));

  it('refuses to save over files that changed after the preview', withExamples((retail) => {
    const { post } = server(retail);
    const { body } = post('preview', rename);
    writeFileSync(join(retail, 'systems/shop.topo'), readFileSync(join(retail, 'systems/shop.topo'), 'utf8') + '\n// edited elsewhere\n');
    const saved = post('save', { ...rename, version: body.version });
    assert.equal(saved.status, 409);
    assert.match(readFileSync(join(retail, 'systems/shop.topo'), 'utf8'), /^system shop/m);
    assert.equal(post('save', rename).status, 409);
  }));

  it('refuses an edit that cannot be made, and one that would break the workspace', withExamples((retail) => {
    const { post } = server(retail);
    const missing = post('save', { ops: [{ op: 'removeElement', element: 'nowhere' }], version: post('preview', rename).body.version });
    assert.equal(missing.status, 422);
    assert.match(missing.body.errors[0], /Unknown element/);
    const broken = post('preview', { ops: [{ op: 'setProperty', element: 'shop', key: 'owner', value: 'shop' }] });
    assert.equal(broken.body.ok, false);
    assert.match(broken.body.introduced.join(), /invalid-owner|unresolved/);
    const saved = post('save', { ops: [{ op: 'setProperty', element: 'shop', key: 'owner', value: 'shop' }], version: broken.body.version });
    assert.equal(saved.status, 422);
    assert.doesNotMatch(readFileSync(join(retail, 'systems/shop.topo'), 'utf8'), /owner shop$/m);
  }));

  it('warns about references left behind', withExamples((retail) => {
    const { body } = server(retail).post('preview', { ops: [{ op: 'removeElement', element: 'shop' }] });
    assert.match(body.warnings.join() + body.introduced.join(), /reference|unresolved/);
  }));

  it('says when an edit changes nothing', withWorkspace('system s {\n  technology "Go"\n}\n', (dir) => {
    const { body } = server(dir).post('preview', { ops: [{ op: 'setProperty', element: 's', key: 'technology', value: 'Go' }] });
    assert.deepEqual([body.ok, body.errors], [false, ['Nothing to change.']]);
  }));
});

describe('following connections from one element', () => {
  it('answers with the lists for the direction, steps and kinds asked for', withExamples((retail) => {
    const { call } = server(retail);
    const ask = (q: string) => call('GET', '/api/neighbourhood?' + q);
    const ok = ask('path=shop&direction=both&hops=1&follow=uses,part-of');
    assert.equal(ok.status, 200);
    assert.match((JSON.parse(ok.body) as { html: string }).html, /within 1 step of/);
    assert.match((JSON.parse(ask('path=shop&hops=all').body) as { html: string }).html, /within any distance of/);
    assert.match((JSON.parse(ask('path=shop').body) as { html: string }).html, /within 2 steps of/, 'the same defaults as the diagram');
  }));

  it('refuses what it cannot follow, and says what is wrong', withExamples((retail) => {
    const { call } = server(retail);
    const refused = (q: string) => JSON.parse(call('GET', '/api/neighbourhood?' + q).body) as { error: string };
    assert.equal(call('GET', '/api/neighbourhood?path=shop&direction=up').status, 400);
    assert.match(refused('path=shop&direction=up').error, /uses, used-by or both/);
    assert.match(refused('path=shop&hops=0').error, /number from 1/);
    assert.match(refused('path=shop&follow=uses,friends').error, /follow lists some of/);
    assert.equal(call('GET', '/api/neighbourhood?path=nowhere').status, 404);
    assert.equal(call('GET', '/api/neighbourhood').status, 404);
  }));
});

describe('drawing what is around one element', () => {
  it('answers with the markup of a picture for the direction, steps and kinds asked for, and saves nothing', withExamples((retail) => {
    const { call } = server(retail);
    const before = readFileSync(join(retail, 'workspace.topo'), 'utf8');
    const ok = call('GET', '/api/around?path=shop&direction=both&hops=1&follow=uses,part-of');
    assert.equal(ok.status, 200);
    const drawn = JSON.parse(ok.body) as { title: string; count: number; markup: string };
    assert.match(drawn.title, /^Around /);
    assert.ok(drawn.count >= 1);
    assert.match(drawn.markup, /^<svg [^>]*data-view="neighbourhood-shop"/);
    assert.match(drawn.markup, /data-path="shop"/);
    assert.ok((JSON.parse(call('GET', '/api/around?path=shop&hops=all').body) as { count: number }).count >= drawn.count);
    assert.equal(readFileSync(join(retail, 'workspace.topo'), 'utf8'), before);
  }));

  it('refuses what it cannot draw, and says what is wrong', withExamples((retail) => {
    const { call } = server(retail);
    assert.match((JSON.parse(call('GET', '/api/around?path=shop&direction=up').body) as { error: string }).error, /uses, used-by or both/);
    assert.equal(call('GET', '/api/around?path=shop&hops=0').status, 400);
    assert.equal(call('GET', '/api/around?path=shop&follow=friends').status, 400);
    assert.equal(call('GET', '/api/around?path=nowhere').status, 404);
    assert.equal(call('GET', '/api/around').status, 404);
  }));
});

describe('looking at one element', () => {
  it('returns the details as escaped HTML', withExamples((retail) => {
    const { call } = server(retail);
    const res = call('GET', '/api/element?path=shop');
    assert.equal(res.status, 200);
    const { html } = JSON.parse(res.body) as { html: string };
    assert.match(html, /data-select=/);
    assert.match(html, /Defined at/);
    assert.match(html, /<details class="defined"><summary>Defined at/, 'the source is folded away until asked for');
    assert.doesNotMatch(html, /<dt>Kind<\/dt>/, 'the badge already says the kind');
    const owned = (JSON.parse(call('GET', '/api/element?path=shop').body) as { html: string }).html;
    assert.equal(/<dt>Team<\/dt>/.test(owned) && /<dt>Owner<\/dt>/.test(owned) && owned.match(/<dt>Team<\/dt><dd>(.*?)<\/dd>/)![1] === owned.match(/<dt>Owner<\/dt><dd>(.*?)<\/dd>/)![1], false, 'a team that is the owner is said once');
    const details = JSON.parse(res.body) as { readOnly: boolean; title: string; description: string };
    assert.equal(details.readOnly, false);
    assert.equal(typeof details.title, 'string');
    assert.equal(typeof details.description, 'string');
    assert.equal(call('GET', '/api/element?path=nowhere').status, 404);
    assert.equal(call('GET', '/api/element').status, 404);
  }));
});

describe('details with and without a title', () => {
  it('gives empty words, not nothing, for what is missing', withWorkspace('system a "Title" "Words" {\n}\nsystem b {\n}\n', (dir) => {
    const { call } = server(dir);
    const get = (path: string) => JSON.parse(call('GET', `/api/element?path=${path}`).body) as { title: string; description: string };
    assert.deepEqual([get('a').title, get('a').description], ['Title', 'Words']);
    assert.deepEqual([get('b').title, get('b').description], ['', '']);
  }));

  it('says whether an element is drawn in some view', withExamples((retail) => {
    const { call } = server(retail);
    const get = (path: string) => JSON.parse(call('GET', `/api/element?path=${path}`).body) as { anchor: string | null; html: string };
    assert.equal(get('shop').anchor, 'shop');
    assert.equal(get('shop').html.includes('There is no box'), false);
    assert.equal(get('shop.web').anchor, 'shop.web', 'a container has its own box now');
    assert.equal(get('acme').anchor, null, 'an enterprise is never a box');
    assert.match(get('acme').html, /There is no box for this/);
    const page = call('GET', '/').body;
    assert.match(page, /class="item" data-select="shop"/);
    assert.match(page, /class="item undrawn"/, 'groups such as the enterprise are in no view');
  }));

  it('has nothing drawn when there is nothing to draw', withWorkspace('workspace w\n', (dir) => {
    assert.equal(server(dir).call('GET', '/api/element?path=x').status, 404);
  }));
});

describe('the new edits over HTTP', () => {
  it('changes a title and connects asynchronously', withWorkspace('system a "Old" {\n}\nsystem b {\n}\n', (dir) => {
    const { post } = server(dir);
    const ops = [{ op: 'setTitle', element: 'a', title: 'New', description: 'Words' }, { op: 'addRelationship', source: 'a', target: 'b', label: 'tells', async: true }];
    const { body } = post('preview', { ops });
    assert.equal(body.ok, true, JSON.stringify(body));
    assert.match(body.diff, /\+system a "New" "Words"/);
    assert.equal(body.files, 1);
    assert.match(body.diff, /~> b/);
    assert.equal(post('save', { ops, version: body.version }).status, 200);
    assert.match(readFileSync(join(dir, 'workspace.topo'), 'utf8'), /system a "New" "Words"/);
  }));
});

describe('undoing the last save', () => {
  const ops = [{ op: 'setTitle', element: 's', title: 'Changed' }];
  const source = 'system s "Before" {\n}\n';

  it('puts the files back, once', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    const file = join(dir, 'workspace.topo');
    assert.match(call('GET', '/').body, /id="undo" disabled/);
    assert.equal(call('POST', '/api/undo', {}).status, 409);
    assert.equal(post('save', { ops, version: post('preview', { ops }).body.version }).status, 200);
    assert.notEqual(readFileSync(file, 'utf8'), source);
    assert.doesNotMatch(call('GET', '/').body, /id="undo" disabled/);
    assert.equal(call('POST', '/api/undo', {}, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(call('POST', '/api/undo', {}).status, 200);
    assert.equal(readFileSync(file, 'utf8'), source);
    assert.equal(call('POST', '/api/undo', {}).status, 409);
  }));

  it('refuses when the files were edited after the save', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    const file = join(dir, 'workspace.topo');
    post('save', { ops, version: post('preview', { ops }).body.version });
    const edited = readFileSync(file, 'utf8') + '// mine\n';
    writeFileSync(file, edited);
    const res = call('POST', '/api/undo', {});
    assert.equal(res.status, 409);
    assert.match(res.body, /by hand/);
    assert.match(res.body, /workspace\.topo/, 'names the files that changed');
    assert.equal(readFileSync(file, 'utf8'), edited);
  }));
});

describe('undoing and redoing several saves', () => {
  const source = 'system s "One" {\n}\n';
  const rename = (title: string) => [{ op: 'setTitle', element: 's', title }];
  const saveTitle = (post: ReturnType<typeof server>['post'], title: string) => {
    const ops = rename(title);
    return post('save', { ops, version: post('preview', { ops }).body.version }).status;
  };

  it('steps back through every save, newest first', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    const file = join(dir, 'workspace.topo');
    for (const title of ['Two', 'Three', 'Four']) assert.equal(saveTitle(post, title), 200);
    assert.match(readFileSync(file, 'utf8'), /"Four"/);
    for (const title of ['Three', 'Two', 'One']) {
      assert.equal(call('POST', '/api/undo', {}).status, 200);
      assert.match(readFileSync(file, 'utf8'), new RegExp(`"${title}"`));
    }
    assert.equal(call('POST', '/api/undo', {}).status, 409, 'nothing is left to undo');
  }));

  it('redoes what was undone, in order, and only until a new save', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    const file = join(dir, 'workspace.topo');
    assert.equal(call('POST', '/api/redo', {}).status, 409, 'nothing to redo yet');
    saveTitle(post, 'Two');
    saveTitle(post, 'Three');
    call('POST', '/api/undo', {});
    call('POST', '/api/undo', {});
    assert.equal(call('POST', '/api/redo', {}, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(call('POST', '/api/redo', {}).status, 200);
    assert.match(readFileSync(file, 'utf8'), /"Two"/);
    assert.equal(call('POST', '/api/redo', {}).status, 200);
    assert.match(readFileSync(file, 'utf8'), /"Three"/);
    assert.equal(call('POST', '/api/redo', {}).status, 409);
    call('POST', '/api/undo', {});
    saveTitle(post, 'Other');
    assert.equal(call('POST', '/api/redo', {}).status, 409, 'a new save ends the redo history');
  }));

  it('refuses to redo over files that were edited in the meantime', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    const file = join(dir, 'workspace.topo');
    saveTitle(post, 'Two');
    call('POST', '/api/undo', {});
    const edited = readFileSync(file, 'utf8') + '// mine\n';
    writeFileSync(file, edited);
    const res = call('POST', '/api/redo', {});
    assert.equal(res.status, 409);
    assert.match(res.body, /workspace\.topo/);
    assert.equal(readFileSync(file, 'utf8'), edited);
  }));

  it('shows Redo disabled until something has been undone', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    assert.match(call('GET', '/').body, /id="redo" disabled/);
    saveTitle(post, 'Two');
    assert.match(call('GET', '/').body, /id="redo" disabled/);
    call('POST', '/api/undo', {});
    assert.doesNotMatch(call('GET', '/').body, /id="redo" disabled/);
    assert.match(call('GET', '/').body, /id="undo" disabled/);
  }));

  it('keeps the last fifty saves, no more', withWorkspace(source, (dir) => {
    const { post, call } = server(dir);
    for (let i = 0; i < 52; i++) saveTitle(post, `T${i}`);
    let undone = 0;
    while (call('POST', '/api/undo', {}).status === 200) undone++;
    assert.equal(undone, 50);
  }));
});

describe('what the page is told about a chosen element', () => {
  it('includes its kind and what to do with it', withWorkspace('system s "Shop" {\n}\n', (dir) => {
    const body = JSON.parse(server(dir).call('GET', '/api/element?path=s').body) as Record<string, unknown>;
    assert.equal(body.kind, 'system');
    assert.match(String(body.hint), /container/);
  }));
});

describe('adding a rule and a decision through the server', () => {
  const source = 'system s "Shop" {\n  container web "Web"\n}\n';

  it('accepts the shapes of both, and only lists where a list belongs', () => {
    assert.deepEqual(parseOps([{ op: 'addRule', id: 'r', title: 'T', check: 'deny relationship', where: 'owner exists', severity: 'error' }]), [{ op: 'addRule', id: 'r', title: 'T', check: 'deny relationship', where: 'owner exists', severity: 'error' }]);
    assert.deepEqual(parseOps([{ op: 'addDecision', path: './d.md', affects: ['s', 's.web'] }]), [{ op: 'addDecision', path: './d.md', affects: ['s', 's.web'] }]);
    assert.deepEqual(parseOps([{ op: 'addView', id: 'n', type: 'neighbourhood', scope: 's', hops: '3', follow: ['uses'] }, { op: 'addView', id: 'm', type: 'neighbourhood', scope: 's', hops: 'all' }]), [{ op: 'addView', id: 'n', type: 'neighbourhood', scope: 's', hops: 3, follow: ['uses'] }, { op: 'addView', id: 'm', type: 'neighbourhood', scope: 's', hops: 'all' }], 'a number written as text becomes a number');
    assert.deepEqual(parseOps([{ op: 'addRelationship', source: 'a', target: 'b', type: 'part-of' }]), [{ op: 'addRelationship', source: 'a', target: 'b', type: 'part-of' }]);
    assert.match(String(parseOps([{ op: 'addDecision', path: './d.md', affects: 's' }])), /addDecision: only/);
    assert.match(String(parseOps([{ op: 'addDecision', path: './d.md', affects: [1] }])), /addDecision: only/);
    assert.match(String(parseOps([{ op: 'addRule', id: 'r', title: ['x'], check: 'deny relationship', where: 'x', severity: 'error' }])), /addRule: only/);
    assert.match(String(parseOps([{ op: 'addRule', id: 'r' }])), /addRule needs/);
    assert.match(String(parseOps([{ op: 'addDecision' }])), /addDecision needs path/);
  });

  it('previews and saves a rule, which then appears in the files and in the problems', withWorkspace(source, (dir) => {
    const { post } = server(dir);
    const ops = [{ op: 'addRule', id: 'owned', title: 'Software has an owner', check: 'require element', where: 'owner exists', severity: 'warning' }];
    const preview = post('preview', { ops });
    assert.equal(preview.status, 200);
    assert.match(preview.body.diff, /\+rule owned "Software has an owner"/);
    assert.equal(post('save', { ops, version: preview.body.version }).status, 200);
    assert.match(readFileSync(join(dir, 'workspace.topo'), 'utf8'), /require element where owner exists/);
  }));

  it('refuses a rule whose condition makes no sense, and says why', withWorkspace(source, (dir) => {
    const res = server(dir).post('preview', { ops: [{ op: 'addRule', id: 'bad', title: 'T', check: 'deny relationship', where: 'target.kind ==', severity: 'error' }] });
    assert.equal(res.status, 200);
    assert.equal(res.body.ok, false);
    assert.match(JSON.stringify(res.body.errors), /not a condition the rules understand/);
  }));

  it('saves a decision that affects something', withWorkspace(source, (dir) => {
    const { post } = server(dir);
    const ops = [{ op: 'addDecision', path: './adr/0001-queues.md', affects: ['s.web'] }];
    const version = post('preview', { ops }).body.version;
    assert.equal(post('save', { ops, version }).status, 200);
    assert.match(readFileSync(join(dir, 'workspace.topo'), 'utf8'), /decision "\.\/adr\/0001-queues\.md" \{\n  affects \[s\.web\]/);
  }));
});

describe('the plain message pages', () => {
  it('allow their own styles, so the first-run form and the error pages are not left bare', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-msg-'));
    try {
      const empty = server(dir).call('GET', '/').body;
      assert.match(empty, /Content-Security-Policy" content="[^"]*style-src 'unsafe-inline'/);
      assert.match(empty, /default-src 'none'/, 'and nothing else is opened up');
      writeFileSync(join(dir, 'workspace.topo'), 'system s { owner nobody }\n');
      const broken = server(dir).call('GET', '/').body;
      assert.match(broken, /Content-Security-Policy" content="[^"]*style-src 'unsafe-inline'/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('where new workspaces go, and finding them again', () => {
  const inFolder = (test: (dir: string) => void) => () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-where-'));
    try { writeFileSync(join(dir, 'placeholder.txt'), ''); test(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const handlerFor = (workspace: string, canCreate?: boolean) => {
    const handle = createHandler({ workspace, token: TOKEN, port: PORT, ...(canCreate === undefined ? {} : { canCreate }) });
    return (method: string, url: string, body?: unknown) => handle({ method, url, body: body === undefined ? '' : JSON.stringify(body), headers: { host: `127.0.0.1:${PORT}`, 'content-type': 'application/json', 'x-topologue-token': TOKEN } });
  };

  it('says on the page which folder new workspaces are saved in', inFolder((dir) => {
    const call = handlerFor(dir);
    assert.equal(call('POST', '/api/workspace', { name: 'first' }).status, 200);
    call('POST', '/api/workspace', { name: 'second' });
    assert.match(call('GET', '/').body, new RegExp(`saved as a folder in <code>${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</code>`));
  }));

  it('says the same on the page of an empty folder', inFolder((dir) => {
    assert.match(handlerFor(dir)('GET', '/').body, new RegExp(`saved as a folder in <code>${dir.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}</code>`));
  }));

  it('finds a workspace and its saved edits again after the server is started afresh', inFolder((dir) => {
    const first = handlerFor(dir);
    assert.equal(first('POST', '/api/workspace', { name: 'mine', title: 'Mine' }).status, 200);
    const ops = [{ op: 'setTitle', element: 'app', title: 'Renamed app' }];
    const version = JSON.parse(first('POST', '/api/preview', { ops }).body).version as string;
    assert.equal(first('POST', '/api/save', { ops, version }).status, 200);
    const again = handlerFor(dir)('GET', '/?workspace=mine').body;
    assert.match(again, /<option value="mine" selected/);
    assert.match(again, /Renamed app/);
    assert.match(readFileSync(join(dir, 'mine', 'workspace.topo'), 'utf8'), /Renamed app/);
  }));

  it('offers no way to make a workspace where that is not wanted, and says so', inFolder((dir) => {
    mkdirSync(join(dir, 'one'));
    writeFileSync(join(dir, 'one', 'workspace.topo'), 'person p "P"\n');
    const call = handlerFor(dir, false);
    const page = call('GET', '/').body;
    assert.doesNotMatch(page, /id="newws"/);
    assert.doesNotMatch(page, /id="newws-form"/);
    const res = call('POST', '/api/workspace', { name: 'x' });
    assert.equal(res.status, 409);
    assert.match(res.body, /topo home --init/);
    assert.equal(existsSync(join(dir, 'x')), false);
  }));
});

describe('creating a workspace from the page', () => {
  const inFolder = (names: string[], test: (dir: string) => void | Promise<void>) => async () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-new-'));
    try {
      for (const name of names) { mkdirSync(join(dir, name)); writeFileSync(join(dir, name, 'workspace.topo'), `person ${name}-person "Person"\n`); }
      await test(dir);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  const create = (call: ReturnType<typeof server>['call'], body: unknown, headers?: Record<string, string>) => {
    const res = call('POST', '/api/workspace', body, headers);
    return { status: res.status, body: JSON.parse(res.body) as Record<string, any> };
  };

  it('writes a starter workspace that loads cleanly and draws, and opens it', inFolder(['alpha'], (dir) => {
    const { call } = server(dir);
    const res = create(call, { name: 'my-shop', title: 'My shop' });
    assert.equal(res.status, 200);
    assert.equal(res.body.name, 'my-shop');
    const file = join(dir, 'my-shop', 'workspace.topo');
    assert.equal(readFileSync(file, 'utf8'), newWorkspaceSource('my-shop', 'My shop'));
    assert.deepEqual(workspacesIn(dir), ['alpha', 'my-shop']);
    const model = loadWorkspace(join(dir, 'my-shop'));
    assert.deepEqual(model.diagnostics.filter((d) => d.severity === 'error'), []);
    const shown = call('GET', '/?workspace=my-shop');
    assert.equal(shown.status, 200);
    assert.match(shown.body, /My shop/);
    assert.match(shown.body, /<option value="my-shop" selected/);
  }));

  it('names the workspace after its folder when no title is given', inFolder(['alpha'], (dir) => {
    const { call } = server(dir);
    assert.equal(create(call, { name: 'order_tracking' }).status, 200);
    assert.match(readFileSync(join(dir, 'order_tracking', 'workspace.topo'), 'utf8'), /workspace order_tracking "Order tracking"/);
  }));

  it('escapes a title, so a quote or a backslash cannot break the file', inFolder(['alpha'], (dir) => {
    const { call } = server(dir);
    assert.equal(create(call, { name: 'q', title: 'The "big" shop \\ co' }).status, 200);
    const model = loadWorkspace(join(dir, 'q'));
    assert.deepEqual(model.diagnostics.filter((d) => d.severity === 'error'), []);
    assert.match(readFileSync(join(dir, 'q', 'workspace.topo'), 'utf8'), /"The \\"big\\" shop \\\\ co"/);
  }));

  it('refuses a name that is not one plain folder name, and a title that is not one short line', inFolder(['alpha'], (dir) => {
    const { call } = server(dir);
    for (const name of ['', '../x', 'a/b', '.hidden', 'a b', 'x'.repeat(65), 'ok\u0000', 7, undefined]) assert.equal(create(call, { name }).status, 400, String(name));
    for (const title of ['two\nlines', 'x'.repeat(101), 5]) assert.equal(create(call, { name: 'fine', title }).status, 400, String(title));
    assert.deepEqual(workspacesIn(dir), ['alpha']);
    assert.equal(existsSync(join(dir, 'fine')), false);
  }));

  it('does not overwrite a folder that is already there', inFolder(['alpha'], (dir) => {
    const { call } = server(dir);
    mkdirSync(join(dir, 'taken'));
    writeFileSync(join(dir, 'taken', 'notes.txt'), 'mine');
    assert.equal(create(call, { name: 'alpha' }).status, 409);
    assert.equal(create(call, { name: 'taken' }).status, 409);
    assert.equal(readFileSync(join(dir, 'taken', 'notes.txt'), 'utf8'), 'mine');
    assert.equal(existsSync(join(dir, 'taken', 'workspace.topo')), false);
  }));

  it('needs the token and a JSON body', inFolder(['alpha'], (dir) => {
    const { call } = server(dir);
    assert.equal(create(call, { name: 'x' }, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(call('POST', '/api/workspace', 'name=x', { 'content-type': 'text/plain' }).status, 415);
    assert.equal(call('POST', '/api/workspace', 'name=x', { 'content-type': undefined as unknown as string }).status, 415);
    assert.equal(call('POST', '/api/workspace', '{not json').status, 400);
    assert.equal(call('POST', '/api/workspace', JSON.stringify({ name: 'x', pad: 'y'.repeat(MAX_BODY + 10) })).status, 413);
    assert.deepEqual(workspacesIn(dir), ['alpha']);
  }));

  it('is offered only when a folder of workspaces is open', withWorkspace('person p\n', (dir) => {
    const { call } = server(dir);
    assert.doesNotMatch(call('GET', '/').body, /id="newws"/);
    const res = create(call, { name: 'x' });
    assert.equal(res.status, 409);
    assert.match(res.body.error, /folder of workspaces/);
    assert.equal(existsSync(join(dir, 'x')), false);
  }));

  it('puts a New workspace button beside the workspace selector', inFolder(['alpha'], (dir) => {
    const page = server(dir).call('GET', '/').body;
    assert.match(page, /<button type="button" id="newws" aria-label="New workspace" title="New workspace">\+ New<\/button>/);
    assert.match(page, /<form id="newws-form" class="pop" hidden>/);
    assert.match(page, /name="name"[^>]*pattern=/);
  }));

  it('has page script that parses', () => {
    assert.doesNotThrow(() => new Script(NEW_WS_JS));
  });

  it('works from an empty folder too, which is where a new person starts', inFolder([], async (dir) => {
    const { call } = server(dir);
    const page = call('GET', '/');
    assert.equal(page.status, 200);
    assert.match(page.body, /No workspace.topo was found/);
    assert.match(page.body, /<form id="newws-form">/);
    assert.match(page.body, /name="topologue-token"/);
    assert.equal(create(call, { name: 'first' }).status, 200);
    assert.match(call('GET', '/').body, /<option value="first" selected/);
  }));
});

describe('the real server', () => {
  const get = (url: string, headers: Record<string, string | string[]> = {}) => new Promise<{ status: number; body: string; headers: Record<string, unknown> }>((done, fail) => {
    const req = request(url, { headers }, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => done({ status: res.statusCode!, body, headers: res.headers }));
    });
    req.on('error', fail);
    req.end();
  });
  const stop = (s: Server) => new Promise<void>((done) => { s.close(() => done()); s.closeAllConnections(); });

  it('serves the page on 127.0.0.1 and takes edits over HTTP', withExamples(async (retail) => {
    const port = await freePort();
    let out = '', err = '', server!: Server;
    const code = run(['serve', retail, '--port', String(port)], { out: (t) => (out += t), err: (t) => (err += t), started: (s) => (server = s) });
    try {
      assert.equal(code, 0, err);
      assert.match(out, new RegExp(`http://127.0.0.1:${port}/`));
      assert.match(out, /Ctrl\+C/);
      const page = await get(`http://127.0.0.1:${port}/`, { 'set-cookie': ['a=1', 'b=2'] });
      assert.equal(page.status, 200);
      assert.equal(page.headers['x-frame-options'], 'DENY');
      assert.equal(page.headers['cache-control'], 'no-store');
      const token = /name="topologue-token" content="([0-9a-f]{32})"/.exec(page.body)![1]!;
      const posted = await fetch(`http://127.0.0.1:${port}/api/preview`, {
        method: 'POST', headers: { 'content-type': 'application/json', 'x-topologue-token': token }, body: JSON.stringify({ ops: [{ op: 'rename', element: 'shop', newId: 'store' }] }),
      });
      assert.equal(((await posted.json()) as { ok: boolean }).ok, true);
      const huge = await fetch(`http://127.0.0.1:${port}/api/preview`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-topologue-token': token }, body: 'x'.repeat(MAX_BODY * 3) });
      assert.equal(huge.status, 413);
      assert.equal((await get(`http://127.0.0.1:${port}/`, { host: 'evil.example' })).status, 403);
    } finally { await stop(server); }
  }));

  it('reports a port that is already taken', withExamples(async (retail) => {
    const port = await freePort();
    const servers: Server[] = [];
    const codes: number[] = [];
    let err = '';
    const io = { out: () => {}, err: (t: string) => (err += t), exit: (c: number) => codes.push(c), started: (s: Server) => servers.push(s) };
    run(['serve', retail, '-p', String(port)], io);
    await new Promise((done) => servers[0]!.once('listening', done));
    run(['serve', retail, '-p', String(port)], io);
    await new Promise((done) => servers[1]!.once('error', done));
    await new Promise((done) => setImmediate(done));
    assert.deepEqual(codes, [1]);
    assert.match(err, /EADDRINUSE/);
    await stop(servers[0]!);
  }));

  it('sets the process exit code when nobody handles the error', withExamples(async (retail) => {
    const port = await freePort();
    const servers: Server[] = [];
    const saved = process.exitCode;
    run(['serve', retail, '-p', String(port)], { out: () => {}, err: () => {}, started: (s) => servers.push(s) });
    await new Promise((done) => servers[0]!.once('listening', done));
    run(['serve', retail, '-p', String(port)], { out: () => {}, err: () => {}, started: (s) => servers.push(s) });
    await new Promise((done) => servers[1]!.once('error', done));
    await new Promise((done) => setImmediate(done));
    assert.equal(process.exitCode, 1);
    process.exitCode = saved;
    await stop(servers[0]!);
  }));

  it('refuses a bad port, a missing workspace and extra words', () => {
    const fails = (argv: string[], message: RegExp) => {
      let err = '';
      assert.equal(run(argv, { out: () => {}, err: (t) => (err += t) }), 1);
      assert.match(err, message, argv.join(' '));
    };
    fails(['serve', repo, '--port', 'abc'], /not a port number/);
    fails(['serve', repo, '--port', '0'], /not a port number/);
    fails(['serve', repo, '--port', '70000'], /not a port number/);
    fails(['serve', join(repo, 'nowhere')], /no workspace.topo found/);
    fails(['serve', repo, 'extra'], /unexpected argument/);
  });
});

describe('keeping the editor quick', () => {
  const time = <T>(f: () => T): [T, number] => { const t = performance.now(); const r = f(); return [r, performance.now() - t]; };

  it('draws a workspace once, not again for every click and reload, and again after a change', withExamples((_retail, dir) => {
    const banking = join(dir, 'banking');
    const { call } = server(banking);
    const [first, firstMs] = time(() => call('GET', '/'));
    assert.equal(first.status, 200);
    const path = /data-path="([^"]+)"/.exec(first.body)![1]!;
    const [again, againMs] = time(() => call('GET', '/'));
    const [element, elementMs] = time(() => call('GET', `/api/element?path=${encodeURIComponent(path)}`));
    assert.equal(again.body, first.body, 'the same files give the same page');
    assert.equal(element.status, 200);
    assert.ok(againMs < firstMs / 4, `a reload took ${againMs}ms after ${firstMs}ms`);
    assert.ok(elementMs < firstMs / 4, `choosing a box took ${elementMs}ms after ${firstMs}ms`);
    const file = join(banking, 'workspace.topo');
    writeFileSync(file, readFileSync(file, 'utf8') + '\nperson fresh-face "Fresh face"\n');
    assert.match(call('GET', '/').body, /Fresh face/, 'a change to a file is drawn');
  }));
});

describe('the names in the workspace list', () => {
  const titled = (text: string, folder = 'some-folder') => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-title-'));
    try { mkdirSync(join(dir, folder)); writeFileSync(join(dir, folder, 'workspace.topo'), text); return workspaceTitle(dir, folder); } finally { rmSync(dir, { recursive: true, force: true }); }
  };
  it('is the title the workspace gives itself', () => {
    assert.equal(titled('workspace shop "Meridian Bank enterprise architecture" {\n}\n'), 'Meridian Bank enterprise architecture');
    assert.equal(titled('// a comment\nworkspace s "A tiny online shop"\nperson p'), 'A tiny online shop');
    assert.equal(titled('workspace s "Says \\"hi\\""'), 'Says "hi"');
  });
  it('is the folder name made readable when there is no title', () => {
    assert.equal(titled('person p "P"'), 'Some folder');
    assert.equal(titled('workspace s {\n}\n', 'icon_gallery-two'), 'Icon gallery two');
    assert.equal(workspaceTitle('/nowhere', 'cloud-estate'), 'Cloud estate');
  });
});

describe('serving a folder of workspaces', () => {
  const withCollection = (test: (dir: string) => void | Promise<void>) => async () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-collection-'));
    try {
      for (const name of ['zeta', 'alpha']) {
        mkdirSync(join(dir, name));
        writeFileSync(join(dir, name, 'workspace.topo'), `${name === 'zeta' ? 'workspace zeta "The Zeta \\"big\\" shop"\n' : ''}person ${name}-person "Person of ${name}"\nsystem ${name}-system "System of ${name}" {\n}\nflow f "A flow" {\n  ${name}-person -> ${name}-system "uses"\n}\n`);
      }
      mkdirSync(join(dir, 'empty'));
      writeFileSync(join(dir, 'notes.txt'), 'not a workspace');
      await test(dir);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };

  it('lists the workspaces by name, so nothing has to be named in advance', withCollection((dir) => {
    assert.deepEqual(workspacesIn(dir), ['alpha', 'zeta']);
    assert.deepEqual(workspacesIn(join(dir, 'notes.txt')), []);
    assert.deepEqual(workspacesIn(join(dir, 'nowhere')), []);
  }));

  it('opens the first workspace with a selector on the same screen', withCollection((dir) => {
    const { call } = server(dir);
    const home = call('GET', '/');
    assert.equal(home.status, 200);
    assert.match(home.body, /alpha-system/);
    assert.doesNotMatch(home.body, /zeta-system/);
    assert.match(home.body, /<select id="workspace-select" name="workspace"/);
    assert.match(home.body, /<option value="alpha" selected title="alpha">Alpha<\/option><option value="zeta" title="zeta">The Zeta &#34;big&#34; shop<\/option>/, 'the list shows the workspace title, or a tidy folder name when there is none');
    assert.doesNotMatch(home.body, /value="(empty|notes)/);
    assert.ok(home.body.indexOf('id="workspace-select"') < home.body.indexOf('id="viewsbtn"'), 'the workspace is chosen first, then the view');
    assert.ok(home.body.indexOf('id="workspace-select"') < home.body.indexOf('id="tab0"'));
    assert.equal(call('GET', '/api/version').status, 200);
  }));

  it('switches to the one you select and ignores names that are not in the list', withCollection((dir) => {
    const { call } = server(dir);
    const zeta = call('GET', '/?workspace=zeta');
    assert.match(zeta.body, /zeta-system/);
    assert.doesNotMatch(zeta.body, /alpha-system/);
    assert.match(zeta.body, /<option value="zeta" selected title="zeta">/);
    for (const url of ['/?workspace=..%2F..', '/?workspace=', '/?workspace=empty', '/']) assert.match(call('GET', url).body, /zeta-system/, `${url} stays on the same workspace`);
    assert.match(call('GET', '/?workspace=alpha').body, /alpha-system/);
  }));

  it('forgets what could be undone when you switch workspace', withCollection((dir) => {
    const { call, post } = server(dir);
    const saved = () => {
      const op = { ops: [{ op: 'addElement', kind: 'person', id: 'extra', title: 'Extra' }] };
      const { version } = post('preview', op).body;
      return post('save', { ...op, version }).status;
    };
    assert.equal(saved(), 200);
    assert.equal(call('POST', '/api/undo').status, 200, 'undo works in the workspace you saved in');
    assert.equal(saved(), 200);
    call('GET', '/?workspace=zeta');
    assert.equal(call('POST', '/api/undo').status, 409, 'nothing to undo in the other workspace');
  }));

  it('shows a single workspace as it is, with no selector', withWorkspace('person p "P"\nsystem s "S" {\n}\nflow f "F" {\n  p -> s "uses"\n}\n', (dir) => {
    for (const url of ['/', '/?workspace=', '/?workspace=other']) {
      const page = server(dir).call('GET', url);
      assert.match(page.body, /id="list-toggle"/, url);
      assert.doesNotMatch(page.body, /workspace-select/, url);
    }
    assert.equal(server(join(dir, 'workspace.topo')).call('GET', '/').status, 200, 'a .topo file is a workspace too');
  }));

  it('says so when a folder holds no workspace', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-collection-'));
    try {
      assert.match(server(dir).call('GET', '/').body, /No workspace.topo was found/);
      assert.equal(server(dir).call('GET', '/api/version').status, 409);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('starts from the command line on a folder of workspaces', withCollection(async (dir) => {
    const port = await freePort();
    let err = '', started!: Server;
    assert.equal(run(['serve', dir, '--port', String(port)], { out: () => {}, err: (t) => (err += t), started: (s) => (started = s) }), 0, err);
    try {
      assert.match((await new Promise<string>((done, fail) => {
        request(`http://127.0.0.1:${port}/`, (res) => { let b = ''; res.on('data', (c) => (b += c)); res.on('end', () => done(b)); }).on('error', fail).end();
      })), /workspace-select/);
    } finally { started.close(); started.closeAllConnections(); }
  }));
});

describe('dropping boxes where you want them', () => {
  const source = 'person p "P"\nsystem shop "Shop"\nsystem db "Store"\np -> shop "uses"\nshop -> db "writes"\nview main "Main" {\n  type landscape\n}\n';
  const file = (dir: string) => join(dir, 'topo.layout.json');
  const read = (dir: string) => JSON.parse(readFileSync(file(dir), 'utf8')) as { views: Record<string, Record<string, { x: number; y: number }>> };
  const layout = (call: ReturnType<typeof server>['call'], body: unknown, headers?: Record<string, string>) => call('POST', '/api/layout', body, headers);

  it('writes where a box was dropped to topo.layout.json, merges later drops, and redraws', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    const before = JSON.parse(call('GET', '/api/version').body).version as string;
    const first = layout(call, { view: 'main', moves: { shop: { x: 300.04, y: 120 } } });
    assert.equal(first.status, 200);
    const reply = JSON.parse(first.body) as { ok: boolean; version: string };
    assert.equal(reply.ok, true);
    assert.notEqual(reply.version, before, 'the page reloads on the new version');
    assert.deepEqual(read(dir), { version: 1, views: { main: { shop: { x: 300, y: 120 } } } });
    layout(call, { view: 'main', moves: { db: { x: 0, y: 400 }, shop: { x: 310, y: 120 } } });
    assert.deepEqual(read(dir).views.main, { db: { x: 0, y: 400 }, shop: { x: 310, y: 120 } });
    assert.equal(readFileSync(file(dir), 'utf8').endsWith('\n'), true);
    const text = call('GET', '/').body;
    assert.match(text, /data-path="db"[\s\S]*?<rect x="\d+" y="4\d\d"/, 'the page draws the box where it was dropped');
  }));

  it('can be undone and redone, including the file appearing and disappearing', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    layout(call, { view: 'main', moves: { shop: { x: 300, y: 120 } } });
    assert.equal(existsSync(file(dir)), true);
    assert.equal(call('POST', '/api/undo', {}).status, 200);
    assert.equal(existsSync(file(dir)), false, 'undo takes the file away again');
    assert.equal(call('POST', '/api/redo', {}).status, 200);
    assert.deepEqual(read(dir).views.main, { shop: { x: 300, y: 120 } });
    layout(call, { view: 'main', moves: { shop: { x: 5, y: 5 } } });
    assert.equal(call('POST', '/api/undo', {}).status, 200);
    assert.deepEqual(read(dir).views.main, { shop: { x: 300, y: 120 } });
    writeFileSync(file(dir), '{"version":1,"views":{}}\n');
    assert.equal(call('POST', '/api/undo', {}).status, 409, 'a file changed by hand is not overwritten');
    rmSync(file(dir));
    assert.equal(call('POST', '/api/undo', {}).status, 409, 'a file removed by hand is not guessed at');
  }));

  it('puts one diagram back to automatic placement', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    assert.equal(layout(call, { view: 'main', reset: true }).status, 409, 'nothing to put back yet');
    layout(call, { view: 'main', moves: { shop: { x: 300, y: 120 } } });
    layout(call, { view: 'other', moves: { shop: { x: 1, y: 1 } } });
    assert.equal(layout(call, { view: 'main', reset: true }).status, 200);
    assert.deepEqual(read(dir).views, { other: { shop: { x: 1, y: 1 } } });
    assert.equal(call('POST', '/api/undo', {}).status, 200);
    assert.deepEqual(read(dir).views.main, { shop: { x: 300, y: 120 } });
  }));

  it('refuses what it should', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    const ok = { view: 'main', moves: { shop: { x: 1, y: 1 } } };
    assert.equal(layout(call, ok, { 'x-topologue-token': 'wrong' }).status, 403);
    assert.equal(layout(call, ok, { 'content-type': 'text/plain' }).status, 415);
    assert.equal(layout(call, ok, { 'content-type': undefined as unknown as string }).status, 415);
    assert.equal(layout(call, 'x'.repeat(MAX_BODY + 1)).status, 413);
    assert.equal(layout(call, '{nope').status, 400);
    for (const bad of [null, [], { moves: {} }, { view: 5, moves: ok.moves }, { view: 'a b', moves: ok.moves }, { view: 'main' }, { view: 'main', moves: {} },
      { view: 'main', moves: [] }, { view: 'main', moves: { nope: { x: 1, y: 1 } } }, { view: 'main', moves: { shop: { x: '1', y: 1 } } }, { view: 'main', moves: { shop: { x: 1e9, y: 1 } } },
      { view: 'main', moves: { shop: null } }, { view: 'main', reset: true, moves: ok.moves }, { view: 'main', reset: 'yes' }]) {
      assert.equal(layout(call, bad).status, 400, JSON.stringify(bad));
    }
    assert.equal(existsSync(file(dir)), false, 'a refused request writes nothing');
  }));

  it('keeps a box dropped above or left of where the layout starts', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    layout(call, { view: 'main', moves: { shop: { x: -48, y: -150 } } });
    assert.deepEqual(read(dir).views.main, { shop: { x: -48, y: -150 } });
  }));

  it('keeps how a line was bent and where its text was put, merges later changes, and can take one line back', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    const routes = () => JSON.parse(readFileSync(file(dir), 'utf8')).routes as Record<string, Record<string, unknown>>;
    assert.equal(layout(call, { view: 'main', routes: { 'p->shop': { via: [[300.04, 250]], label: [10, 20] } } }).status, 200);
    assert.deepEqual(routes(), { main: { 'p->shop': { via: [[300, 250]], label: [10, 20] } } });
    layout(call, { view: 'main', routes: { 'shop->db': { label: [1, 2] } }, moves: { db: { x: 8, y: 8 } } });
    assert.deepEqual(Object.keys(routes().main!), ['p->shop', 'shop->db']);
    assert.deepEqual(read(dir).views.main, { db: { x: 8, y: 8 } });
    layout(call, { view: 'main', routes: { 'p->shop': null } });
    assert.deepEqual(Object.keys(routes().main!), ['shop->db']);
    layout(call, { view: 'main', routes: { 'shop->db': null } });
    assert.equal(JSON.parse(readFileSync(file(dir), 'utf8')).routes, undefined, 'no lines left, no routes section');
    assert.equal(call('POST', '/api/undo', {}).status, 200);
    assert.deepEqual(Object.keys(routes().main!), ['shop->db']);
    layout(call, { view: 'main', reset: true });
    assert.deepEqual(read(dir).views, {}, 'resetting a diagram puts back its lines as well as its boxes');
    assert.equal(layout(call, { view: 'main', reset: true }).status, 409);
  }));

  it('refuses a bend or a line it does not understand', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    for (const routes of [[], 5, { 'p-shop': { label: [1, 1] } }, { 'p->nope': { label: [1, 1] } }, { 'p->shop->db': { label: [1, 1] } }, { 'p->shop': 5 }, { 'p->shop': [] }, { 'p->shop': {} },
      { 'p->shop': { via: 'x' } }, { 'p->shop': { via: [[1]] } }, { 'p->shop': { via: [[1, 'a']] } }, { 'p->shop': { via: Array.from({ length: 13 }, () => [1, 1]) } }, { 'p->shop': { label: [1, 1e9] } }, { 'p->shop': { label: 5 } }]) {
      assert.equal(layout(call, { view: 'main', routes }).status, 400, JSON.stringify(routes));
    }
    assert.equal(layout(call, { view: 'main', reset: true, routes: {} }).status, 400);
    assert.equal(layout(call, { view: 'main', routes: {} }).status, 400);
    assert.equal(existsSync(file(dir)), false);
  }));

  it('shows where the lines would go for a drag or a bend without saving anything, the same way they are drawn when saved', withWorkspace(source, (dir) => {
    const { call } = server(dir);
    const ask = (body: unknown, headers?: Record<string, string>) => call('POST', '/api/layout-preview', body, headers);
    const first = ask({ view: 'main', moves: { shop: { x: 300, y: 200 } }, routes: { 'shop->db': { via: [[700, 500]] } } });
    assert.equal(first.status, 200);
    const shown = JSON.parse(first.body) as { origin: { x: number; y: number }; edges: { points: [number, number][] }[] };
    assert.deepEqual(shown.origin, { x: 32, y: 80 });
    assert.equal(shown.edges.length, 2);
    assert.equal(existsSync(file(dir)), false, 'nothing was written');
    layout(call, { view: 'main', moves: { shop: { x: 300, y: 200 } }, routes: { 'shop->db': { via: [[700, 500]] } } });
    const saved = JSON.parse(ask({ view: 'main' }).body) as typeof shown;
    assert.deepEqual(saved.edges.map((e) => e.points), shown.edges.map((e) => e.points), 'the preview of a change is the picture after it is saved');
    assert.equal(ask({ view: 'main', routes: { 'shop->db': null } }).status, 200);
    assert.equal(ask({ view: 'nope' }).status, 404);
    assert.equal(ask({ view: 'main', moves: { nope: { x: 1, y: 1 } } }).status, 400);
    assert.equal(ask({ view: 'main' }, { 'x-topologue-token': 'wrong' }).status, 403);
  }));
});
