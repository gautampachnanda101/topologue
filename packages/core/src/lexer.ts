import type { Diagnostic, Span } from './diagnostics.js';

export type TokenType =
  | 'ident'
  | 'string'
  | 'number'
  | 'arrow' // ->
  | 'async-arrow' // ~>
  | 'lbrace'
  | 'rbrace'
  | 'lbracket'
  | 'rbracket'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'colon'
  | 'equals'
  | 'op' // == != (rule expressions)
  | 'dot'
  | 'newline'
  | 'comment'
  | 'eof';

export interface Token extends Span {
  type: TokenType;
  /** Raw source text of the token. */
  text: string;
  /** Decoded value for strings; same as text otherwise. */
  value: string;
  /** True when whitespace (not a newline) precedes this token. */
  spaceBefore: boolean;
}

const isIdentStart = (c: string) => /[A-Za-z_@#$]/.test(c);
const isIdentPart = (c: string) => /[A-Za-z0-9_\-$]/.test(c);

/**
 * Tokenises Topo source. Comments and newlines are kept as tokens so the parser can
 * attach comments to statements and the formatter can preserve them.
 */
export function lex(text: string, file: string): { tokens: Token[]; diagnostics: Diagnostic[] } {
  const tokens: Token[] = [];
  const diagnostics: Diagnostic[] = [];
  let i = 0;
  let spaceBefore = false;
  const push = (type: TokenType, start: number, end: number, value?: string) => {
    const raw = text.slice(start, end);
    tokens.push({ type, start, end, text: raw, value: value ?? raw, spaceBefore });
    spaceBefore = false;
  };
  while (i < text.length) {
    const c = text[i]!;
    if (c === ' ' || c === '\t' || c === '\r') {
      i++;
      spaceBefore = true;
      continue;
    }
    if (c === '\n') {
      push('newline', i, i + 1);
      i++;
      continue;
    }
    if (c === '/' && text[i + 1] === '/') {
      const end = text.indexOf('\n', i);
      const stop = end === -1 ? text.length : end;
      push('comment', i, stop);
      i = stop;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      if (end === -1) {
        diagnostics.push({ severity: 'error', code: 'unterminated-comment', message: 'Block comment is not closed', file, span: { start: i, end: text.length } });
        push('comment', i, text.length);
        i = text.length;
      } else {
        push('comment', i, end + 2);
        i = end + 2;
      }
      continue;
    }
    if (c === '"') {
      let j = i + 1;
      let value = '';
      let closed = false;
      while (j < text.length) {
        const d = text[j]!;
        if (d === '\\' && j + 1 < text.length) {
          const e = text[j + 1]!;
          value += e === 'n' ? '\n' : e === 't' ? '\t' : e;
          j += 2;
          continue;
        }
        if (d === '"') {
          closed = true;
          j++;
          break;
        }
        if (d === '\n') break;
        value += d;
        j++;
      }
      if (!closed) diagnostics.push({ severity: 'error', code: 'unterminated-string', message: 'String is not closed', file, span: { start: i, end: j } });
      push('string', i, j, value);
      i = j;
      continue;
    }
    if (c === '-' && text[i + 1] === '>') {
      push('arrow', i, i + 2);
      i += 2;
      continue;
    }
    if (c === '~' && text[i + 1] === '>') {
      push('async-arrow', i, i + 2);
      i += 2;
      continue;
    }
    if ((c === '=' || c === '!') && text[i + 1] === '=') {
      push('op', i, i + 2);
      i += 2;
      continue;
    }
    if (/[0-9]/.test(c) || (c === '-' && /[0-9]/.test(text[i + 1] ?? ''))) {
      let j = i + 1;
      while (j < text.length && /[0-9.]/.test(text[j]!)) j++;
      // A number immediately followed by identifier chars is an identifier (e.g. 0004-use-kafka, eu-west-2 parts).
      if (j < text.length && /[A-Za-z_\-]/.test(text[j]!) && !(text[j] === '-' && text[j + 1] === '>')) {
        while (j < text.length && isIdentPart(text[j]!) && !(text[j] === '-' && text[j + 1] === '>')) j++;
        push('ident', i, j);
      } else push('number', i, j);
      i = j;
      continue;
    }
    if (isIdentStart(c)) {
      let j = i + 1;
      while (j < text.length && isIdentPart(text[j]!)) {
        if (text[j] === '-' && text[j + 1] === '>') break; // a->b
        j++;
      }
      push('ident', i, j);
      i = j;
      continue;
    }
    const single: Record<string, TokenType> = {
      '{': 'lbrace', '}': 'rbrace', '[': 'lbracket', ']': 'rbracket', '(': 'lparen', ')': 'rparen',
      ',': 'comma', ':': 'colon', '=': 'equals', '.': 'dot', '<': 'op', '>': 'op',
    };
    const t = single[c];
    if (t) {
      push(t, i, i + 1);
      i++;
      continue;
    }
    diagnostics.push({ severity: 'error', code: 'unexpected-character', message: `Unexpected character '${c}'`, file, span: { start: i, end: i + 1 } });
    i++;
  }
  tokens.push({ type: 'eof', start: text.length, end: text.length, text: '', value: '', spaceBefore: false });
  return { tokens, diagnostics };
}
