import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { loadWorkspace, type Model } from '@topologue/core';
import { MANIFEST_NAME } from './manifest.js';

/** What `topo scan` found under a folder: one line per thing, and how many problems there are. */
export interface Scanned { lines: string[]; errors: number; warnings: number; workspaces: number }

/** Every folder under `root` with a workspace.topo, and every manifest.json that one of our exports wrote. Dot folders and node_modules are skipped. */
function find(root: string): { workspaces: string[]; manifests: string[] } {
  const workspaces: string[] = [], manifests: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => Number(a.name > b.name) - Number(a.name < b.name))) {
      if (entry.isDirectory()) { if (!entry.name.startsWith('.') && entry.name !== 'node_modules') walk(join(dir, entry.name)); }
      else if (entry.name === 'workspace.topo') workspaces.push(dir);
      else if (entry.name === MANIFEST_NAME) manifests.push(join(dir, entry.name));
    }
  };
  walk(root);
  return { workspaces, manifests };
}

/** The folder a manifest says its source is in, or undefined when the file is not one of ours. */
function sourceOf(manifest: string): string | undefined {
  try {
    const m = JSON.parse(readFileSync(manifest, 'utf8')) as { schema?: unknown; source?: { root?: unknown } };
    if (typeof m.schema !== 'string' || !m.schema.startsWith('topologue-manifest/') || typeof m.source?.root !== 'string') return undefined;
    return resolve(manifest, '..', m.source.root);
  } catch { return undefined; }
}

/**
 * Looks for workspaces under a folder, the way a catalog looks for catalog-info.yaml, and says what each is missing:
 * a uuid, an export, or an export that is out of date. `current` says whether an export folder matches its workspace.
 */
export function scanFolder(root: string, current: (model: Model, manifest: string, folder: string) => boolean): Scanned {
  const { workspaces, manifests } = find(root);
  const here = (path: string) => relative(root, path) || '.';
  const exports = new Map<string, string[]>();
  const lines: string[] = [], problems: { error: boolean; text: string }[] = [];
  for (const manifest of manifests) {
    const source = sourceOf(manifest);
    if (source === undefined) continue;
    if (!workspaces.includes(source)) problems.push({ error: false, text: `${here(manifest)}: an export of a workspace that is not under here` });
    else exports.set(source, [...(exports.get(source) ?? []), manifest]);
  }
  const byUuid = new Map<string, string[]>();
  for (const dir of workspaces) {
    const model = loadWorkspace(dir);
    const { uuid, id } = model.workspace;
    lines.push(`${here(dir)}  ${id ?? '(no id)'}  ${uuid ?? 'no uuid'}`);
    const errors = model.diagnostics.filter((d) => d.severity === 'error').length;
    if (errors) problems.push({ error: true, text: `${here(dir)}: the workspace has ${errors} error${errors === 1 ? '' : 's'}; run topo check` });
    else if (uuid === undefined) problems.push({ error: false, text: `${here(dir)}: no uuid; run topo uuid ${here(dir)}` });
    if (uuid !== undefined) byUuid.set(uuid, [...(byUuid.get(uuid) ?? []), dir]);
    const found = exports.get(dir) ?? [];
    if (!found.length) problems.push({ error: false, text: `${here(dir)}: no export; run topo export ${here(dir)} --format svg,backstage --out <folder>` });
    for (const manifest of found) {
      const ok = !errors && current(model, manifest, resolve(manifest, '..'));
      lines.push(`  export ${here(resolve(manifest, '..'))}: ${errors ? 'cannot tell' : ok ? 'current' : 'out of date'}`);
      if (!errors && !ok) problems.push({ error: false, text: `${here(resolve(manifest, '..'))}: out of date; run topo export again` });
    }
  }
  for (const [uuid, dirs] of byUuid) {
    if (dirs.length > 1) problems.push({ error: true, text: `the uuid ${uuid} is in ${dirs.map(here).join(' and ')}; a copied folder keeps it, so give one a new uuid` });
  }
  const errors = problems.filter((p) => p.error).length;
  for (const p of problems) lines.push(`${p.error ? 'error' : 'warning'}: ${p.text}`);
  return { lines, errors, warnings: problems.length - errors, workspaces: workspaces.length };
}

