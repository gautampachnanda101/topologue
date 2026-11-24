/** Source positions and diagnostics shared by every stage (lexer, parser, model, rules). */

export interface Span {
  /** Offset of the first character (inclusive). */
  start: number;
  /** Offset after the last character (exclusive). */
  end: number;
}

export type Severity = 'error' | 'warning' | 'info';

export interface Diagnostic {
  severity: Severity;
  /** Stable machine-readable code, e.g. `unresolved-reference`. */
  code: string;
  message: string;
  file: string;
  span: Span;
  /** Optional related locations (e.g. the first definition of a duplicate). */
  related?: { file: string; span: Span; message: string }[];
}

/** Converts offsets to 1-based line/column and back. */
export class LineIndex {
  private readonly starts: number[] = [0];
  constructor(readonly text: string) {
    for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) this.starts.push(i + 1);
  }
  position(offset: number): { line: number; column: number } {
    let lo = 0;
    let hi = this.starts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.starts[mid]! <= offset) lo = mid;
      else hi = mid - 1;
    }
    return { line: lo + 1, column: offset - this.starts[lo]! + 1 };
  }
  lineStart(line: number): number {
    return this.starts[Math.max(0, Math.min(line - 1, this.starts.length - 1))]!;
  }
  /** Offset of the start of the line containing `offset`. */
  startOfLine(offset: number): number {
    return this.lineStart(this.position(offset).line);
  }
  /** Offset just after the newline ending the line containing `offset` (or text end). */
  endOfLine(offset: number): number {
    const nl = this.text.indexOf('\n', offset);
    return nl === -1 ? this.text.length : nl + 1;
  }
  get lineCount(): number {
    return this.starts.length;
  }
}

export function formatDiagnostic(d: Diagnostic, text?: string): string {
  const pos = text !== undefined ? new LineIndex(text).position(d.span.start) : undefined;
  const where = pos ? `${d.file}:${pos.line}:${pos.column}` : d.file;
  return `${where} ${d.severity} [${d.code}] ${d.message}`;
}
