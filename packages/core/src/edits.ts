import type { ElementStatement, SourceFile, Statement } from './ast.js';
import { LineIndex } from './diagnostics.js';
import { unifiedDiff } from './diff.js';
import { joinPath, type Element, type Model } from './model.js';
import { quote } from './printer.js';

/**
 * Typed edit operations: the single way the visual editor, diagram import, the CLI and
 * AI assistants change Topo sources. Each operation becomes a minimal text patch, so
 * comments, ordering and formatting elsewhere are untouched.
 */
export type EditOp =
  | { op: 'addElement'; parent?: string; file?: string; kind: string; id: string; title?: string; description?: string; properties?: Record<string, string> }
  | { op: 'addRelationship'; source: string; target: string; label?: string; async?: boolean; properties?: Record<string, string>; file?: string; flow?: string }
  | { op: 'setProperty'; element: string; key: string; value: string }
  | { op: 'removeProperty'; element: string; key: string }
  | { op: 'removeElement'; element: string }
  | { op: 'rename'; element: string; newId: string };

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

/**
 * Formats a value for `key`: lists, numbers and booleans as-is; identifier-valued keys bare;
 * everything else as a quoted string. A value already in quotes is kept.
 */
export function formatValue(v: string, key = ''): string {
  if (/^\[.*\]$/s.test(v) || /^-?\d+(\.\d+)?$/.test(v) || v === 'true' || v === 'false' || /^".*"$/s.test(v)) return v;
  if (BARE_KEYS.has(key) && /^[A-Za-z_@#][A-Za-z0-9_\-.:]*$/.test(v)) return v;
  return quote(v);
}

function findElementStatement(statements: Statement[], span: { start: number; end: number }): ElementStatement | undefined {
  for (const st of statements) {
    if (st.type === 'element' && st.span.start === span.start && st.span.end === span.end) return st;
    const body = 'body' in st ? st.body : undefined;
    if (body && st.span.start <= span.start && st.span.end >= span.end) {
      const inner = findElementStatement(body.statements, span);
      if (inner) return inner;
    }
  }
  return undefined;
}

export function applyEdits(model: Model, ops: EditOp[]): EditResult {
  const files = new Map<string, SourceFile>(model.files.map((f) => [f.file.path, f.file]));
  const patches: TextPatch[] = [];
  const errors: string[] = [];
  const el = (p: string): Element | undefined => model.elements.get(p);
  const stmtOf = (e: Element) => findElementStatement(files.get(e.location.file)!.statements, e.location.span);
  const textOf = (file: string) => files.get(file)!.text;
  const indentAt = (file: string, offset: number) => {
    const t = textOf(file);
    const ls = new LineIndex(t).startOfLine(offset);
    return /^[ \t]*/.exec(t.slice(ls))![0];
  };
  const writable = (e: Element) => {
    if (e.readOnly) {
      errors.push(`'${e.path}' belongs to imported workspace '${e.workspace}' and is read-only here; propose the change in that workspace instead`);
      return false;
    }
    return true;
  };
  /** Insert lines (already indented) as the last statements of an element's body, creating a block if needed. */
  const appendToBody = (e: Element, lines: string[]) => {
    const st = stmtOf(e);
    if (!st) { errors.push(`Cannot locate '${e.path}' in its source`); return; }
    const file = e.location.file;
    const ind = indentAt(file, st.span.start);
    const inner = ind + '  ';
    const body = lines.map((l) => inner + l).join('\n');
    if (st.body) {
      const t = textOf(file);
      // insert before the line holding the closing brace
      const closeLineStart = new LineIndex(t).startOfLine(st.body.close);
      const onSameLine = closeLineStart <= st.body.open;
      if (onSameLine) patches.push({ file, start: st.body.open, end: st.body.close + 1, text: `{\n${body}\n${ind}}` });
      else patches.push({ file, start: closeLineStart, end: closeLineStart, text: body + '\n' });
    } else {
      patches.push({ file, start: st.headerEnd, end: st.headerEnd, text: ` {\n${body}\n${ind}}` });
    }
  };
  const appendToFile = (file: string, lines: string[]) => {
    const t = textOf(file);
    const sep = t.endsWith('\n\n') || t.length === 0 ? '' : t.endsWith('\n') ? '\n' : '\n\n';
    patches.push({ file, start: t.length, end: t.length, text: sep + lines.join('\n') + '\n' });
  };
  const header = (kind: string, id: string, title?: string, description?: string) =>
    [kind, id, title !== undefined ? quote(title) : '', description !== undefined ? quote(description) : ''].filter(Boolean).join(' ');
  const defaultFile = () => model.files.find((f) => !f.readOnly && !f.file.statements.some((s) => s.type === 'element' && s.kind === 'workspace'))?.file.path ?? model.files[0]!.file.path;
  const refFrom = (from: string, to: string) => {
    // Shortest reference that resolves from `from`'s top-level scope: use the full path (always valid).
    void from;
    return to;
  };

  for (const op of ops) {
    switch (op.op) {
      case 'addElement': {
        const lines = [header(op.kind, op.id, op.title, op.description)];
        const props = Object.entries(op.properties ?? {}).map(([k, v]) => `  ${k} ${formatValue(v, k)}`);
        if (props.length) lines[0] += ' {', lines.push(...props, '}');
        if (op.parent) {
          const p = el(op.parent);
          if (!p) { errors.push(`Unknown parent '${op.parent}'`); break; }
          if (!writable(p)) break;
          if (model.elements.has(joinPath(op.parent, op.id))) { errors.push(`'${joinPath(op.parent, op.id)}' already exists`); break; }
          appendToBody(p, lines);
        } else {
          if (model.elements.has(op.id)) { errors.push(`'${op.id}' already exists`); break; }
          appendToFile(op.file ?? defaultFile(), lines);
        }
        break;
      }
      case 'addRelationship': {
        const s = el(op.source);
        const t = el(op.target.replace(/\."[^"]*"$/, ''));
        if (!s) { errors.push(`Unknown source '${op.source}'`); break; }
        if (!t) { errors.push(`Unknown target '${op.target}'`); break; }
        let line = `${refFrom(op.source, op.source)} ${op.async ? '~>' : '->'} ${op.target}`;
        if (op.label) line += ' ' + quote(op.label);
        const props = Object.entries(op.properties ?? {});
        const lines = props.length ? [line + ' {', ...props.map(([k, v]) => `  ${k} ${formatValue(v, k)}`), '}'] : [line];
        if (op.flow) {
          const f = el(op.flow);
          if (!f || f.kind !== 'flow') { errors.push(`Unknown flow '${op.flow}'`); break; }
          if (!writable(f)) break;
          appendToBody(f, lines);
        } else {
          if (s.readOnly) { writable(s); break; }
          appendToFile(op.file ?? s.location.file, lines);
        }
        break;
      }
      case 'setProperty': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        const st = stmtOf(e);
        const existing = st?.body?.statements.find((s) => s.type === 'property' && s.key === op.key);
        if (existing) {
          patches.push({ file: e.location.file, start: existing.span.start, end: existing.span.end, text: `${op.key} ${formatValue(op.value, op.key)}` });
        } else appendToBody(e, [`${op.key} ${formatValue(op.value, op.key)}`]);
        break;
      }
      case 'removeProperty': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        const existing = stmtOf(e)?.body?.statements.find((s) => s.type === 'property' && s.key === op.key);
        if (!existing) { errors.push(`'${op.element}' has no '${op.key}'`); break; }
        const t = textOf(e.location.file);
        const li = new LineIndex(t);
        patches.push({ file: e.location.file, start: li.startOfLine(existing.span.start), end: li.endOfLine(existing.span.end), text: '' });
        break;
      }
      case 'removeElement': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        const st = stmtOf(e);
        if (!st) break;
        const t = textOf(e.location.file);
        const li = new LineIndex(t);
        const start = li.startOfLine(st.leading[0]?.span.start ?? st.span.start);
        patches.push({ file: e.location.file, start, end: li.endOfLine(st.trailing?.span.end ?? st.span.end), text: '' });
        const users = model.refs.filter((r) => r.resolved && (r.resolved === e.path || r.resolved.startsWith(e.path + '.')) && r.file !== e.location.file);
        if (users.length) errors.push(`Warning: ${users.length} reference(s) to '${e.path}' remain (first in ${users[0]!.file}); remove or update them`);
        break;
      }
      case 'rename': {
        const e = el(op.element);
        if (!e) { errors.push(`Unknown element '${op.element}'`); break; }
        if (!writable(e)) break;
        if (!/^[A-Za-z_][A-Za-z0-9_-]*$/.test(op.newId)) { errors.push(`'${op.newId}' is not a valid identifier`); break; }
        const st = stmtOf(e);
        if (!st?.idSpan) { errors.push(`'${e.path}' has no explicit id to rename`); break; }
        patches.push({ file: e.location.file, start: st.idSpan.start, end: st.idSpan.end, text: op.newId });
        // Update every reference that resolves to the element or one of its descendants.
        const depth = e.path.split('.').length; // segment index of e.id within a full path
        for (const r of model.refs) {
          if (!r.resolved || !(r.resolved === e.path || r.resolved.startsWith(e.path + '.'))) continue;
          const resolvedSegs = r.resolved.split('.');
          const refSegs = r.ref.segments.filter((s) => !s.quoted);
          // align the written reference with the tail of the resolved path
          const offset = resolvedSegs.length - refSegs.length;
          const idx = depth - 1 - offset;
          const seg = refSegs[idx];
          if (seg && seg.name === e.id) patches.push({ file: r.file, start: seg.span.start, end: seg.span.end, text: op.newId });
        }
        break;
      }
    }
  }

  // Apply patches per file, last offset first; drop exact duplicates.
  const byFile = new Map<string, TextPatch[]>();
  const uniq = new Set<string>();
  for (const p of patches) {
    const k = `${p.file}:${p.start}:${p.end}:${p.text}`;
    if (uniq.has(k)) continue;
    uniq.add(k);
    (byFile.get(p.file) ?? byFile.set(p.file, []).get(p.file)!).push(p);
  }
  const out: Record<string, string> = {};
  let diff = '';
  for (const [file, ps] of byFile) {
    const original = textOf(file);
    let text = original;
    // stable for equal offsets: later-added insertions go after earlier ones
    const sorted = ps.map((p, i) => ({ p, i })).sort((a, b) => b.p.start - a.p.start || b.i - a.i);
    for (const { p } of sorted) text = text.slice(0, p.start) + p.text + text.slice(p.end);
    out[file] = text;
    diff += unifiedDiff(original, text, file);
  }
  return { files: out, patches: [...byFile.values()].flat(), diff, errors };
}
