import type { ElementStatement, PropertyStatement, Ref, RelationshipStatement, SourceFile, Statement, Value } from './ast.js';
import { loadContract } from './contracts.js';
import type { Diagnostic, Severity, Span } from './diagnostics.js';
import { expandGlob, memoryFileSystem, nodeFileSystem, type FileSystem } from './fs.js';
import {
  ACTOR_KINDS, CONTRACT_KINDS, ORG_KINDS, SOFTWARE_KINDS, joinPath, parentPath,
  type Element, type LoadedFile, type Model, type PropValue, type RefUse, type Relationship, type WorkspaceInfo,
} from './model.js';
import { parse } from './parser.js';
import { parseCondition } from './rules.js';
import { LAYOUT_FILE, loadPositions } from './positions.js';
import { SHAPES, SHAPE_GLYPHS, inferShape } from './icons.js';
import { NOTATION_SHAPES } from './notation.js';
import { loadIconPack } from './iconpack.js';
import { isRelationType, RELATION_TYPES } from './relations.js';
import { KNOWN_PROPERTIES, VISIBILITIES, Vocabulary, type ElementGroup, type ElementKindInfo, type Visibility } from './vocabulary.js';

export interface LoadOptions {
  fs?: FileSystem;
  /** Read OpenAPI/AsyncAPI files to list contract members (default true). */
  readContracts?: boolean;
}

const DEFAULT_SHAPES: Record<string, string> = {
  person: 'person', external: 'system', system: 'system', container: 'service', component: 'component',
  website: 'browser', library: 'component', datastore: 'database', queue: 'queue', api: 'api', events: 'topic',
  region: 'region', zone: 'az', cluster: 'k8s-cluster', node: 'vm', database: 'database', function: 'function', deployment: 'cloud',
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Loads a workspace from a directory (containing `workspace.topo`) or a single `.topo` file. */
export function loadWorkspace(path: string, options: LoadOptions = {}): Model {
  const fs = options.fs ?? nodeFileSystem;
  const diagnostics: Diagnostic[] = [];
  const rootFile = fs.isDirectory(path) ? fs.resolve(path, 'workspace.topo') : fs.resolve(path);
  const info: WorkspaceInfo = { root: rootFile, imports: [] };
  const files: LoadedFile[] = [];
  const vocabulary = new Vocabulary();
  if (!fs.exists(rootFile)) {
    diagnostics.push({ severity: 'error', code: 'workspace-not-found', message: `No workspace.topo found at ${path}`, file: rootFile, span: { start: 0, end: 0 } });
    return emptyModel(info, diagnostics);
  }
  loadInto(fs, rootFile, '', false, files, diagnostics, info, vocabulary, new Set());
  const model = buildModel(files, info, diagnostics, vocabulary, fs, options.readContracts ?? true);
  if (info.icons !== undefined) model.iconPack = loadIconPack(fs, info.icons, rootFile, model.diagnostics);
  const layout = loadPositions(fs, fs.resolve(fs.dirname(rootFile), LAYOUT_FILE), model.diagnostics);
  if (layout !== undefined) Object.assign(model, { positions: layout.views, routes: layout.routes, sizes: layout.sizes });
  return model;
}

/** Builds a model from in-memory sources (handy for editors, tests and the MCP server). */
export function loadSources(sources: Record<string, string>, root = '/workspace/workspace.topo', options: LoadOptions = {}): Model {
  return loadWorkspace(root, { ...options, fs: options.fs ?? memoryFileSystem(sources) });
}

function emptyModel(workspace: WorkspaceInfo, diagnostics: Diagnostic[]): Model {
  return { workspace, elements: new Map(), relationships: [], placements: [], refs: [], files: [], diagnostics };
}

/** Reads vocabulary extensions from a parsed workspace file. */
function vocabularyFrom(file: SourceFile): ElementKindInfo[] {
  const out: ElementKindInfo[] = [];
  const visit = (sts: Statement[]) => {
    for (const st of sts) {
      if ((st.type === 'element' && st.kind === 'vocabulary') || (st.type === 'property' && st.key === 'vocabulary')) {
        for (const inner of st.body?.statements ?? []) {
          if (inner.type === 'property' && inner.key === 'element' && inner.values[0]?.type === 'ref') {
            const kind = inner.values[0].ref.text;
            const named = Object.fromEntries(inner.named.map((n) => [n.name, valueText(n.value)]));
            out.push({ kind, group: (named.group as ElementGroup) ?? 'software', backstage: named.exports?.replace(/^backstage:/, '') });
          }
        }
      }
      if (st.type === 'element' && st.kind === 'workspace' && st.body) visit(st.body.statements);
    }
  };
  visit(file.statements);
  return out;
}

function loadInto(
  fs: FileSystem, file: string, prefix: string, readOnly: boolean, files: LoadedFile[], diagnostics: Diagnostic[],
  info: WorkspaceInfo, vocabulary: Vocabulary, visiting: Set<string>,
): void {
  if (visiting.has(file)) return;
  visiting.add(file);
  let text: string;
  try {
    text = fs.readFile(file);
  } catch (e) {
    diagnostics.push({ severity: 'error', code: 'file-unreadable', message: (e as Error).message, file, span: { start: 0, end: 0 } });
    return;
  }
  // First pass with the current vocabulary to discover extensions, then reparse if any.
  let parsed = parse(text, file, vocabulary);
  const extra = vocabularyFrom(parsed.file);
  if (extra.length) {
    for (const k of extra) vocabulary.add(k);
    parsed = parse(text, file, vocabulary);
  }
  diagnostics.push(...parsed.diagnostics);
  const dir = fs.dirname(file);
  files.push({ file: parsed.file, prefix, dir, readOnly });

  const handleImport = (st: Statement) => {
    if (st.type !== 'import') return;
    if (st.alias) {
      const location = st.location;
      const entry = { alias: joinPath(prefix, st.alias), location, supported: true } as WorkspaceInfo['imports'][number];
      if (prefix === '') info.imports.push(entry);
      if (/^git\+|^https?:/.test(location)) {
        entry.supported = false;
        diagnostics.push({ severity: 'warning', code: 'unsupported-import', message: `Remote workspace imports (${location}) are not supported yet; use a local path or a checked-out copy`, file, span: st.locationSpan });
        return;
      }
      const target = fs.resolve(dir, location);
      const wsFile = fs.isDirectory(target) ? fs.resolve(target, 'workspace.topo') : target;
      if (!fs.exists(wsFile)) {
        diagnostics.push({ severity: 'error', code: 'import-not-found', message: `Imported workspace not found: ${location}`, file, span: st.locationSpan });
        return;
      }
      entry.resolved = wsFile;
      loadInto(fs, wsFile, joinPath(prefix, st.alias), true, files, diagnostics, info, vocabulary, visiting);
      return;
    }
    const matches = expandGlob(fs, dir, st.location).filter((m) => m !== file);
    if (!matches.length) diagnostics.push({ severity: 'warning', code: 'import-empty', message: `Import matched no files: ${st.location}`, file, span: st.locationSpan });
    for (const m of matches) loadInto(fs, m, prefix, readOnly, files, diagnostics, info, vocabulary, visiting);
  };
  for (const st of parsed.file.statements) {
    handleImport(st);
    if (st.type === 'element' && st.kind === 'workspace') {
      if (prefix === '') {
        info.id = st.id;
        info.title = st.title;
      }
      for (const inner of st.body?.statements ?? []) {
        handleImport(inner);
        if (prefix === '' && inner.type === 'property' && inner.key === 'version') info.version = String(valueJSON(inner.values[0]));
        if (prefix === '' && inner.type === 'property' && inner.key === 'uuid') {
          const only = inner.values.length === 1 ? inner.values[0]! : undefined;
          const text = only?.type === 'string' ? only.value : '';
          if (UUID.test(text)) info.uuid = text.toLowerCase();
          else diagnostics.push({ severity: 'error', code: 'invalid-workspace-uuid', message: 'The workspace uuid must be a UUID in quotes, such as uuid "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f"', file, span: inner.keySpan });
        }
        if (prefix === '' && inner.type === 'property' && inner.key === 'icons') info.icons = fs.resolve(fs.dirname(file), String(valueJSON(inner.values[0])));
      }
    }
  }
}

// ---------------------------------------------------------------------------------------------
// Model building
// ---------------------------------------------------------------------------------------------

/** Words in a value that is one word or a list of words. */
const words = (v: Value | undefined): string[] => (v?.type === 'list' ? v.items.flatMap(words) : v?.type === 'ref' ? [v.ref.text] : v?.type === 'string' ? [v.value] : []);
const valueText = (v: Value | undefined): string | undefined => {
  if (!v) return undefined;
  if (v.type === 'string') return v.value;
  if (v.type === 'ref') return v.ref.text;
  if (v.type === 'number' || v.type === 'bool') return String(v.value);
  return undefined;
};

const valueJSON = (v: Value | undefined): PropValue => {
  if (!v) return '';
  switch (v.type) {
    case 'string': return v.value;
    case 'number': return v.value;
    case 'bool': return v.value;
    case 'ref': return v.ref.text;
    case 'list': return v.items.map(valueJSON);
  }
};

interface PendingRef {
  file: string;
  ref: Ref;
  scope: string;
  prefix: string;
  role: RefUse['role'];
  apply: (resolved: string | undefined, member?: string) => void;
}

const VIEW_TYPES = ['landscape', 'context', 'container', 'component', 'dynamic', 'deployment', 'neighbourhood'];
const SCOPED_VIEWS = new Set(['context', 'container', 'component', 'dynamic', 'neighbourhood']);
const DIRECTIONS = ['uses', 'used-by', 'both'];

class Builder {
  readonly elements = new Map<string, Element>();
  readonly relationships: Relationship[] = [];
  readonly placements: Model['placements'] = [];
  readonly refs: RefUse[] = [];
  private readonly pending: PendingRef[] = [];
  private readonly ownerRefs = new Map<string, Ref>();
  private anon = 0;

  constructor(
    private readonly diagnostics: Diagnostic[],
    private readonly vocab: Vocabulary,
    private readonly fs: FileSystem,
    private readonly readContracts: boolean,
  ) {}

  /** `direction`, `hops` and `follow` of a neighbourhood view. */
  viewTraversal(view: NonNullable<Element['view']>, key: 'direction' | 'hops' | 'follow', first: Value | undefined, file: string, span: Span): void {
    if (key === 'direction') {
      const word = valueText(first) ?? '';
      if (DIRECTIONS.includes(word)) view.direction = word;
      else this.diag('error', 'invalid-view-direction', `direction must be one of ${DIRECTIONS.join(', ')}`, file, span);
    } else if (key === 'hops') {
      const word = valueText(first) ?? '', count = Number(word);
      if (word === 'all') view.hops = 'all';
      else if (first?.type === 'number' && Number.isInteger(count) && count >= 1) view.hops = count;
      else this.diag('error', 'invalid-view-hops', "hops must be a whole number from 1, or 'all'", file, span);
    } else {
      const list = words(first), bad = list.filter((w) => !isRelationType(w));
      if (bad.length || !list.length) this.diag('error', 'invalid-view-follow', `follow must list some of ${RELATION_TYPES.join(', ')}`, file, span);
      else view.follow = list;
    }
  }

  diag(severity: Severity, code: string, message: string, file: string, span: Span, related?: Diagnostic['related']) {
    this.diagnostics.push({ severity, code, message, file, span, related });
  }

  visitFile(lf: LoadedFile) {
    this.visitStatements(lf, lf.file.statements, lf.prefix, undefined, undefined);
  }

  /**
   * @param scope    path of the enclosing element ('' or the workspace prefix at top level)
   * @param parent   enclosing element path (undefined at top level)
   * @param context  enclosing special element (flow/deployment/rule/view/decision/schema)
   */
  private visitStatements(lf: LoadedFile, statements: Statement[], scope: string, parent: string | undefined, context: Element | undefined) {
    let step = 0;
    for (const st of statements) {
      if (st.type === 'import') continue;
      if (st.type === 'element') {
        if (st.kind === 'workspace' || st.kind === 'vocabulary') {
          if (st.kind === 'workspace' && st.body) this.visitStatements(lf, st.body.statements.filter((s) => s.type !== 'property' || (s.key !== 'version' && s.key !== 'uuid')), scope, parent, context);
          continue;
        }
        this.visitElement(lf, st, scope, parent, context);
      } else if (st.type === 'relationship') {
        const isFlowStep = context?.kind === 'flow';
        this.visitRelationship(lf, st, scope, isFlowStep ? context : undefined, isFlowStep ? ++step : undefined);
      } else if (st.type === 'field') {
        if (context?.kind !== 'schema') {
          this.diag('error', 'field-outside-schema', 'Fields (name: type) are only allowed inside a schema', lf.file.path, st.span);
          continue;
        }
        (context.fields ??= []).push({
          name: st.name, type: st.fieldType.name, array: st.fieldType.array, modifiers: st.modifiers,
          named: Object.fromEntries(st.named.map((n) => [n.name, valueJSON(n.value)])),
        });
      } else if (st.type === 'property') {
        this.visitProperty(lf, st, scope, context);
      }
    }
  }

  private visitElement(lf: LoadedFile, st: ElementStatement, scope: string, parent: string | undefined, context: Element | undefined) {
    const kind = st.kind;
    const info = this.vocab.info(kind);
    const isOrg = ORG_KINDS.has(kind);
    let id = st.id;
    if (!id) {
      if (kind === 'decision' && st.title) id = 'adr-' + (st.title.split('/').pop() ?? 'decision').replace(/\.md$/i, '').replace(/[^A-Za-z0-9_-]/g, '-');
      else id = `${kind}-${++this.anon}`;
    }
    // Org units form a global namespace (not prefixed by the workspace alias) so federated
    // workspaces can declare their part of the same enterprise.
    const parentEl = parent ? this.elements.get(parent) : undefined;
    const base = isOrg ? (parentEl && ORG_KINDS.has(parentEl.kind) ? parent : '') : (parent ?? lf.prefix);
    const path = joinPath(base, id);
    const location = { file: lf.file.path, span: st.span };
    const existing = this.elements.get(path);
    if (existing) {
      const mergeable = isOrg && existing.kind === kind && ['enterprise', 'org', 'domain'].includes(kind);
      if (!mergeable) {
        this.diag('error', 'duplicate-id', `'${path}' is already defined`, lf.file.path, st.idSpan ?? st.kindSpan, [
          { file: existing.location.file, span: existing.location.span, message: 'first defined here' },
        ]);
        return;
      }
      if (!existing.title && st.title) existing.title = st.title;
      if (st.body) this.visitStatements(lf, st.body.statements, path, path, existing);
      return;
    }
    const el: Element = {
      path, id, kind, group: info?.group, title: st.title, description: st.description,
      parent: isOrg ? (base || undefined) : parent, children: [], workspace: lf.prefix, readOnly: lf.readOnly, provided: st.provides,
      properties: {}, location, ownerExplicit: false, visibility: 'internal', tags: [],
    };
    if (kind === 'decision' && st.title) {
      const resolvedPath = this.fs.resolve(lf.dir, st.title);
      el.decision = { path: st.title, resolvedPath, found: false, deciders: [], affects: [] };
      el.title = undefined;
      this.readDecision(el, lf, st);
    }
    if (kind === 'rule') el.title = st.title;
    if (kind === 'view') el.view = { type: 'container', include: [], exclude: [] };
    if (st.values.length || st.named.length) {
      for (const n of st.named) el.properties[n.name] = [valueJSON(n.value)];
    }
    this.elements.set(path, el);
    const parentForChildren = el.parent ? this.elements.get(el.parent) : undefined;
    parentForChildren?.children.push(path);
    if (st.provides && !CONTRACT_KINDS.has(kind)) this.diag('warning', 'provides-non-contract', `'provides' is meant for contracts (api, events, schema), not '${kind}'`, lf.file.path, st.kindSpan);
    if (st.body) this.visitStatements(lf, st.body.statements, path, path, el);
  }

  private readDecision(el: Element, lf: LoadedFile, st: ElementStatement) {
    const d = el.decision!;
    if (!this.fs.exists(d.resolvedPath)) {
      this.diag('warning', 'missing-decision-file', `Decision record not found: ${d.path}`, lf.file.path, st.span);
      return;
    }
    d.found = true;
    const text = this.fs.readFile(d.resolvedPath);
    const fm = /^---\n([\s\S]*?)\n---/.exec(text);
    if (fm) {
      const m = (k: string) => new RegExp(`^${k}:\\s*(.+)$`, 'm').exec(fm[1]!)?.[1]?.trim().replace(/^["']|["']$/g, '');
      d.status = m('status');
      d.date = m('date');
      d.title = m('title');
      d.deciders = (m('deciders') ?? '').replace(/^\[|\]$/g, '').split(',').map((x) => x.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    }
    d.summary = /^##\s*Decision\s*\n+([^\n#][^\n]*)/im.exec(text)?.[1]?.trim();
    d.title ??= /^#\s+(.+)$/m.exec(text)?.[1]?.trim();
    d.status ??= /^##\s*Status\s*\n+\s*([^\n]+)/im.exec(text)?.[1]?.trim();
    el.title = d.title;
  }

  private visitRelationship(lf: LoadedFile, st: RelationshipStatement, scope: string, flow: Element | undefined, step: number | undefined) {
    const rel: Relationship = {
      id: '', source: '', target: '', arrow: st.arrow, async: st.arrow === '~>', label: st.label,
      properties: Object.fromEntries(st.named.map((n) => [n.name, valueJSON(n.value)])),
      flow: flow?.path, step, workspace: lf.prefix, location: { file: lf.file.path, span: st.span },
    };
    for (const inner of st.body?.statements ?? []) {
      if (inner.type === 'property') rel.properties[inner.key] = inner.values.length === 1 ? valueJSON(inner.values[0]) : inner.values.map(valueJSON);
    }
    if (rel.properties.async === true) rel.async = true;
    this.relationships.push(rel);
    const resolveScope = flow ? parentPath(flow.path) || lf.prefix : scope;
    this.pending.push({ file: lf.file.path, ref: st.source, scope: resolveScope, prefix: lf.prefix, role: 'source', apply: (p) => (rel.source = p ?? '') });
    this.pending.push({ file: lf.file.path, ref: st.target, scope: resolveScope, prefix: lf.prefix, role: 'target', apply: (p, m) => { rel.target = p ?? ''; rel.member = m; } });
  }

  private visitProperty(lf: LoadedFile, st: PropertyStatement, scope: string, context: Element | undefined) {
    const el = context;
    const key = st.key;
    if (!el) {
      if (key !== 'version' && key !== 'icons') this.diag('warning', 'property-outside-element', `Property '${key}' is not inside an element`, lf.file.path, st.keySpan);
      return;
    }
    if (!KNOWN_PROPERTIES.has(key) && !key.startsWith('x-') && key !== 'icons') {
      this.diag('warning', 'unknown-property', `Unknown property '${key}' on ${el.kind}`, lf.file.path, st.keySpan);
    }
    const first = st.values[0];
    switch (key) {
      case 'owner':
        if (first?.type === 'ref') {
          this.ownerRefs.set(el.path, first.ref);
          this.pending.push({ file: lf.file.path, ref: first.ref, scope, prefix: lf.prefix, role: 'owner', apply: (p) => { if (p) { el.owner = p; el.ownerExplicit = true; } } });
        } else this.diag('error', 'invalid-owner', 'owner must reference a pod or team', lf.file.path, st.span);
        return;
      case 'run': {
        if (first?.type !== 'ref') {
          this.diag('error', 'invalid-run', 'run must reference a software element', lf.file.path, st.span);
          return;
        }
        const replicas = st.named.find((n) => n.name === 'replicas');
        const text = (name: string) => { const v = st.named.find((n) => n.name === name)?.value; return v?.type === 'string' ? v.value : undefined; };
        const placement = { node: el.path, element: '', replicas: replicas?.value.type === 'number' ? replicas.value.value : undefined, scaling: text('scaling'), size: text('size'), location: { file: lf.file.path, span: st.span } };
        this.placements.push(placement);
        this.pending.push({ file: lf.file.path, ref: first.ref, scope: lf.prefix, prefix: lf.prefix, role: 'run', apply: (p) => (placement.element = p ?? '') });
        return;
      }
      case 'affects': {
        const refs = first?.type === 'list' ? first.items : st.values;
        for (const v of refs) {
          if (v.type !== 'ref') continue;
          this.pending.push({ file: lf.file.path, ref: v.ref, scope: lf.prefix, prefix: lf.prefix, role: 'affects', apply: (p) => { if (p && el.decision) el.decision.affects.push(p); } });
        }
        return;
      }
      case 'scope':
        if (el.view && first?.type === 'ref') {
          this.pending.push({ file: lf.file.path, ref: first.ref, scope: lf.prefix, prefix: lf.prefix, role: 'scope', apply: (p) => { if (el.view) el.view.scope = p ?? first.ref.text; } });
        }
        return;
      case 'deny':
      case 'require': {
        if (el.kind !== 'rule') break;
        const m = /^(relationship|element)\s+(?:when\s+(.+?)\s+)?where\s+(.+)$/s.exec(st.raw);
        if (!m) {
          this.diag('error', 'invalid-rule', `Expected '${key} relationship|element [when <filter>] where <condition>'`, lf.file.path, st.span);
          return;
        }
        el.rule = { mode: key, subject: m[1] as 'relationship' | 'element', when: m[2], where: m[3]!, severity: el.rule?.severity ?? 'error' };
        return;
      }
      case 'severity':
        if (el.kind === 'rule') {
          const sev = valueText(first) as 'error' | 'warning' | 'info';
          if (!['error', 'warning', 'info'].includes(sev)) {
            this.diag('error', 'invalid-rule', 'severity must be error, warning or info', lf.file.path, st.span);
            return;
          }
          if (el.rule) el.rule.severity = sev;
          else el.rule = { mode: 'deny', subject: 'relationship', where: 'false', severity: sev };
          el.properties.severity = [sev];
          return;
        }
        break;
      case 'include':
      case 'exclude':
        if (el.view) {
          el.view[key].push(st.raw);
          return;
        }
        break;
      case 'direction':
      case 'hops':
      case 'follow':
        if (el.view) {
          this.viewTraversal(el.view, key, first, lf.file.path, st.span);
          return;
        }
        break;
      case 'type':
      case 'preset':
        if (el.view) {
          const value = valueText(first) ?? '';
          if (key === 'type' && !VIEW_TYPES.includes(value)) this.diag('error', 'invalid-view-type', `view type must be one of ${VIEW_TYPES.join(', ')}`, lf.file.path, st.span);
          else el.view[key] = value;
          return;
        }
        break;
    }
    // Contracts: openapi/asyncapi/jsonschema file references
    if ((key === 'openapi' || key === 'asyncapi' || key === 'jsonschema') && first?.type === 'string') {
      const resolved = this.fs.resolve(lf.dir, first.value);
      if (this.readContracts) {
        const { info, error } = loadContract(this.fs, key, first.value, resolved);
        el.contract = info;
        if (error) this.diag('error', 'missing-contract-file', error, lf.file.path, first.span);
      } else el.contract = { format: key, path: first.value, resolvedPath: resolved, loaded: false, members: [], schemas: [], events: [], operations: [] };
    }
    const values = st.values.map(valueJSON);
    if (values.length === 1 && Array.isArray(values[0])) el.properties[key] = values[0] as PropValue[];
    else el.properties[key] = values;
    for (const n of st.named) el.properties[`${key}.${n.name}`] = [valueJSON(n.value)];
  }

  /** Resolves a reference from a scope: innermost scope first, then outwards, then the global root. */
  resolve(ref: Ref, scope: string): { path?: string; member?: string } {
    const names = ref.segments.map((s) => s.name);
    const tryPath = (base: string, segs: string[]) => {
      const p = joinPath(base, segs.join('.'));
      return this.elements.has(p) ? p : undefined;
    };
    const scopes: string[] = [];
    for (let s = scope; ; s = parentPath(s)) {
      scopes.push(s);
      if (!s) break;
    }
    // quoted trailing segments are always members
    let quotedFrom = names.length;
    while (quotedFrom > 0 && ref.segments[quotedFrom - 1]!.quoted) quotedFrom--;
    for (let cut = quotedFrom; cut >= 1; cut--) {
      const head = names.slice(0, cut);
      const rest = names.slice(cut);
      for (const s of scopes) {
        const p = tryPath(s, head);
        if (!p) continue;
        if (!rest.length) return { path: p };
        const el = this.elements.get(p)!;
        if (CONTRACT_KINDS.has(el.kind)) return { path: p, member: rest.join('.') };
        break;
      }
    }
    return {};
  }

  resolveAll() {
    for (const pr of this.pending) {
      const { path, member } = this.resolve(pr.ref, pr.scope);
      this.refs.push({ file: pr.file, ref: pr.ref, scope: pr.scope, role: pr.role, resolved: path, member });
      if (!path) {
        const hint = this.suggest(pr.ref.text);
        this.diag('error', 'unresolved-reference', `Cannot resolve '${pr.ref.text}'${hint ? ` (did you mean '${hint}'?)` : ''}`, pr.file, pr.ref.span);
      } else if (pr.role === 'owner') {
        const target = this.elements.get(path)!;
        if (!this.vocab.info(target.kind)?.owningUnit) {
          this.diag('error', 'invalid-owner', `owner must be a pod or team, but '${pr.ref.text}' is a ${target.kind}`, pr.file, pr.ref.span);
          pr.apply(undefined);
          continue;
        }
      }
      pr.apply(path, member);
    }
    this.relationships.forEach((r, i) => (r.id = `${r.source}${r.async ? '~>' : '->'}${r.target}${r.member ? `#${r.member}` : ''}${r.flow ? `@${r.flow}:${r.step}` : ''}#${i}`));
  }

  private suggest(text: string): string | undefined {
    const last = text.split('.').pop()!;
    let best: string | undefined;
    let bestScore = Infinity;
    for (const p of this.elements.keys()) {
      const id = p.split('.').pop()!;
      const d = levenshtein(id, last);
      if (d < bestScore && d <= Math.max(2, Math.floor(last.length / 3))) {
        best = p;
        bestScore = d;
      }
    }
    return best;
  }

  /** Ownership inheritance, org derivation, visibility, tags and other derived attributes. */
  derive() {
    const byPath = this.elements;
    const ancestorOfKind = (path: string | undefined, kinds: string[]): string | undefined => {
      for (let p = path; p; p = byPath.get(p)!.parent) if (kinds.includes(byPath.get(p)!.kind)) return p;
      return undefined;
    };
    // Order by depth so parents are derived before children.
    const ordered = [...byPath.values()].sort((a, b) => a.path.split('.').length - b.path.split('.').length);
    for (const el of ordered) {
      const parent = el.parent ? byPath.get(el.parent) : undefined;
      if (ORG_KINDS.has(el.kind)) {
        el.pod = ancestorOfKind(el.path, ['pod', 'team']);
        el.owner = el.pod;
      } else if (!el.owner && parent && !ORG_KINDS.has(parent.kind)) el.owner = parent.owner;
      const ownerUnit = ORG_KINDS.has(el.kind) ? el.path : el.owner;
      el.pod ??= ancestorOfKind(ownerUnit, ['pod', 'team']);
      el.domain = ancestorOfKind(ownerUnit, ['domain']);
      el.org = ancestorOfKind(ownerUnit, ['org']);
      el.enterprise = ancestorOfKind(ownerUnit, ['enterprise']);
      el.system = ancestorOfKind(el.path, ['system', 'external']);
      const vis = el.properties.visibility?.[0];
      if (typeof vis === 'string') {
        if ((VISIBILITIES as readonly string[]).includes(vis)) el.visibility = vis as Visibility;
        else this.diag('error', 'invalid-visibility', `visibility must be one of ${VISIBILITIES.join(', ')}`, el.location.file, el.location.span);
      } else if (parent && !ORG_KINDS.has(parent.kind)) el.visibility = parent.visibility;
      el.tags = (el.properties.tags ?? []).map(String);
      const tech = el.properties.technology?.[0];
      if (tech !== undefined) el.technology = String(tech);
      const life = el.properties.lifecycle?.[0];
      if (life !== undefined) el.lifecycle = String(life);
      const icon = el.properties.icon?.[0];
      if (icon !== undefined) el.icon = String(icon).replace(/^(\w+)\./, '$1:');
      const shape = el.properties.shape?.[0];
      el.shape = shape !== undefined ? String(shape) : inferShape(el.icon, el.technology) ?? DEFAULT_SHAPES[el.kind];
      if (shape !== undefined && !Object.hasOwn(SHAPE_GLYPHS, el.shape) && !NOTATION_SHAPES.includes(el.shape)) {
        const close = [...SHAPES, ...NOTATION_SHAPES].filter((s) => levenshtein(s, el.shape!) <= 3).slice(0, 3);
        this.diag('warning', 'unknown-shape', `'${el.shape}' is not a shape Topologue draws${close.length ? ` (did you mean ${close.map((s) => `'${s}'`).join(', ')}?)` : ''}; the shapes are ${[...SHAPES, ...NOTATION_SHAPES].join(', ')}`, el.location.file, el.location.span);
      }
    }
    for (const el of ordered) {
      if (!el.view) continue;
      if (!el.view.scope && SCOPED_VIEWS.has(el.view.type)) this.diag('warning', 'view-without-scope', `a ${el.view.type} view draws nothing without 'scope'`, el.location.file, el.location.span);
      for (const condition of [...el.view.include, ...el.view.exclude]) {
        try {
          parseCondition(condition);
        } catch (e) {
          this.diag('error', 'invalid-condition', (e as Error).message, el.location.file, el.location.span);
        }
      }
    }
    // Missing owners: report only at the top of each unowned subtree.
    for (const el of ordered) {
      if (!SOFTWARE_KINDS.has(el.kind) || el.owner) continue;
      const parent = el.parent ? byPath.get(el.parent) : undefined;
      if (parent && SOFTWARE_KINDS.has(parent.kind) && !parent.owner) continue;
      this.diag('warning', 'missing-owner', `${el.kind} '${el.path}' has no owner (add 'owner <pod>')`, el.location.file, el.location.span);
    }
  }
}

export function levenshtein(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0]!;
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j]!;
      dp[j] = Math.min(dp[j]! + 1, dp[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length]!;
}

function buildModel(files: LoadedFile[], workspace: WorkspaceInfo, diagnostics: Diagnostic[], vocabulary: Vocabulary, fs: FileSystem, readContracts: boolean): Model {
  const b = new Builder(diagnostics, vocabulary, fs, readContracts);
  // Org structure first, so software in any file can reference pods declared anywhere.
  for (const lf of files) b.visitFile(lf);
  b.resolveAll();
  b.derive();
  const model: Model = { workspace, elements: b.elements, relationships: b.relationships, placements: b.placements, refs: b.refs, files, diagnostics };
  builtInChecks(model);
  return model;
}

/** Built-in rules: visibility across orgs, unknown contract members, sync cycles. */
function builtInChecks(model: Model): void {
  const { elements, diagnostics } = model;
  const actor = (e: Element | undefined) => !e || ACTOR_KINDS.has(e.kind);
  const seen = new Set<string>();
  for (const r of model.relationships) {
    const s = elements.get(r.source);
    const t = elements.get(r.target);
    if (!s || !t || r.flow) continue;
    const written = r.properties.type;
    if (written !== undefined && !isRelationType(Array.isArray(written) ? written[0] : written)) {
      diagnostics.push({ severity: 'error', code: 'invalid-relation-type', message: `'${r.source}' to '${r.target}': type must be one of ${RELATION_TYPES.join(', ')}`, file: r.location.file, span: r.location.span });
    }
    if (r.member && t.contract?.loaded && !t.contract.members.includes(r.member)) {
      diagnostics.push({ severity: 'warning', code: 'unknown-contract-member', message: `'${r.member}' is not in ${t.contract.path}`, file: r.location.file, span: r.location.span });
    }
    if (actor(s) || actor(t)) continue;
    const key = `${r.source}|${r.target}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const vis = t.visibility;
    const msg = (why: string) => diagnostics.push({ severity: 'error', code: 'visibility-violation', message: `${r.source} → ${r.target}: ${why}`, file: r.location.file, span: r.location.span });
    if (vis === 'public') continue;
    if (!s.org || !t.org) continue;
    if (vis === 'partner' && s.org !== t.org && r.properties.agreement === undefined) msg(`'${r.target}' is partner-visible; a cross-org dependency (${s.org} → ${t.org}) needs an 'agreement'`);
    if (vis === 'internal' && s.org !== t.org) msg(`'${r.target}' is internal to ${t.org}; ${s.org} may not depend on it`);
    if (vis === 'private' && s.domain !== t.domain) msg(`'${r.target}' is private to ${t.domain}; ${s.domain ?? 'another domain'} may not depend on it`);
  }
  // Sync dependency cycles between software elements (contracts collapse to their provider).
  const provider = (p: string) => {
    const e = elements.get(p);
    return e && CONTRACT_KINDS.has(e.kind) && e.parent ? e.parent : p;
  };
  const adj = new Map<string, Set<string>>();
  for (const r of model.relationships) {
    if (r.async || r.flow || !r.source || !r.target) continue;
    const a = provider(r.source);
    const b = provider(r.target);
    if (a === b) continue;
    if (!adj.has(a)) adj.set(a, new Set());
    adj.get(a)!.add(b);
  }
  for (const scc of tarjan(adj)) {
    if (scc.length < 2) continue;
    const first = elements.get(scc[0]!)!;
    diagnostics.push({ severity: 'warning', code: 'sync-cycle', message: `Synchronous dependency cycle: ${scc.join(' → ')} → ${scc[0]}`, file: first.location.file, span: first.location.span });
  }
}

function tarjan(adj: Map<string, Set<string>>): string[][] {
  let index = 0;
  const idx = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const out: string[][] = [];
  const nodes = new Set<string>([...adj.keys(), ...[...adj.values()].flatMap((s) => [...s])]);
  const strong = (v: string) => {
    idx.set(v, index);
    low.set(v, index);
    index++;
    stack.push(v);
    onStack.add(v);
    for (const w of adj.get(v) ?? []) {
      if (!idx.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, idx.get(w)!));
    }
    if (low.get(v) === idx.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      out.push(comp.reverse());
    }
  };
  for (const v of [...nodes].sort()) if (!idx.has(v)) strong(v);
  return out;
}
