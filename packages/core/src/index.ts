export * from './ast.js';
export * from './contracts.js';
export * from './diagnostics.js';
export * from './diff.js';
export * from './edits.js';
export * from './fs.js';
export * from './icons.js';
export * from './iconpack.js';
export * from './positions.js';
export * from './services.js';
export * from './lexer.js';
export * from './model.js';
export * from './parser.js';
export { format, printValue, quote } from './printer.js';
export * from './rules.js';
export * from './views.js';
export * from './vocabulary.js';
export { levenshtein, loadSources, loadWorkspace, type LoadOptions } from './workspace.js';

import { checkRules } from './rules.js';
import type { Diagnostic } from './diagnostics.js';
import type { Model } from './model.js';

/** All diagnostics: parse/resolve/built-in checks plus custom rules, sorted by file and position. */
export function check(model: Model): Diagnostic[] {
  return [...model.diagnostics, ...checkRules(model)].sort((a, b) => a.file.localeCompare(b.file) || a.span.start - b.span.start);
}
export * from './marks.js';
export * from './layers.js';
export * from './relations.js';
export * from './notation.js';
export * from './posture.js';
