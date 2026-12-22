/**
 * `topo serve`: a small web page on this machine for looking at a workspace and changing it.
 *
 * The page is the interactive HTML export plus an edit panel. Every change goes through
 * `applyEdits`, is shown as a diff first, and is written only when you press Save.
 * The server listens on 127.0.0.1 only and makes no outgoing connections.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { dirname, join, relative, resolve } from 'node:path';
import { ELEMENT_KINDS, LAYOUT_FILE, RELATION_TYPES, isRelationType, type Direction, type RelationType, LineIndex, MAX_VIA, allViews, applyEdits, check, loadWorkspace, nodeFileSystem, printPositions, type EditOp, type FileSystem, type Model, type Positions, type Route, type Routes } from '@topologue/core';
import { aroundDrawing, exportModel, previewConnectors } from '@topologue/interop';
import { firstRunHtml } from './editor-ui.js';
import { CSS, JS, NEW_WS_JS, anchorOf, editHint, elementHtml, neighbourhoodHtml, panelHtml } from './ui.js';

/** The paths of every element that is drawn as a box in some view of the page. */
const drawnPaths = (page: string | undefined) => new Set([...(page ?? '').matchAll(/ data-path="([^"]*)"/g)].map((m) => m[1]!));

export interface Req {
  method: string;
  url: string;
  headers: Record<string, string | undefined>;
  body: string;
}

export interface Res {
  status: number;
  type: string;
  body: string;
}

/** The most a request body may hold. Larger requests are refused. */
export const MAX_BODY = 65536;
const MAX_OPS = 50;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const text = (status: number, body: string, type = 'text/plain; charset=utf-8'): Res => ({ status, type, body });
const json = (status: number, value: unknown): Res => text(status, JSON.stringify(value), 'application/json');

/** Puts `insertion` just before the one place `marker` appears. */
export function insertBefore(doc: string, marker: string, insertion: string): string {
  const parts = doc.split(marker);
  if (parts.length !== 2) throw new Error(`expected exactly one ${marker} in the page`);
  return parts[0] + insertion + marker + parts[1];
}

/** What each kind of edit may contain. Anything else in a request is refused. */
const SHAPES: Record<string, { fields: string[]; required: number }> = {
  addRule: { fields: ['id', 'title', 'check', 'where', 'severity', 'when'], required: 5 },
  addDecision: { fields: ['path', 'affects'], required: 1 },
  addElement: { fields: ['kind', 'id', 'parent', 'title', 'description'], required: 2 },
  addView: { fields: ['id', 'type', 'scope', 'title', 'direction', 'hops', 'follow'], required: 2 },
  addRelationship: { fields: ['source', 'target', 'label', 'flow', 'async', 'type'], required: 2 },
  setProperty: { fields: ['element', 'key', 'value'], required: 3 },
  removeProperty: { fields: ['element', 'key'], required: 2 },
  removeElement: { fields: ['element'], required: 1 },
  rename: { fields: ['element', 'newId'], required: 2 },
  setTitle: { fields: ['element', 'title', 'description'], required: 1 },
};

/** Checks edits that arrived as JSON. Returns the edits, or the reason they were refused. */
export function parseOps(input: unknown): EditOp[] | string {
  if (!Array.isArray(input) || input.length === 0) return 'ops must be a list of edits';
  if (input.length > MAX_OPS) return `at most ${MAX_OPS} edits at a time`;
  const ops: EditOp[] = [];
  for (const raw of input as unknown[]) {
    const op = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const name = typeof op.op === 'string' && Object.hasOwn(SHAPES, op.op) ? op.op : undefined;
    if (!name) return 'unknown edit';
    const { fields, required } = SHAPES[name]!;
    const given = Object.keys(op).filter((k) => k !== 'op');
    const listed = (k: string) => Array.isArray(op[k]) && (op[k] as unknown[]).every((v) => typeof v === 'string');
    if (given.some((k) => !fields.includes(k) || (k === 'affects' || k === 'follow' ? !listed(k) : typeof op[k] !== (k === 'async' ? 'boolean' : 'string')))) return `${name}: only ${fields.join(', ')} are allowed, as text (async is true or false, affects is a list of names)`;
    if (fields.slice(0, required).some((k) => !op[k])) return `${name} needs ${fields.slice(0, required).join(' and ')}`;
    // The page sends how many steps as text; the language wants a number.
    if (typeof op.hops === 'string' && /^\d+$/.test(op.hops)) op.hops = Number(op.hops);
    ops.push(op as unknown as EditOp);
  }
  return ops;
}

const versionOf = (model: Model, extra = '') => {
  const hash = createHash('sha256').update(extra).update('\0');
  for (const { file } of model.files) hash.update(file.path).update('\0').update(file.text).update('\0');
  // Specs and decision records are drawn too, so a change to one of them is a change to the page. The paths are unique, so two never compare equal.
  const linked = [...model.elements.values()].flatMap((e) => [e.contract?.resolvedPath, e.decision?.resolvedPath]).filter((p): p is string => p !== undefined);
  for (const path of [...new Set(linked)].sort((a, b) => (a < b ? -1 : 1))) hash.update(path).update('\0').update(existsSync(path) ? readFileSync(path) : 'missing').update('\0');
  const layout = join(dirname(model.workspace.root), LAYOUT_FILE);
  hash.update(existsSync(layout) ? readFileSync(layout) : 'automatic').update('\0');
  return hash.digest('hex').slice(0, 16);
};
/** What the editor in the page needs to offer the right buttons: the diagrams with their types, the things in them, and the words of the language. */
export const editorData = (model: Model, drafts: string[], kept = false) => ({
  kept,
  views: allViews(model).map((v) => ({ id: v.id, title: v.title, type: v.type, scope: v.scope ?? null, empty: v.elements.length === 0 })),
  elements: [...model.elements.values()].map((e) => ({ path: e.path, kind: e.kind, title: e.title ?? e.id, parent: e.parent ?? null })),
  kinds: ELEMENT_KINDS,
  drafts,
});
const errorsOf = (model: Model) => model.diagnostics.filter((d) => d.severity === 'error').map((d) => `${d.code}: ${d.message}`);

const message = (title: string, body: string, version: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; connect-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">` +
  `<title>${esc(title)}</title><meta name="topologue-version" content="${version}"><style>body{font:16px/1.5 system-ui,sans-serif;max-width:42rem;margin:3rem auto;padding:0 1rem;color:#101c24;background:#f4f1ea}li{margin:.4rem 0}</style></head><body><h1>${esc(title)}</h1>${body}<p>Waiting for file changes (checking every 2 seconds).</p>` +
  `<script>setInterval(async()=>{try{const r=await fetch('/api/version');if((await r.json()).version!==${JSON.stringify(version)})location.reload()}catch{}},2000)</script></body></html>`;

/** The folders directly inside `dir` that hold a workspace.topo, by name. Empty if `dir` is not a folder. */
export function workspacesIn(dir: string): string[] {
  try {
    return readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(dir, d.name, 'workspace.topo'))).map((d) => d.name).sort();
  } catch {
    return [];
  }
}

/** What to call a workspace in a list: the title it gives itself, or its folder name made readable. */
export function workspaceTitle(dir: string, folder: string): string {
  try {
    const head = readFileSync(join(dir, folder, 'workspace.topo'), 'utf8').slice(0, 4096);
    const given = /^[ \t]*workspace[ \t]+[^\s"{]+[ \t]+"((?:[^"\\\n]|\\.)*)"/m.exec(head);
    if (given) return given[1]!.replace(/\\(.)/g, '$1');
  } catch { /* no readable file: use the folder name */ }
  const words = folder.replace(/[-_]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

const NAME = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;
const MAX_TITLE = 100;
/** What a new workspace starts as: a person, a system with one container, and one line between them. It draws as soon as it is saved. */
export function newWorkspaceSource(name: string, title: string): string {
  const quoted = `"${title.replace(/[\\"]/g, '\\$&')}"`;
  return `workspace ${name} ${quoted}\n\nperson user "User"\n\nsystem app "App" {\n  container web "Web"\n}\n\nuser -> app.web "uses"\n`;
}

/** The New workspace form. It starts hidden beside the selector; in an empty folder it is the whole page. */
const newWorkspaceForm = (hidden: boolean, where: string) =>
  `<style>#newws-form:not([hidden]){display:flex;flex-wrap:wrap;gap:.4rem;align-items:center;margin:.5rem 0}#newws-form.pop:not([hidden]){position:fixed;top:72px;left:50%;transform:translateX(-50%);z-index:60;width:min(560px,92vw);margin:0;padding:14px;background:var(--box,#fff);color:var(--ink,#000);border:1px solid var(--muted,#888);border-radius:10px;box-shadow:0 10px 30px rgba(0,0,0,.4);font-size:14px}</style><form id="newws-form"${hidden ? ' class="pop" hidden' : ''}>` +
  `<label>Folder name <input name="name" required maxlength="64" pattern="[A-Za-z0-9][A-Za-z0-9_\\-]*" title="Letters, digits, - and _, starting with a letter or digit" placeholder="my-shop"></label>` +
  `<label>Title <input name="title" maxlength="${MAX_TITLE}" placeholder="My shop"></label>` +
  `<button type="submit">Create</button>${hidden ? '<button type="button" id="newws-cancel">Cancel</button>' : ''}<span id="newws-error" role="alert"></span>` +
  `<p class="hint" style="flex:1 0 100%;margin:0">It is saved as a folder in <code>${esc(where)}</code>, and is there the next time you start topo serve on that folder.</p></form>`;

/** Handles one request. Everything the server does is decided here, so it can be tested without a network. */
export function createHandler(options: { workspace: string; token: string; port: number; canCreate?: boolean }): (req: Req) => Res {
  const base = resolve(options.workspace);
  /** A folder with no workspace.topo of its own but with workspaces inside it is a collection: the page has a selector to switch between them. */
  const isCollection = !existsSync(join(base, 'workspace.topo')) && !base.endsWith('.topo');
  const choices = () => workspacesIn(base);
  /** Whether this folder is a place to make new workspaces. A folder of examples is only for looking at. */
  const canCreate = isCollection && options.canCreate !== false;
  /** The workspace being shown. In a collection it starts as the first one by name. */
  let root: string | undefined = isCollection ? (choices()[0] === undefined ? undefined : join(base, choices()[0]!)) : base;
  const hosts = new Set([`127.0.0.1:${options.port}`, `localhost:${options.port}`]);
  const token = Buffer.from(options.token);
  /** Text that is being typed in the page and is not saved yet, by file. `base` is what the file said when the draft began, to notice someone else changing it. */
  const drafts = new Map<string, { text: string; base: string }>();
  /** The last text that checked out, so the page keeps its drawing while a mistake is being fixed. */
  let good = new Map<string, string>();
  const clearDrafts = () => { drafts.clear(); good = new Map(); };
  const remember = (model: Model) => { if (!errorsOf(model).length && !layoutBroken(model)) good = new Map([...drafts].map(([f, d]) => [f, d.text])); };
  /** Where the places and sizes of boxes are kept, and what the editor shows for it before there is such a file. */
  const layoutPath = () => join(rootDir(), LAYOUT_FILE);
  const STARTER = printPositions({ views: {} });
  const readDisk = (file: string) => (existsSync(file) ? readFileSync(file, 'utf8') : file === layoutPath() ? STARTER : '');
  const withDrafts: FileSystem = { ...nodeFileSystem, readFile: (p) => drafts.get(p)?.text ?? nodeFileSystem.readFile(p), exists: (p) => drafts.has(p) || nodeFileSystem.exists(p) };
  /** A positions file being typed that cannot be used: the picture keeps its last good drawing, and it cannot be saved. */
  const layoutBroken = (model: Model) => drafts.has(layoutPath()) && model.diagnostics.some((d) => d.code === 'layout-file');
  const load = () => loadWorkspace(root!, drafts.size ? { fs: withDrafts } : {});
  /** The page follows its files, and a draft's file too: if someone else changes it, the page learns of it. */
  const ver = (model: Model) => versionOf(model, [...drafts.keys()].map((f) => readDisk(f)).join('\0') + '\0' + (drafts.get(layoutPath())?.text ?? ''));
  /** What each save wrote and what it replaced, newest last, so saves can be undone and redone. Lives only as long as the server. */
  type Save = { before: Map<string, string | null>; after: Map<string, string | null> };
  const HISTORY = 50;
  let past: Save[] = [];
  let future: Save[] = [];

  const option = (n: string) => `<option value="${esc(n)}"${join(base, n) === root ? ' selected' : ''} title="${esc(n)}">${esc(workspaceTitle(base, n))}</option>`;
  const selector = (names: string[], withNew: boolean) =>
    `<form method="get" action="/" style="display:inline-flex;align-items:center;gap:.4rem;margin-right:.75rem"><label for="workspace-select">Workspace</label>` +
    `<select id="workspace-select" name="workspace" style="max-width:11rem" onchange="this.form.submit()">${names.map((n) => option(n)).join('')}</select><noscript><button>Open</button></noscript></form>` +
    (withNew ? `<button type="button" id="newws" aria-label="New workspace" title="New workspace">+ New</button>${newWorkspaceForm(true, base)}` : '');

  /** The drawn page for one version of the files. Drawing is the slow part, so a reload or a click on a box reuses it. */
  const drawn: { root?: string; version?: string; doc?: string } = {};
  const drawing = (model: Model, version: string): string | undefined => {
    if (drawn.root !== root || drawn.version !== version) Object.assign(drawn, { root, version, doc: exportModel(model, 'html').files['architecture.html'] });
    return drawn.doc;
  };

  const page = (query: string): Res => {
    const name = choices().find((n) => n === new URLSearchParams(query).get('workspace'));
    if (isCollection && name !== undefined && join(base, name) !== root) {
      root = join(base, name);
      past = [];
      future = [];
      clearDrafts();
    }
    if (root === undefined) {
      // Only a folder of workspaces can be without one, so this is always the place to make the first.
      const body = `<p>No workspace.topo was found in any folder here. Make your first workspace:</p>${newWorkspaceForm(false, base)}<meta name="topologue-token" content="${options.token}"><script>${NEW_WS_JS}</script>`;
      return text(200, message('Nothing to show', body, 'none'), 'text/html; charset=utf-8');
    }
    const live = load();
    const version = ver(live);
    const errors = errorsOf(live);
    const keep = (errors.length > 0 || layoutBroken(live)) && drafts.size > 0;
    const model = keep ? loadWorkspace(root!, { fs: { ...nodeFileSystem, readFile: (p) => good.get(p) ?? nodeFileSystem.readFile(p), exists: (p) => good.has(p) || nodeFileSystem.exists(p) } }) : live;
    if (errors.length && !keep) return text(200, message('This workspace has errors', `<p>Fix them in your files. This page reloads when you save.</p><ul>${errors.map((e) => `<li>${esc(e)}</li>`).join('')}</ul>`, version), 'text/html; charset=utf-8');
    const doc = drawing(model, keep ? `${version}:kept` : version);
    if (doc === undefined) return text(200, message('Nothing to draw yet', `<p>This workspace has nothing to draw yet.</p>${firstRunHtml(options.token)}`, version), 'text/html; charset=utf-8');
    let out = doc.replace("default-src 'none';", "default-src 'none'; connect-src 'self';");
    out = insertBefore(out, '</head>', `<meta name="topologue-token" content="${options.token}"><meta name="topologue-version" content="${version}">`);
    out = insertBefore(out, '</head>', `<style>${CSS}</style>`);
    out = insertBefore(out, '<main>', '<a class="skip" href="#inspector">Skip to the inspector</a>\n');
    if (isCollection) out = insertBefore(out, '<span class="views">', selector(choices(), canCreate));
    out = insertBefore(out, '<span class="spacer"></span>', '<button id="list-toggle" aria-controls="explorer" aria-expanded="false">List</button>');
    out = insertBefore(out, '</head>', `<script type="application/json" id="topo-data">${JSON.stringify(editorData(model, [...drafts.keys()].map((f) => relative(rootDir(), f)), keep)).replace(/</g, '\\u003c')}</script>`);
    out = insertBefore(out, '</main>', panelHtml(model, past.length > 0, drawnPaths(doc), future.length > 0));
    out = insertBefore(out, '</body>', `<script>${JS}</script>\n${canCreate ? `<script>${NEW_WS_JS}</script>\n` : ''}`);
    return text(200, out, 'text/html; charset=utf-8');
  };

  const edit = (req: Req, save: boolean): Res => {
    if (!authorised(req)) return json(403, { error: 'Missing or wrong token. Reload the page.' });
    if (drafts.size) return json(409, { error: 'Save or discard the text you are editing first.' });
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return json(415, { error: 'Send JSON.' });
    if (req.body.length > MAX_BODY) return json(413, { error: 'Request too large.' });
    let input: { ops?: unknown; version?: unknown };
    try {
      input = JSON.parse(req.body) as typeof input;
    } catch {
      return json(400, { error: 'Invalid JSON.' });
    }
    const ops = parseOps(input?.ops);
    if (typeof ops === 'string') return json(400, { error: ops });

    const model = load();
    const version = ver(model);
    if (save && input.version !== version) return json(409, { error: 'The files changed since the preview. Preview again.' });
    const result = applyEdits(model, ops);
    const original = new Map(model.files.map((f) => [f.file.path, f.file.text]));
    const changed = Object.entries(result.files).filter(([file, content]) => content !== original.get(file));
    const errors = result.errors.filter((e) => !e.startsWith('Warning: '));
    const warnings = result.errors.filter((e) => e.startsWith('Warning: '));
    if (!errors.length && !changed.length) errors.push('Nothing to change.');
    const after = loadWorkspace(root!, { fs: { ...nodeFileSystem, readFile: (p) => result.files[p] ?? nodeFileSystem.readFile(p) } });
    const before = new Set(errorsOf(model));
    const introduced = errorsOf(after).filter((e) => !before.has(e));
    const ok = !errors.length && !introduced.length;
    const report = { ok, version, diff: result.diff, errors, warnings, introduced, files: changed.length };
    if (!save) return json(200, report);
    if (!ok) return json(422, report);
    for (const [file, content] of changed) writeFileSync(file, content);
    past = [...past, { before: new Map(changed.map(([file]) => [file, original.get(file)!])), after: new Map(changed) }].slice(-HISTORY);
    future = [];
    return json(200, { ...report, version: ver(load()) });
  };

  const authorised = (req: Req) => {
    const given = Buffer.from(req.headers['x-topologue-token'] ?? '');
    return given.length === token.length && timingSafeEqual(given, token);
  };

  /** Moves one save from one list to the other: undo writes its old files back, redo writes its new files again. */
  const step = (req: Req, direction: 'undo' | 'redo'): Res => {
    if (!authorised(req)) return json(403, { error: 'Missing or wrong token. Reload the page.' });
    const undoing = direction === 'undo';
    const save = (undoing ? past : future).at(-1);
    if (!save) return json(409, { error: `Nothing to ${direction}.` });
    const [expected, written] = undoing ? [save.after, save.before] : [save.before, save.after];
    const changed = [...expected].filter(([file, content]) => (existsSync(file) ? readFileSync(file, 'utf8') : null) !== content).map(([file]) => relative(root!, file));
    if (changed.length) return json(409, { error: `These files changed after that save, so it is not ${direction === 'undo' ? 'undone' : 'redone'}: ${changed.join(', ')}. ${undoing ? 'Undo it' : 'Redo it'} by hand.` });
    for (const [file, content] of written) if (content === null) rmSync(file); else writeFileSync(file, content);
    if (undoing) { past = past.slice(0, -1); future = [...future, save]; } else { future = future.slice(0, -1); past = [...past, save]; }
    return json(200, { ok: true, version: ver(load()) });
  };

  /** Checks what the page sent about boxes and lines: where boxes go and how lines bend and where their text sits. */
  const changesOf = (model: Model, input: { moves?: unknown; routes?: unknown }): { moves: Record<string, { x: number; y: number }>; routes: Record<string, Route | null> } | string => {
    const near = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) <= 100000;
    const pair = (v: unknown): [number, number] | undefined => (Array.isArray(v) && v.length === 2 && near(v[0]) && near(v[1]) ? [v[0], v[1]] : undefined);
    const moves: Record<string, { x: number; y: number }> = {}, routes: Record<string, Route | null> = {};
    if (input.moves !== undefined) {
      if (typeof input.moves !== 'object' || input.moves === null || Array.isArray(input.moves)) return 'moves lists the boxes to place.';
      for (const [path, at] of Object.entries(input.moves)) {
        const { x, y } = (at ?? {}) as { x?: unknown; y?: unknown };
        if (!model.elements.has(path)) return `There is no ${path} to move.`;
        if (!near(x) || !near(y)) return `Give ${path} a place as numbers x and y.`;
        moves[path] = { x, y };
      }
    }
    if (input.routes !== undefined) {
      if (typeof input.routes !== 'object' || input.routes === null || Array.isArray(input.routes)) return 'routes lists the lines to change.';
      for (const [key, change] of Object.entries(input.routes)) {
        const ends = key.split('->');
        if (ends.length !== 2 || !ends.every((e) => model.elements.has(e))) return `${key} is not a line between two things in this workspace.`;
        if (change === null) { routes[key] = null; continue; }
        const { via, label } = (typeof change === 'object' && !Array.isArray(change) ? change : {}) as { via?: unknown; label?: unknown };
        const points = via === undefined ? undefined : Array.isArray(via) && via.length <= MAX_VIA ? via.map(pair) : null;
        const spot = label === undefined ? undefined : pair(label);
        if (points === null || (points !== undefined && points.some((p) => p === undefined)) || (label !== undefined && spot === undefined) || (via === undefined && label === undefined)) return `Give ${key} bends as a list of [x, y] (at most ${MAX_VIA}) and its text as [x, y].`;
        routes[key] = { ...(points?.length ? { via: points as [number, number][] } : {}), ...(spot ? { label: spot } : {}) };
      }
    }
    return { moves, routes };
  };

  /** What the page sends about the layout: parsed, or the reply that refuses it. */
  const layoutRequest = (req: Req): { model: Model; view: string; input: { moves?: unknown; routes?: unknown; reset?: unknown } } | Res => {
    if (!authorised(req)) return json(403, { error: 'Missing or wrong token. Reload the page.' });
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return json(415, { error: 'Send JSON.' });
    if (req.body.length > MAX_BODY) return json(413, { error: 'Request too large.' });
    let input: { view?: unknown; moves?: unknown; routes?: unknown; reset?: unknown } | null;
    try {
      input = JSON.parse(req.body) as typeof input;
    } catch {
      return json(400, { error: 'Invalid JSON.' });
    }
    const { view } = input ?? {};
    if (typeof view !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(view)) return json(400, { error: 'Name the diagram to arrange.' });
    return { model: load(), view, input: input! };
  };

  /** Where a box was dropped or a line was bent, or putting a diagram back to automatic placement. It all lives in topo.layout.json beside workspace.topo. */
  const arrange = (req: Req): Res => {
    const asked = layoutRequest(req);
    if ('status' in asked) return asked;
    const { model, view, input } = asked;
    if (drafts.has(layoutPath())) return json(409, { error: 'Save or discard the positions you are editing first.' });
    const { reset } = input;
    if (reset !== undefined && reset !== true) return json(400, { error: 'reset is true or left out.' });
    if (reset === true ? input.moves !== undefined || input.routes !== undefined : input.moves === undefined && input.routes === undefined) return json(400, { error: 'Send moves or routes, or reset on its own.' });
    const views: Positions = structuredClone(model.positions ?? {}), routes: Routes = structuredClone(model.routes ?? {});
    if (reset === true) {
      if (!views[view] && !routes[view]) return json(409, { error: 'That diagram is already placed automatically.' });
      delete views[view];
      delete routes[view];
    } else {
      const changes = changesOf(model, input);
      if (typeof changes === 'string') return json(400, { error: changes });
      if (!Object.keys(changes.moves).length && !Object.keys(changes.routes).length) return json(400, { error: 'Nothing to move or change.' });
      if (Object.keys(changes.moves).length) views[view] = { ...views[view], ...changes.moves };
      if (Object.keys(changes.routes).length) {
        const lines = { ...routes[view] };
        for (const [key, route] of Object.entries(changes.routes)) if (route === null) delete lines[key]; else lines[key] = route;
        if (Object.keys(lines).length) routes[view] = lines; else delete routes[view];
      }
    }
    const file = join(dirname(model.workspace.root), LAYOUT_FILE);
    const content = printPositions({ views, routes });
    past = [...past, { before: new Map([[file, existsSync(file) ? readFileSync(file, 'utf8') : null]]), after: new Map([[file, content]]) }].slice(-HISTORY);
    future = [];
    writeFileSync(file, content);
    return json(200, { ok: true, version: ver(load()) });
  };

  /** The model the preview draws from. Laying out a diagram is the slow part, so the same files share one, and a drag asks again and again. */
  let previewing: { version: string; model: Model } | undefined;
  /** The connectors of a diagram with boxes and lines changed, without saving anything, so lines can follow a drag. */
  const preview = (req: Req): Res => {
    const asked = layoutRequest(req);
    if ('status' in asked) return asked;
    const changes = changesOf(asked.model, asked.input);
    if (typeof changes === 'string') return json(400, { error: changes });
    const version = ver(asked.model);
    if (previewing?.version !== version) previewing = { version, model: asked.model };
    const shown = previewConnectors(previewing.model, asked.view, changes.moves, changes.routes);
    return shown ? json(200, shown) : json(404, { error: 'There is no such diagram.' });
  };

  /** What the page sent as JSON, or the reply that refuses it. */
  const isRes = (x: Record<string, unknown> | Res): x is Res => typeof x.status === 'number' && typeof x.body === 'string';
  const jsonBody = (req: Req): Record<string, unknown> | Res => {
    if (!authorised(req)) return json(403, { error: 'Missing or wrong token. Reload the page.' });
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return json(415, { error: 'Send JSON.' });
    if (req.body.length > MAX_BODY) return json(413, { error: 'That is too much text to edit here. Use your own editor for this file.' });
    try {
      const input = JSON.parse(req.body) as unknown;
      return typeof input === 'object' && input !== null && !Array.isArray(input) ? (input as Record<string, unknown>) : json(400, { error: 'Send a JSON object.' });
    } catch {
      return json(400, { error: 'Invalid JSON.' });
    }
  };
  const rootDir = () => (root!.endsWith('.topo') ? dirname(root!) : root!);
  /** The files of this workspace that can be edited here, with where each is on disk. Imported workspaces belong to someone else. */
  const editable = (model: Model) => [...model.files.filter((f) => !f.readOnly).map((f) => ({ name: relative(rootDir(), f.file.path), path: f.file.path })), { name: LAYOUT_FILE, path: layoutPath() }];
  /** Everything wrong or worth a note in the text as it is now, with where each thing is. */
  const problemsOf = (model: Model) => {
    const texts = new Map([...model.files.map((f): [string, LineIndex] => [f.file.path, new LineIndex(f.file.text)]), [layoutPath(), new LineIndex(drafts.get(layoutPath())?.text ?? readDisk(layoutPath()))] as [string, LineIndex]]);
    const where = (file: string, offset: number) => texts.get(file)!.position(offset);
    return check(model).map((d) => {
      const from = where(d.file, d.span.start), to = where(d.file, d.span.end);
      return {
        severity: d.code === 'layout-file' && drafts.has(d.file) ? 'error' as const : d.severity, code: d.code, message: d.message, file: relative(rootDir(), d.file), line: from.line, column: from.column,
        endLine: to.line, endColumn: to.column,
        ...(d.related ? { related: d.related.map((r) => ({ file: relative(rootDir(), r.file), line: where(r.file, r.span.start).line, message: r.message })) } : {}),
      };
    });
  };
  const changedOnDisk = (file: string) => drafts.has(file) && readDisk(file) !== drafts.get(file)!.base;

  const source = (): Res => {
    const model = load();
    const files = editable(model).map(({ name, path }) => {
      const text = drafts.get(path)?.text ?? readDisk(path);
      return { file: name, text, saved: drafts.has(path) ? readDisk(path) : text, dirty: drafts.has(path), changedOnDisk: changedOnDisk(path) };
    });
    return json(200, { files, version: ver(model) });
  };

  /** Keeps the text being typed, writes nothing, and says what is wrong with it. */
  const draft = (req: Req): Res => {
    const input = jsonBody(req);
    if (isRes(input)) return input;
    const { file, text } = input;
    if (typeof file !== 'string' || typeof text !== 'string') return json(400, { error: 'Send the file and its text.' });
    const target = editable(load()).find((f) => f.name === file);
    if (!target) return json(400, { error: `${file} is not a file of this workspace that can be edited.` });
    if (text === readDisk(target.path)) drafts.delete(target.path);
    else drafts.set(target.path, { text, base: drafts.get(target.path)?.base ?? readDisk(target.path) });
    const model = load();
    remember(model);
    const problems = problemsOf(model);
    return json(200, { ok: !problems.some((p) => p.severity === 'error'), dirty: drafts.has(target.path), problems, version: ver(model) });
  };

  /** Writes the drafts to their files, as one save that can be undone. */
  const saveDraft = (req: Req): Res => {
    const input = jsonBody(req);
    if (isRes(input)) return input;
    if (input.force !== undefined && typeof input.force !== 'boolean') return json(400, { error: 'force is true or left out.' });
    if (!drafts.size) return json(409, { error: 'Nothing to save.' });
    const mistakes = problemsOf(load()).filter((p) => p.severity === 'error');
    if (mistakes.length) return json(422, { error: `Fix ${mistakes.length} problem${mistakes.length === 1 ? '' : 's'} first. Nothing was saved.`, problems: mistakes });
    const stale = [...drafts.keys()].filter(changedOnDisk).map((f) => relative(rootDir(), f));
    if (stale.length && input.force !== true) return json(409, { error: `${stale.join(', ')} changed on disk since you began. Reload to see it, or save anyway to replace it.` });
    const files = [...drafts].map(([file, d]) => ({ file, text: d.text, before: existsSync(file) ? readDisk(file) : null }));
    for (const f of files) writeFileSync(f.file, f.text);
    past = [...past, { before: new Map(files.map((f) => [f.file, f.before])), after: new Map(files.map((f) => [f.file, f.text])) }].slice(-HISTORY);
    future = [];
    clearDrafts();
    return json(200, { ok: true, saved: files.map((f) => relative(rootDir(), f.file)), version: ver(load()) });
  };

  const discardDraft = (req: Req): Res => {
    const input = jsonBody(req);
    if (isRes(input)) return input;
    clearDrafts();
    return json(200, { ok: true, version: ver(load()) });
  };

  /** Applies cards (the same operations the old forms made) to the text being edited. Dry runs only show; the others become part of the draft. */
  const cards = (req: Req): Res => {
    const input = jsonBody(req);
    if (isRes(input)) return input;
    const asked = parseOps(input.ops);
    if (typeof asked === 'string') return json(400, { error: asked });
    /* A dry run only asks "what would this write?"; a refusal is its answer, not a failed request, so it comes back as 200 and the page is not left with an error in its console. */
    const refuse = (errors: string[]): Res => json(input.dry === true ? 200 : 422, { errors });
    const model = load();
    if (errorsOf(model).length) return refuse(['Fix the problems in the text first, then try again.']);
    /* The first saved diagram replaces the automatic ones, so keep the landscape by writing it down too. */
    const first = asked.find((o) => o.op === 'addView');
    const ops: EditOp[] = first && ![...model.elements.values()].some((e) => e.kind === 'view') && first.type !== 'landscape'
      ? [{ op: 'addView', id: 'landscape', type: 'landscape', title: 'System landscape' }, ...asked] : asked;
    const refused = ops.flatMap((o) => (o.op === 'addRelationship' && o.source === o.target ? [`${o.source} cannot connect to itself.`] : o.op === 'addRelationship' && model.relationships.some((r) => r.source === o.source && r.target === o.target && (r.label ?? '') === (o.label ?? '') && r.async === Boolean(o.async)) ? [`${o.source} already connects to ${o.target} with that text.`] : []));
    if (refused.length) return refuse(refused);
    /* One operation after another, each seeing what the ones before it wrote, so a connection can go to a box added in the same step. */
    const result: { files: Record<string, string>; diff: string; errors: string[] } = { files: {}, diff: '', errors: [] };
    let current = model;
    for (const op of ops) {
      const step = applyEdits(current, [op]);
      result.errors.push(...step.errors);
      result.diff += step.diff;
      Object.assign(result.files, step.files);
      if (step.errors.some((e) => !e.startsWith('Warning: '))) break;
      current = loadWorkspace(root!, { fs: { ...nodeFileSystem, readFile: (p) => result.files[p] ?? drafts.get(p)?.text ?? nodeFileSystem.readFile(p) } });
    }
    const errors = result.errors.filter((e) => !e.startsWith('Warning: '));
    const original = new Map(model.files.map((f) => [f.file.path, f.file.text]));
    const changed = Object.entries(result.files).filter(([file, content]) => content !== original.get(file));
    if (!errors.length && !changed.length) errors.push('Nothing to change.');
    if (errors.length) return refuse(errors);
    const warnings = result.errors.filter((e) => e.startsWith('Warning: '));
    if (input.dry === true) return json(200, { ok: true, diff: result.diff, warnings });
    for (const [file, content] of changed) drafts.set(file, { text: content, base: drafts.get(file)?.base ?? readDisk(file) });
    const next = load();
    remember(next);
    const files = changed.map(([file, content]) => {
      const before = original.get(file)!.split('\n');
      const lines = content.split('\n');
      const first = lines.findIndex((l, i) => l !== before[i]);
      return { file: relative(rootDir(), file), text: content, line: first + 1 };
    });
    return json(200, { ok: true, diff: result.diff, warnings, files, problems: problemsOf(next), version: ver(next) });
  };

  const element = (url: string): Res => {
    const path = new URLSearchParams(url.split('?')[1] ?? '').get('path') ?? '';
    const model = load();
    const shown = drawnPaths(drawing(model, ver(model)));
    const html = elementHtml(model, path, shown);
    if (html === undefined) return json(404, { error: 'No such element.' });
    const e = model.elements.get(path)!;
    return json(200, { html, anchor: anchorOf(model, path, shown) ?? null, readOnly: e.readOnly, kind: e.kind, hint: editHint(e.kind), title: e.title ?? '', description: e.description ?? '' });
  };

  /** What is within some steps of one element, as lists grouped by the kind of connection. */
  /** What the page asked to follow, or the answer to send back when it asked for something that cannot be followed. */
  const traversal = (q: URLSearchParams): { options: { direction: Direction; hops: number; follow: RelationType[] } } | { refused: Res } => {
    const direction = q.get('direction') ?? 'both', hops = q.get('hops') ?? '2', follow = (q.get('follow') ?? RELATION_TYPES.join(',')).split(',');
    if (!['uses', 'used-by', 'both'].includes(direction)) return { refused: json(400, { error: 'direction is uses, used-by or both.' }) };
    if (hops !== 'all' && !/^[1-9]\d?$/.test(hops)) return { refused: json(400, { error: "hops is a number from 1, or 'all'." }) };
    if (!follow.every(isRelationType)) return { refused: json(400, { error: `follow lists some of ${RELATION_TYPES.join(', ')}.` }) };
    return { options: { direction: direction as Direction, hops: hops === 'all' ? Infinity : Number(hops), follow: follow as RelationType[] } };
  };
  const neighbours = (url: string): Res => {
    const q = new URLSearchParams(url.split('?')[1] ?? ''), asked = traversal(q);
    if ('refused' in asked) return asked.refused;
    const html = neighbourhoodHtml(load(), q.get('path') ?? '', asked.options);
    return html === undefined ? json(404, { error: 'No such element.' }) : json(200, { html });
  };
  /** The picture of what is around one element, as the markup of one view of the page, drawn when it is asked for and not saved. */
  const around = (url: string): Res => {
    const q = new URLSearchParams(url.split('?')[1] ?? ''), asked = traversal(q);
    if ('refused' in asked) return asked.refused;
    const drawn = aroundDrawing(load(), q.get('path') ?? '', asked.options);
    return drawn === undefined ? json(404, { error: 'No such element.' }) : json(200, drawn);
  };

  /** Makes a folder with a starter workspace.topo inside the folder of workspaces, and shows it. */
  const create = (req: Req): Res => {
    if (!authorised(req)) return json(403, { error: 'Missing or wrong token. Reload the page.' });
    if (!isCollection) return json(409, { error: 'Open a folder of workspaces to make a new one here.' });
    if (!canCreate) return json(409, { error: 'New workspaces are not made here. Run topo home --init and use the workspaces folder it makes.' });
    if (!(req.headers['content-type'] ?? '').startsWith('application/json')) return json(415, { error: 'Send JSON.' });
    if (req.body.length > MAX_BODY) return json(413, { error: 'Request too large.' });
    let input: { name?: unknown; title?: unknown };
    try {
      input = JSON.parse(req.body) as typeof input;
    } catch {
      return json(400, { error: 'Invalid JSON.' });
    }
    const { name, title } = input;
    if (typeof name !== 'string' || !NAME.test(name)) return json(400, { error: 'The folder name is letters, digits, - and _, up to 64, starting with a letter or digit.' });
    if (title !== undefined && (typeof title !== 'string' || title.length > MAX_TITLE || /[\u0000-\u001f]/.test(title))) return json(400, { error: `The title is one line of at most ${MAX_TITLE} characters.` });
    if (existsSync(join(base, name))) return json(409, { error: `There is already something called ${name} here.` });
    mkdirSync(join(base, name));
    writeFileSync(join(base, name, 'workspace.topo'), newWorkspaceSource(name, title || workspaceTitle(base, name)), { flag: 'wx' });
    root = join(base, name);
    past = [];
    future = [];
    clearDrafts();
    return json(200, { ok: true, name });
  };

  return (req) => {
    if (!hosts.has(req.headers.host ?? '')) return text(403, 'Forbidden host');
    const path = req.url.split('?')[0];
    if (req.method === 'GET' && path === '/') return page(req.url.split('?')[1] ?? '');
    if (req.method === 'POST' && path === '/api/workspace') return create(req);
    if (root === undefined) return json(409, { error: 'Choose a workspace first.' });
    if (req.method === 'GET' && path === '/api/version') return json(200, { version: ver(load()) });
    if (req.method === 'GET' && path === '/api/element') return element(req.url);
    if (req.method === 'GET' && path === '/api/neighbourhood') return neighbours(req.url);
    if (req.method === 'GET' && path === '/api/around') return around(req.url);
    if (req.method === 'GET' && path === '/api/source') return source();
    if (req.method === 'POST' && path === '/api/draft') return draft(req);
    if (req.method === 'POST' && path === '/api/draft/ops') return cards(req);
    if (req.method === 'POST' && path === '/api/draft/save') return saveDraft(req);
    if (req.method === 'POST' && path === '/api/draft/discard') return discardDraft(req);
    if (req.method === 'POST' && path === '/api/layout') return arrange(req);
    if (req.method === 'POST' && path === '/api/layout-preview') return preview(req);
    if (req.method === 'POST' && path === '/api/undo') return step(req, 'undo');
    if (req.method === 'POST' && path === '/api/redo') return step(req, 'redo');
    if (req.method === 'POST' && (path === '/api/preview' || path === '/api/save')) return edit(req, path === '/api/save');
    return text(404, 'Not found');
  };
}

/** Starts listening on 127.0.0.1. The address is `http://127.0.0.1:<port>/`. */
export function startServer(options: { workspace: string; port: number; canCreate?: boolean }): { server: Server; url: string } {
  const handler = createHandler({ ...options, token: randomBytes(16).toString('hex') });
  const server = createServer((request, response) => {
    let body = '';
    request.setEncoding('utf8');
    request.on('data', (chunk: string) => {
      if (body.length <= MAX_BODY) body += chunk;
    });
    request.on('end', () => {
      const headers = Object.fromEntries(Object.entries(request.headers).map(([k, v]) => [k, Array.isArray(v) ? v.join(', ') : v]));
      const res = handler({ method: request.method!, url: request.url!, headers, body });
      response.writeHead(res.status, {
        'content-type': res.type, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer',
      });
      response.end(res.body);
    });
  });
  server.listen(options.port, '127.0.0.1');
  return { server, url: `http://127.0.0.1:${options.port}/` };
}
