import type { Span } from './diagnostics.js';

export interface Comment {
  text: string;
  span: Span;
  /** True for a comment on the same line after a statement. */
  trailing: boolean;
}

export interface RefSegment {
  name: string;
  quoted: boolean;
  span: Span;
}

export interface Ref {
  segments: RefSegment[];
  /** Canonical text, e.g. `shop.orders."POST /orders"`. */
  text: string;
  span: Span;
}

export type Value =
  | { type: 'string'; value: string; span: Span }
  | { type: 'number'; value: number; raw: string; span: Span }
  | { type: 'bool'; value: boolean; span: Span }
  | { type: 'ref'; ref: Ref; span: Span }
  | { type: 'list'; items: Value[]; comments?: ListComment[]; span: Span };

/** A comment inside a list: `before` counts the items ahead of it. */
export interface ListComment {
  before: number;
  /** True when it sits on the same line as what precedes it. */
  sameLine: boolean;
  text: string;
}

export interface NamedArg {
  name: string;
  value: Value;
  span: Span;
}

interface StatementBase {
  span: Span;
  /** Comments on their own lines directly before the statement. */
  leading: Comment[];
  trailing?: Comment;
  /** A blank line separated this statement from the previous one. */
  blankBefore: boolean;
}

export interface Block {
  statements: Statement[];
  /** Offset of `{` and `}`. */
  open: number;
  close: number;
  /** Comments inside the block after the last statement. */
  danglingComments: Comment[];
}

export interface ImportStatement extends StatementBase {
  type: 'import';
  alias?: string;
  location: string;
  locationSpan: Span;
}

export interface ElementStatement extends StatementBase {
  type: 'element';
  kind: string;
  kindSpan: Span;
  /** Present for `provides api …` / `provides events …`. */
  provides: boolean;
  id?: string;
  idSpan?: Span;
  /** Where the title and description strings are written, when they are. */
  titleSpan?: Span;
  descriptionSpan?: Span;
  title?: string;
  description?: string;
  values: Value[];
  named: NamedArg[];
  body?: Block;
  /** End of the header (before `{`, or end of statement). */
  headerEnd: number;
}

export interface RelationshipStatement extends StatementBase {
  type: 'relationship';
  source: Ref;
  target: Ref;
  arrow: '->' | '~>';
  label?: string;
  named: NamedArg[];
  body?: Block;
}

export interface FieldStatement extends StatementBase {
  type: 'field';
  name: string;
  fieldType: { name: string; array: boolean; span: Span };
  modifiers: string[];
  named: NamedArg[];
}

export interface PropertyStatement extends StatementBase {
  type: 'property';
  key: string;
  keySpan: Span;
  values: Value[];
  named: NamedArg[];
  /** Source text after the key, for raw-expression properties (deny/require/include/exclude). */
  raw: string;
  rawSpan: Span;
  body?: Block;
}

export type Statement = ImportStatement | ElementStatement | RelationshipStatement | FieldStatement | PropertyStatement;

export interface SourceFile {
  path: string;
  text: string;
  statements: Statement[];
  /** Comments after the last statement. */
  danglingComments: Comment[];
}

export const refText = (segments: { name: string; quoted: boolean }[]): string =>
  segments.map((s) => (s.quoted ? JSON.stringify(s.name) : s.name)).join('.');
