import type { Block, Comment, ListComment, NamedArg, SourceFile, Statement, Value } from './ast.js';

type ListValue = Extract<Value, { type: 'list' }>;

const IND = '  ';

const str = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"';

export function printValue(v: Value, indent = ''): string {
  switch (v.type) {
    case 'string':
      return str(v.value);
    case 'number':
      return v.raw;
    case 'bool':
      return String(v.value);
    case 'ref':
      return v.ref.text;
    case 'list':
      return v.comments ? printCommentedList(v, v.comments, indent) : '[' + v.items.map((i) => printValue(i)).join(', ') + ']';
  }
}

/** A list with comments is written one item to a line, so each comment stays beside its item. */
function printCommentedList(list: ListValue, comments: ListComment[], indent: string): string {
  const inner = indent + IND;
  const sameLine = (before: number) => comments.filter((c) => c.before === before && c.sameLine).map((c) => ' ' + c.text.trimEnd()).join('');
  const ownLines = (before: number) => comments.filter((c) => c.before === before && !c.sameLine).map((c) => inner + c.text.trimEnd());
  const out = ['[' + sameLine(0)];
  list.items.forEach((item, i) => {
    out.push(...ownLines(i), inner + printValue(item, inner) + (i < list.items.length - 1 ? ',' : '') + sameLine(i + 1));
  });
  out.push(...ownLines(list.items.length), indent + ']');
  return out.join('\n');
}

const printNamed = (n: NamedArg, indent = '') => `${n.name}=${printValue(n.value, indent)}`;

function header(st: Statement, indent: string): string {
  const value = (v: Value) => printValue(v, indent);
  const named = (n: NamedArg) => printNamed(n, indent);
  switch (st.type) {
    case 'import':
      return st.alias ? `import ${st.alias} from ${str(st.location)}` : `import ${str(st.location)}`;
    case 'element': {
      const parts = [st.provides ? `provides ${st.kind}` : st.kind];
      if (st.id) parts.push(st.id);
      if (st.title !== undefined) parts.push(str(st.title));
      if (st.description !== undefined) parts.push(str(st.description));
      parts.push(...st.values.map(value), ...st.named.map(named));
      return parts.join(' ');
    }
    case 'relationship': {
      const parts = [st.source.text, st.arrow, st.target.text];
      if (st.label !== undefined) parts.push(str(st.label));
      parts.push(...st.named.map(named));
      return parts.join(' ');
    }
    case 'field': {
      const parts = [`${st.name}: ${st.fieldType.name}${st.fieldType.array ? '[]' : ''}`, ...st.modifiers, ...st.named.map(named)];
      return parts.join(' ');
    }
    case 'property': {
      if (!st.values.length && !st.named.length && st.raw) return `${st.key} ${st.raw}`;
      return [st.key, ...st.values.map(value), ...st.named.map(named)].join(' ');
    }
  }
}

const printComment = (c: Comment, indent: string): string[] =>
  c.text.startsWith('/*') ? c.text.split('\n').map((l, i) => (i === 0 ? indent + l : l)) : [indent + c.text.trimEnd()];

function printStatements(statements: Statement[], depth: number, out: string[]): void {
  const indent = IND.repeat(depth);
  statements.forEach((st, idx) => {
    if (idx > 0 && st.blankBefore) out.push('');
    for (const c of st.leading) out.push(...printComment(c, indent));
    const body = 'body' in st ? (st.body as Block | undefined) : undefined;
    let line = indent + header(st, indent);
    if (body) {
      if (!body.statements.length && !body.danglingComments.length) {
        line += ' {}';
        if (st.trailing) line += ' ' + st.trailing.text;
        out.push(line);
        return;
      }
      line += ' {';
      out.push(line);
      printStatements(body.statements, depth + 1, out);
      for (const c of body.danglingComments) out.push(...printComment(c, indent + IND));
      out.push(indent + '}' + (st.trailing ? ' ' + st.trailing.text : ''));
      return;
    }
    if (st.trailing) line += ' ' + st.trailing.text;
    out.push(line);
  });
}

/** Canonical formatting: 2-space indentation, one statement per line, comments preserved. */
export function format(file: SourceFile): string {
  const out: string[] = [];
  printStatements(file.statements, 0, out);
  if (file.danglingComments.length) {
    if (out.length) out.push('');
    for (const c of file.danglingComments) out.push(...printComment(c, ''));
  }
  return out.join('\n') + '\n';
}

export { str as quote };
