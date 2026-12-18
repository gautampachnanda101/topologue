import type {
  Block, Comment, ElementStatement, FieldStatement, ImportStatement, ListComment, NamedArg, PropertyStatement,
  Ref, RefSegment, RelationshipStatement, SourceFile, Statement, Value,
} from './ast.js';
import { refText } from './ast.js';
import type { Diagnostic } from './diagnostics.js';
import { lex, type Token } from './lexer.js';
import { RAW_PROPERTIES, defaultVocabulary, type Vocabulary } from './vocabulary.js';

class ParseError extends Error {}

/**
 * Parses Topo source into an AST. The grammar has five statement shapes:
 * import, element, relationship, field and property (see docs/dsl.md §3).
 * Errors are reported as diagnostics; the parser recovers at the next line.
 */
export function parse(text: string, path = '<input>', vocabulary: Vocabulary = defaultVocabulary()): { file: SourceFile; diagnostics: Diagnostic[] } {
  const { tokens, diagnostics } = lex(text, path);
  const p = new Parser(setAsideInlineComments(tokens), text, path, vocabulary, diagnostics);
  const { statements, dangling } = p.statements(false);
  return { file: { path, text, statements, danglingComments: dangling }, diagnostics };
}

/** A comment in the middle of a line, set aside so the parser never sees it. */
interface InlineComment extends Comment {
  taken?: boolean;
}

/**
 * Block comments that sit in the middle of a statement are removed from the token stream
 * (lists keep theirs). They are returned in `inline` and re-attached to their statement.
 */
function setAsideInlineComments(tokens: Token[]): Token[] & { inline: InlineComment[] } {
  const kept: Token[] & { inline: InlineComment[] } = Object.assign([] as Token[], { inline: [] as InlineComment[] });
  let depth = 0;
  tokens.forEach((t, i) => {
    if (t.type === 'lbracket') depth++;
    if (t.type === 'rbracket') depth--;
    const next = tokens[i + 1]!;
    const midLine = t.type === 'comment' && t.text.startsWith('/*') && depth === 0 && next.type !== 'newline' && next.type !== 'eof';
    if (midLine) kept.inline.push({ text: t.text, span: { start: t.start, end: t.end }, trailing: false });
    else kept.push(t);
  });
  return kept;
}

class Parser {
  private readonly inline: InlineComment[];
  private i = 0;
  constructor(
    private readonly tokens: Token[] & { inline: InlineComment[] },
    private readonly text: string,
    private readonly path: string,
    private readonly vocab: Vocabulary,
    private readonly diagnostics: Diagnostic[],
  ) {
    this.inline = tokens.inline;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.i + offset, this.tokens.length - 1)]!;
  }
  private next(): Token {
    const t = this.peek();
    if (t.type !== 'eof') this.i++;
    return t;
  }
  private at(type: Token['type']): boolean {
    return this.peek().type === type;
  }
  private expect(type: Token['type'], what: string): Token {
    const t = this.peek();
    if (t.type !== type) this.fail(t, `Expected ${what} but found ${t.type === 'eof' ? 'end of file' : `'${t.text}'`}`);
    return this.next();
  }
  private fail(t: Token, message: string, code = 'syntax-error'): never {
    this.diagnostics.push({ severity: 'error', code, message, file: this.path, span: { start: t.start, end: Math.max(t.end, t.start + 1) } });
    throw new ParseError(message);
  }
  /** Skip to the end of the current line (error recovery). Stops before `}` so blocks still close. */
  private recover(): void {
    let depth = 0;
    while (!this.at('eof')) {
      const t = this.peek();
      if (t.type === 'lbrace') depth++;
      if (t.type === 'rbrace') {
        if (depth === 0) return;
        depth--;
      }
      if (t.type === 'newline' && depth === 0) {
        this.next();
        return;
      }
      this.next();
    }
  }

  /** Parses statements until `}` (when inBlock) or end of file. */
  statements(inBlock: boolean): { statements: Statement[]; dangling: Comment[] } {
    const statements: Statement[] = [];
    let pending: Comment[] = [];
    let newlines = 0;
    let sawAny = false;
    while (true) {
      const t = this.peek();
      if (t.type === 'eof') {
        if (inBlock) this.diagnostics.push({ severity: 'error', code: 'unclosed-block', message: "Block is missing its closing '}'", file: this.path, span: { start: t.start, end: t.end } });
        break;
      }
      if (t.type === 'rbrace') {
        if (inBlock) break;
        this.diagnostics.push({ severity: 'error', code: 'syntax-error', message: "Unexpected '}'", file: this.path, span: { start: t.start, end: t.end } });
        this.next();
        continue;
      }
      if (t.type === 'newline') {
        this.next();
        newlines++;
        continue;
      }
      if (t.type === 'comment') {
        this.next();
        // blank line before a comment group counts as blankBefore of the following statement
        if (pending.length === 0 && newlines > 1 && sawAny) (pending as Comment[] & { blank?: boolean }).blank = true;
        pending.push({ text: t.text, span: { start: t.start, end: t.end }, trailing: false });
        newlines = 0;
        continue;
      }
      const blankBefore = sawAny && (newlines > 1 || Boolean((pending as Comment[] & { blank?: boolean }).blank));
      newlines = 0;
      const startIndex = this.i;
      try {
        const st = this.statement();
        const inside = this.inline.filter((c) => !c.taken && c.span.start >= this.tokens[startIndex]!.start && c.span.end <= this.tokens[this.i - 1]!.end);
        inside.forEach((c) => (c.taken = true));
        st.leading = [...pending, ...inside.map(({ taken, ...c }) => c)];
        st.blankBefore = blankBefore;
        // trailing comment on the same line
        if (this.at('comment')) {
          const c = this.next();
          st.trailing = { text: c.text, span: { start: c.start, end: c.end }, trailing: true };
        }
        if (!this.at('newline') && !this.at('eof') && !this.at('rbrace')) {
          const t2 = this.peek();
          this.fail(t2, `Unexpected '${t2.text}' at end of statement`);
        }
        statements.push(st);
        sawAny = true;
      } catch (e) {
        if (!(e instanceof ParseError)) throw e;
        if (this.i === startIndex) this.next();
        this.recover();
        sawAny = true;
      }
      pending = [];
    }
    return { statements, dangling: pending };
  }

  private statement(): Statement {
    const t = this.peek();
    if (t.type === 'ident' && t.value === 'import') return this.importStatement();
    if (t.type === 'ident' && t.value === 'provides' && this.peek(1).type === 'ident' && this.vocab.isElementKind(this.peek(1).value)) {
      const provides = this.next();
      const el = this.element();
      el.provides = true;
      el.span = { start: provides.start, end: el.span.end };
      return el;
    }
    if (t.type === 'ident' && this.vocab.isElementKind(t.value) && !this.looksLikeRelationship()) return this.element();
    if (t.type === 'ident' && this.peek(1).type === 'colon') return this.field();
    if (t.type === 'ident' || t.type === 'string') {
      if (this.looksLikeRelationship()) return this.relationship();
      if (t.type === 'ident') return this.property();
    }
    this.fail(t, `Unexpected '${t.text}'`);
  }

  /** A statement is a relationship if a ref is followed by -> or ~>. */
  private looksLikeRelationship(): boolean {
    let j = 0;
    if (this.peek(j).type !== 'ident') return false;
    j++;
    while (this.peek(j).type === 'dot' && (this.peek(j + 1).type === 'ident' || this.peek(j + 1).type === 'string')) j += 2;
    const t = this.peek(j).type;
    return t === 'arrow' || t === 'async-arrow';
  }

  private importStatement(): ImportStatement {
    const kw = this.next();
    let alias: string | undefined;
    if (this.at('ident')) {
      alias = this.next().value;
      const from = this.expect('ident', "'from'");
      if (from.value !== 'from') this.fail(from, "Expected 'from'");
    }
    const loc = this.expect('string', 'an import location string');
    return {
      type: 'import', alias, location: loc.value, locationSpan: { start: loc.start, end: loc.end },
      span: { start: kw.start, end: loc.end }, leading: [], blankBefore: false,
    };
  }

  private element(): ElementStatement {
    const kindTok = this.next();
    let id: string | undefined;
    let idSpan;
    if (this.at('ident') && this.peek(1).type !== 'equals' && this.peek(1).type !== 'dot') {
      const t = this.next();
      id = t.value;
      idSpan = { start: t.start, end: t.end };
    }
    let title: string | undefined;
    let description: string | undefined;
    let titleSpan;
    let descriptionSpan;
    if (this.at('string')) {
      const t = this.next();
      title = t.value;
      titleSpan = { start: t.start, end: t.end };
    }
    if (this.at('string')) {
      const t = this.next();
      description = t.value;
      descriptionSpan = { start: t.start, end: t.end };
    }
    const { values, named } = this.argsUntilLineEnd();
    let headerEnd = this.tokens[this.i - 1]!.end;
    let body: Block | undefined;
    if (this.at('lbrace')) body = this.block();
    const end = body ? body.close + 1 : headerEnd;
    return {
      type: 'element', kind: kindTok.value, kindSpan: { start: kindTok.start, end: kindTok.end }, provides: false,
      id, idSpan, title, titleSpan, description, descriptionSpan, values, named, body, headerEnd,
      span: { start: kindTok.start, end }, leading: [], blankBefore: false,
    };
  }

  private relationship(): RelationshipStatement {
    const source = this.ref();
    const arrowTok = this.next();
    const target = this.ref();
    let label: string | undefined;
    if (this.at('string')) label = this.next().value;
    const { named, values } = this.argsUntilLineEnd();
    if (values.length) this.fail(this.tokens[this.i - 1]!, 'Relationships take an optional label and key=value arguments only');
    let body: Block | undefined;
    if (this.at('lbrace')) body = this.block();
    const end = body ? body.close + 1 : this.tokens[this.i - 1]!.end;
    return {
      type: 'relationship', source, target, arrow: arrowTok.type === 'async-arrow' ? '~>' : '->', label, named, body,
      span: { start: source.span.start, end }, leading: [], blankBefore: false,
    };
  }

  private field(): FieldStatement {
    const name = this.next();
    this.expect('colon', "':'");
    const typeRef = this.ref();
    let array = false;
    let typeEnd = typeRef.span.end;
    if (this.at('lbracket') && this.peek(1).type === 'rbracket') {
      this.next();
      typeEnd = this.next().end;
      array = true;
    }
    const modifiers: string[] = [];
    const named: NamedArg[] = [];
    while (!this.at('newline') && !this.at('eof') && !this.at('comment') && !this.at('rbrace')) {
      if (this.at('ident') && this.peek(1).type === 'equals') named.push(this.namedArg());
      else if (this.at('ident')) modifiers.push(this.next().value);
      else this.fail(this.peek(), `Unexpected '${this.peek().text}' in field`);
    }
    return {
      type: 'field', name: name.value, fieldType: { name: typeRef.text, array, span: { start: typeRef.span.start, end: typeEnd } },
      modifiers, named, span: { start: name.start, end: this.tokens[this.i - 1]!.end }, leading: [], blankBefore: false,
    };
  }

  private property(): PropertyStatement {
    const key = this.next();
    const rawStart = this.peek().start;
    if (RAW_PROPERTIES.has(key.value)) {
      // raw expression: take everything to end of line (or a trailing comment)
      let last = key;
      while (!this.at('newline') && !this.at('eof') && !this.at('comment') && !this.at('rbrace')) last = this.next();
      const rawEnd = last === key ? rawStart : last.end;
      return {
        type: 'property', key: key.value, keySpan: { start: key.start, end: key.end }, values: [], named: [],
        raw: this.text.slice(rawStart, rawEnd).trim(), rawSpan: { start: rawStart, end: rawEnd },
        span: { start: key.start, end: Math.max(key.end, rawEnd) }, leading: [], blankBefore: false,
      };
    }
    const { values, named } = this.argsUntilLineEnd();
    const rawEnd = this.tokens[this.i - 1]!.end;
    let body: Block | undefined;
    if (this.at('lbrace')) body = this.block();
    const end = body ? body.close + 1 : rawEnd;
    return {
      type: 'property', key: key.value, keySpan: { start: key.start, end: key.end }, values, named,
      raw: this.text.slice(rawStart, Math.max(rawStart, rawEnd)).trim(), rawSpan: { start: rawStart, end: Math.max(rawStart, rawEnd) },
      body, span: { start: key.start, end }, leading: [], blankBefore: false,
    };
  }

  private argsUntilLineEnd(): { values: Value[]; named: NamedArg[] } {
    const values: Value[] = [];
    const named: NamedArg[] = [];
    while (!this.at('newline') && !this.at('eof') && !this.at('comment') && !this.at('lbrace') && !this.at('rbrace')) {
      if (this.at('ident') && this.peek(1).type === 'equals') named.push(this.namedArg());
      else values.push(this.value());
    }
    return { values, named };
  }

  private namedArg(): NamedArg {
    const name = this.next();
    this.next(); // =
    const value = this.value();
    return { name: name.value, value, span: { start: name.start, end: value.span.end } };
  }

  private value(): Value {
    const t = this.peek();
    switch (t.type) {
      case 'string':
        this.next();
        return { type: 'string', value: t.value, span: { start: t.start, end: t.end } };
      case 'number':
        this.next();
        return { type: 'number', value: Number(t.value), raw: t.text, span: { start: t.start, end: t.end } };
      case 'lbracket':
        return this.list();
      case 'ident': {
        if (t.value === 'true' || t.value === 'false') {
          this.next();
          return { type: 'bool', value: t.value === 'true', span: { start: t.start, end: t.end } };
        }
        // pack:name values (icons), e.g. `icon aws:lambda`
        if (this.peek(1).type === 'colon' && !this.peek(1).spaceBefore && this.peek(2).type === 'ident' && !this.peek(2).spaceBefore) {
          const a = this.next();
          let name = a.value;
          let b = a;
          do {
            this.next();
            b = this.next();
            name += `:${b.value}`;
          } while (this.peek().type === 'colon' && !this.peek().spaceBefore && this.peek(1).type === 'ident' && !this.peek(1).spaceBefore);
          const span = { start: a.start, end: b.end };
          return { type: 'ref', ref: { segments: [{ name, quoted: false, span }], text: name, span }, span };
        }
        const ref = this.ref();
        return { type: 'ref', ref, span: ref.span };
      }
      default:
        this.fail(t, `Expected a value but found '${t.text || t.type}'`);
    }
  }

  private list(): Value {
    const open = this.next();
    const items: Value[] = [];
    const comments: ListComment[] = [];
    let sameLine = true;
    const skipNl = () => {
      while (this.at('newline') || this.at('comment')) {
        const t = this.next();
        if (t.type === 'newline') sameLine = false;
        else comments.push({ before: items.length, sameLine, text: t.text });
      }
    };
    skipNl();
    while (!this.at('rbracket')) {
      items.push(this.value());
      sameLine = true;
      skipNl();
      if (this.at('comma')) {
        this.next();
        skipNl();
        continue;
      }
      if (!this.at('rbracket')) this.fail(this.peek(), "Expected ',' or ']' in list");
    }
    const close = this.next();
    return { type: 'list', items, comments: comments.length ? comments : undefined, span: { start: open.start, end: close.end } };
  }

  private ref(): Ref {
    const first = this.peek();
    if (first.type !== 'ident' && first.type !== 'string') this.fail(first, 'Expected a reference');
    const segments: RefSegment[] = [];
    const seg = (t: Token) => segments.push({ name: t.value, quoted: t.type === 'string', span: { start: t.start, end: t.end } });
    seg(this.next());
    while (this.at('dot') && !this.peek().spaceBefore && (this.peek(1).type === 'ident' || this.peek(1).type === 'string') && !this.peek(1).spaceBefore) {
      this.next();
      seg(this.next());
    }
    return { segments, text: refText(segments), span: { start: segments[0]!.span.start, end: segments[segments.length - 1]!.span.end } };
  }

  private block(): Block {
    const open = this.expect('lbrace', "'{'");
    const { statements, dangling } = this.statements(true);
    const close = this.peek();
    if (close.type === 'rbrace') this.next();
    return { statements, open: open.start, close: close.type === 'rbrace' ? close.start : close.start - 1, danglingComments: dangling };
  }
}
