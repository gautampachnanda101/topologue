import type { Diagnostic } from './diagnostics.js';
import type { Element, Model, Relationship } from './model.js';

/**
 * The Topo condition language, shared by rules (`deny relationship where …`), views
 * (`include …`) and `topo query`. Grammar:
 *   expr := or ; or := and ('or' and)* ; and := not ('and' not)* ; not := 'not' not | cmp
 *   cmp  := operand (('=='|'!='|'in'|'contains') operand | 'exists')? | '(' expr ')'
 *   operand := path | string | number | bool | '[' operand (',' operand)* ']'
 * Bare identifiers that aren't paths (no dot) and aren't fields are string literals,
 * so `target.kind == datastore` works without quotes.
 */

type Tok = { t: 'id' | 'str' | 'num' | 'op' | 'kw' | '(' | ')' | '[' | ']' | ','; v: string };

export type Expr =
  | { type: 'and' | 'or'; left: Expr; right: Expr }
  | { type: 'not'; expr: Expr }
  | { type: 'cmp'; op: '==' | '!=' | 'in' | 'contains'; left: Operand; right: Operand }
  | { type: 'exists'; operand: Operand }
  | { type: 'truthy'; operand: Operand };

type Operand = { type: 'path'; path: string[] } | { type: 'lit'; value: unknown } | { type: 'list'; items: Operand[] };

const KEYWORDS = new Set(['and', 'or', 'not', 'in', 'contains', 'exists']);

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const c = src[i]!;
    if (/\s/.test(c)) { i++; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let v = '';
      while (j < src.length && src[j] !== c) { v += src[j] === '\\' ? src[++j] : src[j]; j++; }
      if (j >= src.length) throw new Error(`Unclosed string in condition '${src}'`);
      out.push({ t: 'str', v });
      i = j + 1;
      continue;
    }
    if (src.startsWith('==', i) || src.startsWith('!=', i)) { out.push({ t: 'op', v: src.slice(i, i + 2) }); i += 2; continue; }
    if ('()[],'.includes(c)) { out.push({ t: c as Tok['t'], v: c }); i++; continue; }
    if (/[0-9]/.test(c)) { let j = i; while (j < src.length && /[0-9.]/.test(src[j]!)) j++; out.push({ t: 'num', v: src.slice(i, j) }); i = j; continue; }
    if (/[A-Za-z_@#*]/.test(c)) {
      let j = i;
      while (j < src.length && /[A-Za-z0-9_.\-*:@#]/.test(src[j]!)) j++;
      const v = src.slice(i, j);
      out.push({ t: KEYWORDS.has(v) ? 'kw' : 'id', v });
      i = j;
      continue;
    }
    throw new Error(`Unexpected '${c}' in condition`);
  }
  return out;
}

const FIELD_ROOTS = new Set(['source', 'target', 'kind', 'id', 'path', 'owner', 'pod', 'domain', 'org', 'enterprise', 'system',
  'lifecycle', 'visibility', 'tags', 'technology', 'async', 'protocol', 'criticality', 'agreement', 'label', 'data',
  'parent', 'workspace', 'flow', 'member', 'title', 'shape', 'icon', 'pattern']);

export function parseCondition(src: string): Expr {
  const toks = tokenize(src);
  let i = 0;
  const peek = () => toks[i];
  const eat = (v?: string) => {
    const t = toks[i];
    if (!t || (v && t.v !== v)) throw new Error(`Expected ${v ?? 'token'} in condition '${src}'`);
    i++;
    return t;
  };
  /** `literalIdents`: on the right of a comparison, a bare single word is a value (`kind == system`). */
  const operand = (literalIdents = false): Operand => {
    const t = eat();
    if (t.t === 'str') return { type: 'lit', value: t.v };
    if (t.t === 'num') return { type: 'lit', value: Number(t.v) };
    if (t.t === '[') {
      const items: Operand[] = [];
      while (peek() && peek()!.t !== ']') {
        items.push(operand(true));
        if (peek()?.t === ',') eat();
      }
      eat(']');
      return { type: 'list', items };
    }
    if (t.t === 'id') {
      if (t.v === 'true' || t.v === 'false') return { type: 'lit', value: t.v === 'true' };
      const parts = t.v.split('.');
      if (FIELD_ROOTS.has(parts[0]!) && !(literalIdents && parts.length === 1)) return { type: 'path', path: parts };
      return { type: 'lit', value: t.v };
    }
    throw new Error(`Unexpected '${t.v}' in condition '${src}'`);
  };
  const cmp = (): Expr => {
    if (peek()?.t === '(') {
      eat('(');
      const e = or();
      eat(')');
      return e;
    }
    const left = operand();
    const t = peek();
    if (t && t.t === 'op') { eat(); return { type: 'cmp', op: t.v as '==' | '!=', left, right: operand(true) }; }
    if (t && t.t === 'kw' && (t.v === 'in' || t.v === 'contains')) { eat(); return { type: 'cmp', op: t.v, left, right: operand(true) }; }
    if (t && t.t === 'kw' && t.v === 'exists') { eat(); return { type: 'exists', operand: left }; }
    return { type: 'truthy', operand: left };
  };
  const keyword = (v: string) => peek()?.t === 'kw' && peek()!.v === v;
  const not = (): Expr => (keyword('not') ? (eat(), { type: 'not', expr: not() }) : cmp());
  const and = (): Expr => {
    let l = not();
    while (keyword('and')) { eat(); l = { type: 'and', left: l, right: not() }; }
    return l;
  };
  const or = (): Expr => {
    let l = and();
    while (keyword('or')) { eat(); l = { type: 'or', left: l, right: and() }; }
    return l;
  };
  const e = or();
  if (i < toks.length) throw new Error(`Unexpected '${toks[i]!.v}' in condition '${src}'`);
  return e;
}

/** Attributes of an element as seen by conditions. Paths compare by full path *and* by short id. */
export function elementAttrs(el: Element | undefined): Record<string, unknown> {
  if (!el) return {};
  return {
    kind: el.kind, id: el.id, path: el.path, owner: el.owner, pod: el.pod, domain: el.domain, org: el.org,
    enterprise: el.enterprise, system: el.system, lifecycle: el.lifecycle, visibility: el.visibility, tags: el.tags,
    technology: el.technology, parent: el.parent, workspace: el.workspace, title: el.title, shape: el.shape, icon: el.icon,
    ...Object.fromEntries(Object.entries(el.properties).filter(([k]) => !k.includes('.')).map(([k, v]) => [k, v.length === 1 ? v[0] : v])),
  };
}

export function relationshipAttrs(model: Model, r: Relationship): Record<string, unknown> {
  return {
    source: elementAttrs(model.elements.get(r.source)),
    target: elementAttrs(model.elements.get(r.target)),
    async: r.async, label: r.label, flow: r.flow, member: r.member, ...r.properties,
  };
}

const lastSeg = (v: string) => v.split('.').pop();
const eq = (a: unknown, b: unknown) => a === b || (typeof a === 'string' && typeof b === 'string' && (lastSeg(a) === b || a === lastSeg(b)));

export function evaluate(expr: Expr, ctx: Record<string, unknown>): boolean {
  const val = (o: Operand): unknown => {
    if (o.type === 'lit') return o.value;
    if (o.type === 'list') return o.items.map(val);
    let cur: unknown = ctx;
    for (const p of o.path) cur = cur && typeof cur === 'object' ? (cur as Record<string, unknown>)[p] : undefined;
    return cur;
  };
  switch (expr.type) {
    case 'and': return evaluate(expr.left, ctx) && evaluate(expr.right, ctx);
    case 'or': return evaluate(expr.left, ctx) || evaluate(expr.right, ctx);
    case 'not': return !evaluate(expr.expr, ctx);
    case 'exists': { const v = val(expr.operand); return v !== undefined && v !== null && v !== ''; }
    case 'truthy': return Boolean(val(expr.operand));
    case 'cmp': {
      const l = val(expr.left);
      const r = val(expr.right);
      // Missing values never compare (SQL-style); use `exists` to test for them.
      if (l === undefined || l === null || r === undefined || r === null) return false;
      if (expr.op === '==') return eq(l, r);
      if (expr.op === '!=') return !eq(l, r);
      if (expr.op === 'in') return Array.isArray(r) && r.some((x) => eq(l, x));
      return Array.isArray(l) ? l.some((x) => eq(x, r)) : typeof l === 'string' && typeof r === 'string' && l.includes(r);
    }
  }
}

/** Runs every `rule` element in the model. */
export function checkRules(model: Model): Diagnostic[] {
  return runRules(model).diagnostics;
}

/** What each rule caught, as the elements it names: a breaking element, or the two ends of a breaking relationship. */
export function ruleHits(model: Model): Map<string, string[]> {
  return runRules(model).hits;
}

function runRules(model: Model): { diagnostics: Diagnostic[]; hits: Map<string, string[]> } {
  const out: Diagnostic[] = [];
  const hits = new Map<string, string[]>();
  for (const rule of model.elements.values()) {
    if (rule.kind !== 'rule' || !rule.rule) continue;
    const r = rule.rule;
    let where: Expr;
    let when: Expr | undefined;
    try {
      where = parseCondition(r.where);
      when = r.when ? parseCondition(r.when) : undefined;
    } catch (e) {
      out.push({ severity: 'error', code: 'invalid-rule', message: (e as Error).message, file: rule.location.file, span: rule.location.span });
      continue;
    }
    const report = (subject: string, loc: { file: string; span: { start: number; end: number } }, named: string[]) => {
      hits.set(rule.path, [...(hits.get(rule.path) ?? []), ...named]);
      out.push({
        severity: r.severity, code: `rule:${rule.id}`, message: `${rule.title ?? rule.id}: ${subject}`, file: loc.file, span: loc.span,
        related: [{ file: rule.location.file, span: rule.location.span, message: 'rule defined here' }],
      });
    };
    if (r.subject === 'relationship') {
      const seen = new Set<string>();
      for (const rel of model.relationships) {
        if (!rel.source || !rel.target || rel.flow) continue;
        const key = `${rel.source}|${rel.target}`;
        if (seen.has(key)) continue;
        const ctx = relationshipAttrs(model, rel);
        if (when && !evaluate(when, ctx)) continue;
        const hit = evaluate(where, ctx);
        if ((r.mode === 'deny' && hit) || (r.mode === 'require' && !hit)) {
          seen.add(key);
          report(`${rel.source} → ${rel.target}`, rel.location, [rel.source, rel.target]);
        }
      }
    } else {
      for (const el of model.elements.values()) {
        if (el.kind === 'rule' || el.kind === 'view') continue;
        const ctx = elementAttrs(el);
        if (when && !evaluate(when, ctx)) continue;
        const hit = evaluate(where, ctx);
        if ((r.mode === 'deny' && hit) || (r.mode === 'require' && !hit)) report(el.path, el.location, [el.path]);
      }
    }
  }
  return { diagnostics: out, hits };
}

/** `topo query`: elements (and relationships, prefixed `rel`) matching a condition. */
export function query(model: Model, condition: string): { elements: Element[]; relationships: Relationship[] } {
  const expr = parseCondition(condition);
  const usesRel = /\b(source|target)\./.test(condition);
  return {
    elements: usesRel ? [] : [...model.elements.values()].filter((e) => evaluate(expr, elementAttrs(e))),
    relationships: usesRel ? model.relationships.filter((r) => evaluate(expr, relationshipAttrs(model, r))) : [],
  };
}
