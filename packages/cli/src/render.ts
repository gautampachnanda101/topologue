import { formatDiagnostic, loadSources } from '@topologue/core';
import { exportModel } from '@topologue/interop';

/** What `render` made of a workspace: the pictures by file name, and what it had to say on the way. */
export interface RenderResult {
  /** false when the workspace has errors; nothing is drawn then */
  ok: boolean;
  /** each error and warning, in the words `topo check` uses */
  problems: string[];
  /** SVG text by file name, one for each view; empty when nothing is drawn */
  pictures: Record<string, string>;
}

/**
 * Draws the pictures of a workspace given as text, in this process: no file is read or written and no program is run
 * (which is what a server that shows pictures needs). It is the same drawing `topo export --format svg` makes.
 */
export function render(source: string, options: { view?: string } = {}): RenderResult {
  const model = loadSources({ '/workspace/workspace.topo': source });
  const problems = model.diagnostics.map((d) => formatDiagnostic(d));
  if (model.diagnostics.some((d) => d.severity === 'error')) return { ok: false, problems, pictures: {} };
  return { ok: true, problems, pictures: exportModel(model, 'svg', { view: options.view }).files };
}
