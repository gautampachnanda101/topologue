import type { ElementStatement, SourceFile, Statement } from './ast.js';
import { LineIndex } from './diagnostics.js';
import { unifiedDiff } from './diff.js';
import { ORG_KINDS, joinPath, type Element, type Model } from './model.js';
import { parse } from './parser.js';
import { quote } from './printer.js';
import { isRelationType, RELATION_TYPES } from './relations.js';
import { parseCondition } from './rules.js';

/**
 * Typed edit operations: the single way the visual editor, diagram import, the CLI and
 * AI assistants change Topo sources. Each operation becomes a minimal text patch, so
 * comments, ordering and formatting elsewhere are untouched.
 */
export type EditOp =
  | { op: 'addElement'; parent?: string; file?: string; kind: string; id: string; title?: string; description?: string; properties?: Record<string, string> }
  | { op: 'addView'; id: string; type: string; scope?: string; title?: string; file?: string; direction?: string; hops?: number | 'all'; follow?: string[] }
  | { op: 'addRule'; id: string; title: string; check: 'deny relationship' | 'require element'; when?: string; where: string; severity: 'error' | 'warning' | 'info'; file?: string }
  | { op: 'addDecision'; path: string; affects?: string[]; file?: string }
  | { op: 'addRelationship'; source: string; target: string; label?: string; async?: boolean; type?: string; properties?: Record<string, string>; file?: string; flow?: string }
  | { op: 'setProperty'; element: string; key: string; value: string }
  | { op: 'removeProperty'; element: string; key: string }
  | { op: 'removeElement'; element: string }
  | { op: 'rename'; element: string; newId: string }
  | { op: 'setTitle'; element: string; title?: string; description?: string };

export interface TextPatch {
  file: string;
  start: number;
  end: number;
  text: string;
}

export interface EditResult {
  /** New contents of every changed file. */
  files: Record<string, string>;
  patches: TextPatch[];
  /** Unified diff of all changes. */
  diff: string;
  errors: string[];
}

/** Keys whose values are identifiers, references or enums (written bare). Everything else is a string. */
const BARE_KEYS = new Set(['owner', 'scope', 'run', 'visibility', 'lifecycle', 'criticality', 'protocol', 'icon', 'shape', 'type', 'preset', 'severity', 'async', 'pattern', 'data', 'layer']);

/** True when `v` is exactly one Topo literal, so it can be written into a source as it stands. */
function isLiteral(v: string): boolean {
  if (/[\r\n]/.test(v)) return false;
  const { file, diagnostics } = parse(`k ${v}`);
  const st = file.statements[0];
  return !diagnostics.length && file.statements.length === 1 && st?.type === 'property' && !st.body && !st.trailing && !st.named.length
    && st.values.length === 1 && st.values[0]!.type !== 'ref';
}

/**
 * Formats a value for `key`: a single list, number, boolean or quoted string as it is;
 * identifier-valued keys bare; everything else as a quoted string.
 */
export function formatValue(v: string, key = ''): string {
  if (isLiteral(v)) return v;
  if (BARE_KEYS.has(key) && /^[A-Za-z_@#][A-Za-z0-9_\-.:]*$/.test(v)) return v;
  return quote(v);
}

/** Keys whose value names another element. */
const REFERENCE_KEYS = new Set(['owner', 'scope', 'run']);

const IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_-]*$/;
/** The kinds of diagram a `view` can be. */
const VIEW_TYPES = ['landscape', 'context', 'container', 'component', 'dynamic', 'deployment', 'neighbourhood'];
const RULE_CHECKS = ['deny relationship', 'require element'];
const SEVERITIES = ['error', 'warning', 'info'];
const PROPERTY_KEY = /^[A-Za-z_][A-Za-z0-9_.-]*$/;

/** The element statement at `span`, which the model recorded from these same statements. */
function findElementStatement(statements: Statement[], span: { start: number; end: number }): ElementStatement {
  const st = statements.find((s): s is ElementStatement => s.type === 'element' && s.span.start <= span.start && s.span.end >= span.end)!;
  return st.span.start === span.start && st.span.end === span.end ? st : findElementStatement(st.body!.statements, span);
}

interface Declaration {
  file: string;
  st: ElementStatement;
}

export function applyEdits(model: Model, ops: EditOp[]): EditResult {
  const files = new Map<string, SourceFile>(model.files.map((f) => [f.file.path, f.file]));
  const readOnly = new Set(model.files.filter((f) => f.readOnly).map((f) => f.file.path));
  const patches: (TextPatch & { removes?: boolean })[] = [];
  const errors: string[] = [];
  const added = new Set<string>();
  const removed: string[] = [];
  /** New body lines per element, keyed so a property set twice is written once. */
  const additions = new Map<string, { element: Element; lines: Map<string, string[]> }>();
  const el = (p: string): Element | undefined => model.elements.get(p);
  const stmtOf = (e: Element) => findElementStatement(files.get(e.location.file)!.statements, e.location.span)!;
  const textOf = (file: string) => files.get(file)!.text;
  const writable = (e: Element) => {
    if (e.readOnly) {
      errors.push(`'${e.path}' belongs to imported workspace '${e.workspace}' and is read-only here; propose the change in that workspace instead`);
      return false;
    }
    return true;
  };
  const valid = (pattern: RegExp, value: string, what: string) => {
    if (pattern.test(value)) return true;
    errors.push(`'${value}' is not a valid ${what}`);
    return false;
  };
  const writableFile = (file: string) => {
    if (!files.has(file)) errors.push(`'${file}' is not part of this workspace`);
    else if (readOnly.has(file)) errors.push(`'${file}' belongs to an imported workspace and is read-only here`);
    else return true;
    return false;
  };
  /** Every statement that declares `e`: org units may be declared in several places. */
  const declarations = (e: Element): Declaration[] => {
    if (!ORG_KINDS.has(e.kind)) return [{ file: e.location.file, st: stmtOf(e) }];
    const found: Declaration[] = [];
    const visit = (file: string, statements: Statement[], prefix: string) => {
      for (const st of statements) {
        if (st.type !== 'element') continue;
        if (st.kind === 'workspace') visit(file, st.body?.statements ?? [], prefix);
        else if (ORG_KINDS.has(st.kind) && st.id) {
          const path = joinPath(prefix, st.id);
          if (path === e.path) found.push({ file, st });
          visit(file, st.body?.statements ?? [], path);
        }
      }
    };
    for (const [path, file] of files) visit(path, file.statements, '');
    return found;
  };
  /** The innermost box that holds both ends of a connection, when it is a box written in a file here that can be changed. */
  const sharedParent = (source: Element, from: string, to: string) => {
    const a = from.split('.'), b = to.split('.');
    let n = 0;
    while (n < a.length - 1 && n < b.length - 1 && a[n] === b[n]) n++;
    const prefix = a.slice(0, n).join('.');
    const parent = n ? model.elements.get(source.path.split('.').slice(0, n).join('.')) : undefined;
    return parent && !ORG_KINDS.has(parent.kind) && !readOnly.has(parent.location.file) ? { parent, prefix } : undefined;
  };
  const appendToBody = (element: Element, lines: string[], key = `#${additions.get(element.path)?.lines.size ?? 0}`) => {
    const entry = additions.get(element.path) ?? { element, lines: new Map<string, string[]>() };
    additions.set(element.path, entry);
    entry.lines.set(key, lines);
  };
  /** Ops name elements as they were before the batch; new text must use the names they will have. */
  const renamed = new Map<string, string>();
  const written = (path: string) => path.split('.').map((segment, i, all) => renamed.get(all.slice(0, i + 1).join('.')) ?? segment).join('.');
  const valueFor = (key: string, value: string) => formatValue(REFERENCE_KEYS.has(key) && model.elements.has(value) ? written(value) : value, key);
  /** New title and description per element, so several changes to one element are written once. */
  const headers = new Map<string, { element: Element; title?: string; description?: string }>();
  const appendToFile = (file: string, lines: string[]) => {
    const t = textOf(file);
    const sep = t.endsWith('\n\n') || t.length === 0 ? '' : t.endsWith('\n') ? '\n' : '\n\n';
    patches.push({ file, start: t.length, end: t.length, text: sep + lines.join('\n') + '\n' });
  };
  /** Puts new text after the last top-level statement of the same sort (people with people, connections with connections), or at the end when there is none. */
  const appendAfterLast = (file: string, lines: string[], same: (st: Statement) => boolean) => {
    const peers = files.get(file)!.statements.filter(same);
    const last = peers.at(-1);
    if (!last) return appendToFile(file, lines);
    const t = textOf(file);
    /* Keep the author's spacing: a blank line between blocks, or between the last two of this sort, or none when they are packed together. */
    const all = files.get(file)!.statements;
    const before = peers.at(-2) ?? all[all.indexOf(last) - 1];
    const spaced = t.slice(last.span.start, last.span.end).includes('\n') || !before || /\n[ \t]*\n/.test(t.slice(before.span.end, last.span.start));
    patches.push({ file, start: last.span.end, end: last.span.end, text: (spaced ? '\n\n' : '\n') + lines.join('\n') });
  };
  /** Removes a statement: whole lines when it has them to itself, otherwise only its own text. */
  const cut = (file: string, start: number, end: number) => {
    const t = textOf(file);
    const li = new LineIndex(t);
    const lineStart = li.startOfLine(start);
    const lineEnd = li.endOfLine(end);
    const rest = t.slice(end, lineEnd).trim();
    const alone = !t.slice(lineStart, start).trim() && (!rest || rest.startsWith('//'));
    patches.push(alone ? { file, start: lineStart, end: lineEnd, text: '', removes: true } : { file, start, end, text: '', removes: true });
  };
  const header = (kind: string, id: string, title?: string, description?: string) =>
    [kind, id, title !== undefined ? quote(title) : '', description !== undefined ? quote(description) : ''].filter(Boolean).join(' ');
  const defaultFile = () => model.files.find((f) => !f.readOnly && !f.file.statements.some((s) => s.type === 'element' && s.kind === 'workspace'))?.file.path ?? model.files[0]!.file.path;

  // Renames first, so that everything else in the batch can write the new names.
  for (const op of [...ops.filter((o) => o.op === 'rename'), ...ops.filter((o) => o.op !== 'rename')]) {
    switch (op.op) {
      case 'addElement': {
        const keys = Object.keys(op.properties ?? {});
        if (!valid(IDENTIFIER, op.kind, 'element kind') || !valid(IDENTIFIER, op.id, 'identifier') || !keys.every((k) => valid(PROPERTY_KEY, k, 'property name'))) break;
        const lines = [header(op.kind, op.id, op.title, op.description)];
        const props = Object.entries(op.properties ?? {}).map(([k, v]) => `  ${k} ${valueFor(k, v)}`);
        if (props.length) lines[0] += ' {', lines.push(...props, '}');
        const parent = op.parent ? el(op.parent) : undefined;
        if (op.parent && !parent) { errors.push(`Unknown parent '${op.parent}'`); break; }
        if (parent && !writable(parent)) break;
        const path = joinPath(op.parent, op.id);
        if (model.elements.has(path) || added.has(path)) { errors.push(`'${path}' already exists`); break; }
        if (parent) appendToBody(parent, lines);
        else {
          const file = op.file ?? defaultFile();
          if (!writableFile(file)) break;
          appendAfterLast(file, lines, (st) => st.type === 'element' && st.kind === op.kind);
        }
        added.add(path);
        break;
      }
      case 'addView': {
        if (!valid(IDENTIFIER, op.id, 'identifier')) break;
        if (!VIEW_TYPES.includes(op.type)) { errors.push(`'${op.type}' is not a diagram type; use ${VIEW_TYPES.join(', ')}`); break; }
        if (op.scope && !el(op.scope)) { errors.push(`Unknown scope '${op.scope}'`); break; }
        if (model.elements.has(op.id) || added.has(op.id)) { errors.push(`'${op.id}' already exists`); break; }
        const file = op.file ?? defaultFile();
        if (!writableFile(file)) break;
        if (op.direction !== undefined && !['uses', 'used-by', 'both'].includes(op.direction)) { errors.push("The direction is uses, used-by or both"); break; }
        if (op.hops !== undefined && op.hops !== 'all' && !(Number.isInteger(op.hops) && op.hops >= 1)) { errors.push("The number of steps is a whole number from 1, or 'all'"); break; }
        if (op.follow !== undefined && (!op.follow.length || !op.follow.every(isRelationType))) { errors.push(`Follow lists some of ${RELATION_TYPES.join(', ')}`); break; }
        const more = [...(op.direction ? ['  direction ' + op.direction] : []), ...(op.hops !== undefined ? ['  hops ' + op.hops] : []), ...(op.follow ? ['  follow [' + op.follow.join(', ') + ']'] : [])];
        appendToFile(file, [header('view', op.id, op.title), '  type ' + op.type, ...(op.scope ? ['  scope ' + written(op.scope)] : []), ...more].map((l, i) => (i === 0 ? l + ' {' : l)).concat('}'));
        added.add(op.id);
        break;
      }
      case 'addRule': {
        if (!valid(IDENTIFIER, op.id, 'identifier')) break;
        if (!RULE_CHECKS.includes(op.check)) { errors.push(`A rule checks one thing: ${RULE_CHECKS.join(' or ')}`); break; }
        if (!SEVERITIES.includes(op.severity)) { errors.push(`The severity is ${SEVERITIES.join(', ')} or nothing else`); break; }
        if (/[\r\n]/.test(op.title) || /[\r\n]/.test(op.where) || /[\r\n]/.test(op.when ?? '')) { errors.push('A rule is one line for each part: the description, the condition and the when'); break; }
        if (op.when !== undefined && op.check !== 'require element') { errors.push('A when is only for a require rule'); break; }
        const bad = [op.where, ...(op.when === undefined ? [] : [op.when])].find((c) => { try { parseCondition(c); return false; } catch { return true; } });
        if (bad !== undefined) { errors.push(`'${bad}' is not a condition the rules understand`); break; }
        if (model.elements.has(op.id) || added.has(op.id)) { errors.push(`'${op.id}' already exists`); break; }
        const file = op.file ?? defaultFile();
        if (!writableFile(file)) break;
        appendToFile(file, [`rule ${op.id} ${quote(op.title)} {`, `  ${op.check}${op.when === undefined ? '' : ` when ${op.when}`} where ${op.where}`, `  severity ${op.severity}`, '}']);
        added.add(op.id);
        break;
      }
      case 'addDecision': {
        if (!op.path || /[\r\n"\\]/.test(op.path)) { errors.push('The path of a decision record is one line, with no quote marks'); break; }
        const unknown = (op.affects ?? []).find((a) => !el(a));
        if (unknown !== undefined) { errors.push(`Unknown element '${unknown}'`); break; }
        const recorded = [...model.elements.values()].some((e) => e.decision?.path === op.path) || added.has(`decision:${op.path}`);
        if (recorded) { errors.push(`'${op.path}' is already a decision record here`); break; }
        const file = op.file ?? defaultFile();
        if (!writableFile(file)) break;
        const affects = (op.affects ?? []).map(written);
        appendToFile(file, affects.length ? [`decision ${quote(op.path)} {`, `  affects [${affects.join(', ')}]`, '}'] : [`decision ${quote(op.path)}`]);
        added.add(`decision:${op.path}`);
        break;
      }
      case 'addRelationship': {
        const s = el(op.source);
        const t = el(op.target.replace(/\."[^"\r\n]*"$/, ''));
        if (!s) { errors.push(`Unknown source '${op.source}'`); break; }
        if (!t) { errors.push(`Unknown target '${op.target}'`); break; }
        const props = Object.entries(op.properties ?? {});
        if (!props.every(([k]) => valid(PROPERTY_KEY, k, 'property name'))) break;
        const element = op.target.replace(/\."[^"\r\n]*"$/, '');
        /* Two things inside the same box are connected inside that box, with short names, the way people write them. */
        const shared = op.flow || op.file ? undefined : sharedParent(s, written(op.source), written(element));
        const near = (path: string) => (shared ? path.slice(shared.prefix.length + 1) : path);
        let line = `${near(written(op.source))} ${op.async ? '~>' : '->'} ${near(written(element))}${op.target.slice(element.length)}`;
        if (op.label) line += ' ' + quote(op.label);
        if (op.type !== undefined && op.type !== 'uses') {
          if (!isRelationType(op.type)) { errors.push(`A connection is ${RELATION_TYPES.join(', ')}`); break; }
          line += ' type=' + op.type;
        }
        const lines = props.length ? [line + ' {', ...props.map(([k, v]) => `  ${k} ${valueFor(k, v)}`), '}'] : [line];
        if (op.flow) {
          const f = el(op.flow);
          if (!f || f.kind !== 'flow') { errors.push(`Unknown flow '${op.flow}'`); break; }
          if (!writable(f)) break;
          appendToBody(f, lines);
        } else {
          if (shared && writable(shared.parent)) { appendToBody(shared.parent, lines); break; }
          if (!writable(s)) break;
          const file = op.file ?? s.location.file;
          if (!writableFile(file)) break;
          appendAfterLast(file, lines, (st) => st.type === 'relationship');
        }
        break;
      }
      case 'setProperty': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e) || !valid(PROPERTY_KEY, op.key, 'property name')) break;
        const line = `${op.key} ${valueFor(op.key, op.value)}`;
        const existing = stmtOf(e).body?.statements.find((s) => s.type === 'property' && s.key === op.key);
        if (existing) patches.push({ file: e.location.file, start: existing.span.start, end: existing.span.end, text: line });
        else appendToBody(e, [line], op.key);
        break;
      }
      case 'removeProperty': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        const existing = stmtOf(e).body?.statements.find((s) => s.type === 'property' && s.key === op.key);
        if (!existing) { errors.push(`'${op.element}' has no '${op.key}'`); break; }
        cut(e.location.file, existing.span.start, existing.span.end);
        break;
      }
      case 'removeElement': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        const own = declarations(e);
        for (const { file, st } of own) cut(file, st.leading[0]?.span.start ?? st.span.start, st.trailing?.span.end ?? st.span.end);
        removed.push(e.path);
        const files = new Set(own.map((d) => d.file));
        const users = model.refs.filter((r) => r.resolved && (r.resolved === e.path || r.resolved.startsWith(e.path + '.')) && !files.has(r.file));
        if (users.length) errors.push(`Warning: ${users.length} reference(s) to '${e.path}' remain (first in ${users[0]!.file}); remove or update them`);
        break;
      }
      case 'setTitle': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        if (op.title === undefined && op.description === undefined) { errors.push('setTitle needs a title or a description'); break; }
        const have = declarations(e)[0]!.st;
        const entry = headers.get(e.path) ?? { element: e, title: have.title, description: have.description };
        if (!have.idSpan) { errors.push(`'${e.path}' has no explicit id, so it has no header to change`); break; }
        const next = { ...entry, ...(op.title !== undefined ? { title: op.title } : {}), ...(op.description !== undefined ? { description: op.description } : {}) };
        if (next.title === undefined) { errors.push(`Give '${e.path}' a title first, then a description`); break; }
        headers.set(e.path, next);
        break;
      }
      case 'rename': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e) || !valid(IDENTIFIER, op.newId, 'identifier')) break;
        const own = declarations(e).filter((d) => d.st.idSpan);
        if (!own.length) { errors.push(`'${e.path}' has no explicit id to rename`); break; }
        const path = joinPath(e.path.split('.').slice(0, -1).join('.'), op.newId);
        if (path !== e.path && (model.elements.has(path) || added.has(path))) { errors.push(`'${path}' already exists`); break; }
        added.add(path);
        renamed.set(e.path, op.newId);
        for (const { file, st } of own) patches.push({ file, start: st.idSpan!.start, end: st.idSpan!.end, text: op.newId });
        // Update every reference that resolves to the element or one of its descendants.
        const depth = e.path.split('.').length; // segment index of e.id within a full path
        for (const r of model.refs) {
          if (!r.resolved || !(r.resolved === e.path || r.resolved.startsWith(e.path + '.'))) continue;
          const resolvedSegs = r.resolved.split('.');
          const refSegs = r.ref.segments.filter((s) => !s.quoted);
          // align the written reference with the tail of the resolved path
          const offset = resolvedSegs.length - refSegs.length;
          const seg = refSegs[depth - 1 - offset];
          if (seg && seg.name === e.id) patches.push({ file: r.file, start: seg.span.start, end: seg.span.end, text: op.newId });
        }
        break;
      }
    }
  }

  for (const { element, title, description } of headers.values()) {
    if (removed.some((p) => element.path === p || element.path.startsWith(p + '.'))) continue;
    const words = ` ${quote(title!)}${description !== undefined ? ' ' + quote(description) : ''}`;
    for (const { file, st } of declarations(element)) patches.push({ file, start: st.idSpan!.end, end: (st.descriptionSpan ?? st.titleSpan ?? st.idSpan!).end, text: words });
  }

  for (const { element, lines } of additions.values()) {
    if (removed.some((p) => element.path === p || element.path.startsWith(p + '.'))) continue;
    const st = stmtOf(element);
    const file = element.location.file;
    const t = textOf(file);
    const li = new LineIndex(t);
    const indent = /^[ \t]*/.exec(t.slice(li.startOfLine(st.span.start)))![0];
    const body = [...lines.values()].flat().map((l) => `${indent}  ${l}`).join('\n');
    if (!st.body) {
      patches.push({ file, start: st.headerEnd, end: st.headerEnd, text: ` {\n${body}\n${indent}}` });
      continue;
    }
    const { open, close } = st.body;
    const closeLine = li.startOfLine(close);
    if (closeLine > open) patches.push({ file, start: closeLine, end: closeLine, text: body + '\n' });
    else {
      // `{ … }` on one line: put what is already there on its own line, then add below it.
      const inside = t.slice(open + 1, close);
      if (!inside.trim()) patches.push({ file, start: open + 1, end: close, text: `\n${body}\n${indent}` });
      else {
        patches.push({ file, start: open + 1, end: open + 1 + inside.length - inside.trimStart().length, text: `\n${indent}  ` });
        patches.push({ file, start: open + 1 + inside.trimEnd().length, end: close, text: `\n${body}\n${indent}` });
      }
    }
  }

  // Apply patches per file, last offset first. A later replacement of the same text wins,
  // identical insertions are written once, and nothing inside removed text is changed.
  const byFile = new Map<string, Map<string, TextPatch>>();
  const removals = patches.filter((p) => p.removes);
  for (const { removes, ...p } of patches) {
    const inside = removals.some((r) => r.file === p.file && p.start >= r.start && p.end <= r.end && (r.start !== p.start || r.end !== p.end)
      && !(p.start === p.end && (p.start === r.start || p.start === r.end)));
    if (inside) continue;
    const key = p.start === p.end ? `${p.start}:${p.text}` : `${p.start}:${p.end}`;
    (byFile.get(p.file) ?? byFile.set(p.file, new Map()).get(p.file)!).set(key, p);
  }
  const out: Record<string, string> = {};
  let diff = '';
  const applied: TextPatch[] = [];
  for (const [file, unique] of byFile) {
    const ps = [...unique.values()];
    const original = textOf(file);
    let text = original;
    // stable for equal offsets: later-added insertions go after earlier ones
    const sorted = ps.map((p, i) => ({ p, i })).sort((a, b) => b.p.start - a.p.start || b.i - a.i);
    for (const { p } of sorted) text = text.slice(0, p.start) + p.text + text.slice(p.end);
    out[file] = text;
    applied.push(...ps);
    diff += unifiedDiff(original, text, file);
  }
  return { files: out, patches: applied, diff, errors };
}
