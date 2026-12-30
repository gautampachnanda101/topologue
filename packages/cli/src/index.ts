/** `topo`: the Topologue command line. */
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import type { Server } from 'node:http';
import { parseArgs } from 'node:util';
import type { ElementStatement } from '@topologue/core';
import { QUIET_SHAPES, SHAPES, check, formatDiagnostic, loadWorkspace, placeGlyph, tileColour, type Model } from '@topologue/core';
import { EXPORT_FORMATS, exportModel, importBom, type ExportFormat } from '@topologue/interop';
import { startServer, workspacesIn } from './serve.js';
import { EXAMPLES, KIT, VERSION } from './kit.js';
import { GUIDE, NEXT_STEP } from './steps.js';
import { MANIFEST_NAME, hashOf, manifestFor, type ListedFile } from './manifest.js';
import { scanFolder } from './scan.js';
import { PAGES, START, render, suggest } from './help.js';
import { styler, wantsColour, type Style } from './style.js';
import { initHome, readConfig, topoHome } from './home.js';
import { ASSISTANTS, choose, install, remove, verify, type Done } from './assistants.js';

const USAGE = `Usage: topo serve [workspace] [--port <number>]
       topo export [workspace] --format <format>[,<format>…] [--view <id>] [--out <dir>]
       topo check [workspace] [--strict] [--against <dir> --format <format>[,<format>…]]
       topo formats [format]
       topo examples [name] [--out <dir>]
       topo import <bill> [--out <dir>] [--system <id>] [--depth <n>] [--owner <pod>] [--force]
       topo home [--init]
       topo language
       topo agent [name] [--out <dir>]
       topo agent install|remove|check [--for <assistant>[,…]|all|auto] [--dir <folder>] [--dry-run] [--force]
       topo agent assistants
       topo version
       topo --version
       topo icons [--out <dir>]
       topo uuid [workspace]
       topo scan [folder] [--strict]

  workspace   folder containing workspace.topo, or a .topo file (default: .)
  --format    ${EXPORT_FORMATS.join(', ')}, or all
  --view      export one view only
  --out       folder to write to. Without it, a single text file is printed.

With several formats, each one is written to its own folder under --out.

check lists the errors and warnings, including your rule blocks, and exits 1 on an error (or on a warning with --strict).
With --against it also exports the formats and fails if a file in <dir> is missing or differs, so a pipeline can catch diagrams that are out of date.

Commands
  serve      open the editor in your browser, on this computer (port 4321)
  export     write the workspace as pictures, documents and diagram files
  check      list what is wrong in a workspace; exits 1, so a build can stop on it
  scan       find the workspaces under a folder and say what each is missing
  uuid       give a workspace an identity that never changes, for tools that find it by that

  examples   the example workspaces that come with this program
  import     turn a software or cryptographic bill of materials (CycloneDX, SPDX) into a workspace
  formats    what to do with the files each export format writes
  language   the Topo language reference for this version
  icons      the shapes (shape, icon) you can give a box in a .topo file
  home       where topo keeps its settings, the examples and your workspaces
  agent      steering and skills so an AI agent can draw with topo
  version    the version, and what it runs on

What to do with each export format is in the guide: ${GUIDE}
`;

export { render, type RenderResult } from './render.js';

export interface Io {
  out: (text: string) => void;
  err: (text: string) => void;
  /** Called with the exit code if the server stops on an error. Default: set the process exit code. */
  exit?: (code: number) => void;
  /** Called with the running server, so a caller can stop it. */
  started?: (server: Server) => void;
  /** Whether to colour what goes to each stream. Default: no colour. */
  colour?: { out: boolean; err: boolean };
}

/** Where an export file goes. Names that would leave the output folder are refused. */
export function inside(root: string, name: string): string {
  const path = resolve(root, name);
  if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error(`refusing to write outside ${root}: ${name}`);
  return path;
}

/** Runs one command and returns the exit code. */
export function run(argv: string[], given: Io = { out: (t) => process.stdout.write(t), err: (t) => process.stderr.write(t), colour: { out: wantsColour(process.env, process.stdout.isTTY === true), err: wantsColour(process.env, process.stderr.isTTY === true) } }): number {
  const io = painted(given);
  const sOut = styler(given.colour?.out ?? false), sErr = styler(given.colour?.err ?? false);
  const fail = (message: string) => { io.err(`${sErr.red('topo:')} ${message}\n`); return 1; };
  let args;
  try {
    args = parseArgs({
      args: argv, allowPositionals: true,
      options: { strict: { type: 'boolean' }, against: { type: 'string' }, format: { type: 'string', short: 'f' }, view: { type: 'string' }, out: { type: 'string', short: 'o' }, port: { type: 'string', short: 'p' }, version: { type: 'boolean', short: 'v' }, init: { type: 'boolean' }, system: { type: 'string' }, depth: { type: 'string' }, owner: { type: 'string' }, force: { type: 'boolean' }, for: { type: 'string' }, dir: { type: 'string' }, 'dry-run': { type: 'boolean' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    return fail((error as Error).message);
  }
  const { values, positionals } = args;
  const [command, workspace = '.', ...extra] = positionals;
  if (values.help) { io.out(command !== undefined && command in PAGES ? render(command, sOut) : overview(sOut)); return 0; }
  if (values.version) { io.out(`${version()}\n`); return 0; }
  if (command === 'version') return positionals[1] === undefined ? (io.out(`topo ${version()}\nnode ${process.version}, ${process.platform} ${process.arch}\n`), 0) : fail(`unexpected argument '${positionals[1]}'`);
  if (command === 'help') return help(positionals[1], positionals[2], sOut, io, fail);
  if (command !== undefined && !(command in PAGES)) {
    fail(`unknown command '${command}'.${didYouMean(command, [...Object.keys(PAGES), 'help'])} Run topo help to see every command.`);
    io.err('\n' + USAGE);
    return 1;
  }
  if (command === undefined) { io.err(overview(sErr)); return 1; }
  if (command === 'icons') return icons(values.out, positionals[1], io, fail);
  if (command === 'formats') return describeFormats(positionals[1], positionals[2], io, fail);
  if (command === 'language') return positionals[1] === undefined ? (io.out(KIT['language.md']!), 0) : fail(`unexpected argument '${positionals[1]}'`);
  if (command === 'home') return home(positionals[1], values.init === true, io, fail);
  if (command === 'examples') return examples(positionals[1], positionals[2], values.out, io, fail);
  if (command === 'import') return importBill(positionals[1], positionals[2], values, io, fail);
  if (command === 'agent') return AGENT_ACTIONS.includes(positionals[1] ?? '') ? assistants(positionals[1]!, positionals[2], values, io, fail) : agent(positionals[1], positionals[2], values.out, io, fail);
  if (extra.length) return fail(`unexpected argument '${extra[0]}'`);
  if (command === 'scan') return scan(resolve(workspace), values.strict === true, io, fail);
  if (command === 'uuid') return uuidOf(resolve(workspace), io, fail);
  if (command === 'check') return checkWorkspace(resolve(workspace), values, io, fail);
  let config;
  try { config = readConfig(topoHome()); } catch (error) { return fail((error as Error).message); }
  if (command === 'serve') {
    const target = positionals[1] === undefined ? fromHome(resolve(workspace)) : { path: resolve(workspace), made: false };
    return typeof target === 'string' ? fail(target) : serve(target.path, values.port ?? config.port ?? '4321', io, fail, target.made);
  }
  values.format ??= config.format;
  if (!values.format) return fail('export needs --format; see topo --help');

  const formats = values.format === 'all' ? EXPORT_FORMATS : (values.format.split(',') as ExportFormat[]);
  const unknown = formats.find((f) => !EXPORT_FORMATS.includes(f));
  if (unknown !== undefined) return fail(`unknown format '${unknown}'; see topo --help`);

  const model = loadWorkspace(resolve(workspace));
  const errors = model.diagnostics.filter((d) => d.severity === 'error');
  if (errors.length) {
    for (const d of errors) io.err(formatDiagnostic(d) + '\n');
    return fail('the workspace has errors; nothing was exported');
  }

  let failed = 0;
  const written: ExportFormat[] = [];
  const listed: ListedFile[] = [];
  for (const format of formats) {
    try {
      const result = exportModel(model, format, { view: values.view });
      for (const note of result.notes) io.err(`${format}: ${note.level}: ${note.item}: ${note.message}\n`);
      const entries: [string, string | Uint8Array][] = [...Object.entries(result.files), ...Object.entries(result.binary ?? {})];
      if (!entries.length) {
        // With many formats, one that has nothing to draw isn't a failure.
        if (formats.length === 1) return fail('nothing to export');
      } else if (values.out === undefined) {
        const [only] = entries;
        if (formats.length > 1 || entries.length > 1 || typeof only![1] !== 'string') return fail('this export writes files; add --out <dir>');
        io.out(only![1]);
      } else {
        const root = resolve(values.out, formats.length > 1 ? format : '.');
        for (const [name, data] of entries) {
          const path = inside(root, name);
          mkdirSync(dirname(path), { recursive: true });
          writeFileSync(path, data);
          io.out(join(values.out, formats.length > 1 ? format : '', name) + '\n');
          listed.push({ format, path: (formats.length > 1 ? `${format}/` : '') + name, sha256: hashOf(data) });
        }
        written.push(format);
      }
    } catch (error) {
      failed++;
      io.err(`topo: ${format}: ${(error as Error).message}\n`);
    }
  }
  const manifested = written.length > 0 && values.out !== undefined;
  if (manifested) writeFileSync(join(resolve(values.out!), MANIFEST_NAME), manifestFor(model, VERSION, written, listed, resolve(values.out!)));
  if (written.length && written.length <= 3) for (const f of written) io.err(`Next: ${f}: ${NEXT_STEP[f]}\n`);
  else if (written.length) io.err('Next: run `topo formats` to see what to do with each format, or read ' + GUIDE + '\n');
  if (manifested) io.err(`Wrote ${join(values.out!, MANIFEST_NAME)}: what is in this folder and the source it came from.\n`);
  if (manifested && model.workspace.uuid === undefined) io.err('Tip: run `topo uuid` once and commit the change. A tool that reads this folder, such as the Backstage plugin, then finds it by that id even after files move.\n');
  return failed ? 1 : 0;
}

/** `topo formats`: what to do with the files of each format. */
function describeFormats(name: string | undefined, stray: string | undefined, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  if (name !== undefined && !EXPORT_FORMATS.includes(name as ExportFormat)) return fail(`unknown format '${name}'; run topo formats to list them`);
  for (const f of name === undefined ? EXPORT_FORMATS : [name as ExportFormat]) io.out(`${f.padEnd(12)} ${NEXT_STEP[f]}\n`);
  if (name !== undefined) io.out(`\nThe full steps are in the guide: ${GUIDE}\n`);
  return 0;
}

/** `topo icons`: lists every shape, and with `--out` writes a sheet that shows them. */
function icons(out: string | undefined, stray: string | undefined, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  for (const shape of SHAPES) io.out(`${shape.padEnd(14)} ${QUIET_SHAPES.has(shape) ? 'not drawn (the kind says it)' : 'drawn on the box'}\n`);
  if (out === undefined) return 0;
  const cell = 120;
  const cells = SHAPES.map((shape, i) => {
    const x = (i % 6) * cell, y = Math.floor(i / 6) * cell;
    const lines = placeGlyph(shape, x + 36 + 8, y + 14 + 8, 32)!;
    return `<g><rect x="${x + 36}" y="${y + 14}" width="48" height="48" rx="8" fill="${tileColour(shape)}"/><g fill="none" stroke="#ffffff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${lines.map((l) => `<polyline points="${l.map((p) => p.join(',')).join(' ')}"/>`).join('')}</g><text x="${x + 60}" y="${y + 90}" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#101c24">${shape}</text></g>`;
  });
  const rows = Math.ceil(SHAPES.length / 6);
  const sheet = `<svg xmlns="http://www.w3.org/2000/svg" width="${cell * 6}" height="${rows * cell}" viewBox="0 0 ${cell * 6} ${rows * cell}" role="img" aria-label="Every shape Topologue draws"><rect width="100%" height="100%" fill="#f4f1ea"/>${cells.join('')}</svg>\n`;
  const path = inside(resolve(out), 'icons.svg');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, sheet);
  io.out(join(out, 'icons.svg') + '\n');
  return 0;
}

/** `topo serve`: starts the local page and returns at once. The server keeps the process alive. */
function serve(workspace: string, portText: string, io: Io, fail: (message: string) => number, made = false): number {
  const home = topoHome();
  const isExamples = workspace === join(home, 'examples');
  const isMine = workspace === join(home, 'workspaces') && existsSync(workspace);
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) return fail(`'${portText}' is not a port number between 1 and 65535`);
  const found = !loadWorkspace(workspace).diagnostics.some((d) => d.code === 'workspace-not-found');
  const holdsWorkspaces = !found && workspacesIn(workspace).length > 0;
  if (!found && !holdsWorkspaces && !isMine) return fail(`no workspace.topo found at ${workspace}`);
  const { server, url } = startServer({ workspace, port, canCreate: !isExamples });
  server.on('error', (error) => {
    io.err(`topo: ${error.message}\n`);
    (io.exit ?? ((code) => { process.exitCode = code; }))(1);
  });
  io.started?.(server);
  const where = found ? '' : made ? `Made ${workspace} for your workspaces.\nNew workspaces are saved in ${workspace}\n` : isExamples ? 'These examples are a copy to look at. To make your own, run topo home --init and put them in the workspaces folder it makes.\n' : `New workspaces are saved in ${workspace}\n`;
  io.out(`Serving ${workspace}\nOpen ${url} in your browser. Changes you save are written to the .topo files there.\n${where}Press Ctrl+C to stop.\n`);
  return 0;
}

/** The files one format writes, by name. */
function filesOf(model: Model, format: ExportFormat): [string, string | Uint8Array][] {
  const result = exportModel(model, format);
  return [...Object.entries(result.files), ...Object.entries(result.binary ?? {})];
}

/** `topo check`: problems in the workspace and, with --against, diagrams that no longer match it. */
/** topo scan: finds the workspaces under a folder and says what each is missing. */
function scan(root: string, strict: boolean, io: Io, fail: (message: string) => number): number {
  if (!existsSync(root) || !statSync(root).isDirectory()) return fail(`${root} is not a folder`);
  const found = scanFolder(root, manifestCurrent);
  for (const line of found.lines) io.out(line + '\n');
  io.out(`${found.workspaces} workspace${found.workspaces === 1 ? '' : 's'}, ${found.errors} error${found.errors === 1 ? '' : 's'}, ${found.warnings} warning${found.warnings === 1 ? '' : 's'}\n`);
  if (found.errors) return fail(`${found.errors} error${found.errors === 1 ? '' : 's'} found`);
  return strict && found.warnings ? fail(`--strict: ${found.warnings} warning${found.warnings === 1 ? '' : 's'} found`) : 0;
}

/** topo uuid: gives the workspace an identity that never changes, even when it is moved or renamed. */
function uuidOf(workspace: string, io: Io, fail: (message: string) => number): number {
  const model = loadWorkspace(workspace);
  if (model.diagnostics.some((d) => d.code === 'workspace-not-found')) return fail(`no workspace found at ${workspace}`);
  if (model.workspace.uuid !== undefined) {
    io.out(model.workspace.uuid + '\n');
    io.err('This workspace already has a uuid. It never changes, so nothing was written.\n');
    return 0;
  }
  if (model.diagnostics.some((d) => d.severity === 'error')) return fail('the workspace has errors, so nothing was written. Run topo check, fix them, then try again.');
  const root = model.files.find((f) => f.prefix === '' && f.file.statements.some((s) => s.type === 'element' && s.kind === 'workspace'));
  const block = root?.file.statements.find((s): s is ElementStatement => s.type === 'element' && s.kind === 'workspace');
  if (!root || !block) return fail('there is no workspace block to put the uuid in. Start the file with: workspace <id> "<title>"');
  const id = randomUUID();
  const line = `uuid "${id}"`;
  const text = root.file.text;
  let patched: string;
  if (!block.body) patched = text.slice(0, block.headerEnd) + ` {\n  ${line}\n}` + text.slice(block.headerEnd);
  else {
    const after = block.body.open + 1;
    const lineBreak = /^[ \t]*\r?\n/.test(text.slice(after));
    patched = text.slice(0, after) + (lineBreak ? `\n  ${line}` : `\n  ${line}\n  `) + text.slice(after + (lineBreak ? 0 : /^[ \t]*/.exec(text.slice(after))![0].length));
  }
  writeFileSync(root.file.path, patched);
  io.out(id + '\n');
  io.err(`Added a uuid to ${root.file.path}. Commit it: it never changes.\n`);
  return 0;
}

/** Whether the manifest in an export folder is what topo export would write now, for the formats it lists. */
function manifestCurrent(model: Model, path: string, folder: string): boolean {
  let formats: unknown;
  try { formats = (JSON.parse(readFileSync(path, 'utf8')) as { formats?: unknown }).formats; } catch { return false; }
  if (!Array.isArray(formats) || !formats.every((f) => EXPORT_FORMATS.includes(f))) return false;
  const listed: ListedFile[] = [];
  for (const format of formats as ExportFormat[]) {
    for (const [name, data] of filesOf(model, format)) listed.push({ format, path: (formats.length > 1 ? `${format}/` : '') + name, sha256: hashOf(data) });
  }
  return manifestFor(model, VERSION, formats as string[], listed, folder) === readFileSync(path, 'utf8');
}

function checkWorkspace(workspace: string, values: { strict?: boolean; against?: string; format?: string }, io: Io, fail: (message: string) => number): number {
  const formats = values.format === 'all' ? EXPORT_FORMATS : values.format?.split(',') as ExportFormat[] | undefined;
  if (values.against !== undefined && !formats) return fail('--against needs --format, to say which formats to compare');
  const unknown = formats?.find((f) => !EXPORT_FORMATS.includes(f));
  if (unknown !== undefined) return fail(`unknown format '${unknown}'; see topo --help`);

  const model = loadWorkspace(workspace);
  const found = check(model);
  for (const d of found) io.out(formatDiagnostic(d) + '\n');
  const errors = found.filter((d) => d.severity === 'error').length, warnings = found.length - errors;
  io.out(found.length ? `${errors} error${errors === 1 ? '' : 's'}, ${warnings} warning${warnings === 1 ? '' : 's'}\n` : 'No problems.\n');
  let code = 0;
  if (errors) code = fail(`the workspace has ${errors} error${errors === 1 ? '' : 's'}`);
  else if (values.strict && warnings) code = fail(`--strict: the workspace has ${warnings} warning${warnings === 1 ? '' : 's'}`);

  if (values.against !== undefined && formats && !errors) {
    let compared = 0, stale = 0;
    for (const format of formats) {
      for (const [name, data] of filesOf(model, format)) {
        const rel = join(formats.length > 1 ? format : '', name);
        const path = inside(resolve(values.against), rel);
        compared++;
        if (!existsSync(path)) { io.out(`missing: ${rel}\n`); stale++; }
        else if (!Buffer.from(data).equals(readFileSync(path))) { io.out(`out of date: ${rel}\n`); stale++; }
      }
    }
    const manifest = join(resolve(values.against), MANIFEST_NAME);
    if (existsSync(manifest)) {
      compared++;
      if (manifestCurrent(model, manifest, resolve(values.against))) { /* matches */ } else { io.out(`out of date: ${MANIFEST_NAME}\n`); stale++; }
    }
    if (stale) code = fail(`${stale} of ${compared} diagram files do not match the workspace; run topo export again`);
    else io.out(`All ${compared} diagram files in ${values.against} match the workspace.\n`);
  }
  return code;
}

/** The version of this program, from its package.json. */
function version(): string {
  return VERSION;
}

const AGENT_ITEMS: Record<string, [string, string]> = {
  steering: ['steering.md', 'standing rules for an agent that draws with Topologue'],
  'scan-repository': ['skills/scan-repository/SKILL.md', 'read a codebase and draft a workspace from the evidence'],
  'draw-architecture': ['skills/draw-architecture/SKILL.md', 'write a workspace and export the pictures'],
  'check-architecture': ['skills/check-architecture/SKILL.md', 'check a workspace and committed diagrams'],
  'write-architecture-docs': ['skills/write-architecture-docs/SKILL.md', 'write plain, grounded architecture docs from a workspace and the code'],
  'import-bills': ['skills/import-bills/SKILL.md', 'read a software or cryptographic bill and write the rules that check it'],
  'review-compliance': ['skills/review-compliance/SKILL.md', 'read the Compliance picture, explain each red and amber with its evidence, and propose the fix'],
};

/** `topo agent`: the steering and skills for an AI agent, as they belong to this version of the program. */
function agent(name: string | undefined, stray: string | undefined, out: string | undefined, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  if (name !== undefined && !(name in AGENT_ITEMS)) return fail(`unknown item '${name}'; run topo agent to list them`);
  if (out !== undefined) {
    if (name !== undefined) return fail('--out writes everything; leave the name out');
    const files = { ...KIT, 'VERSION': `topo ${version()}\n` };
    for (const [file, text] of Object.entries(files)) {
      const path = inside(resolve(out), file);
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, text);
      io.out(join(out, file) + '\n');
    }
    io.err(`Next: copy ${join(out, 'steering.md')} into your agent's instruction file and ${join(out, 'skills')} to where it reads skills. They match topo ${version()}.\n`);
    return 0;
  }
  if (name !== undefined) { io.out(KIT[AGENT_ITEMS[name]![0]]!); return 0; }
  for (const [item, [, what]] of Object.entries(AGENT_ITEMS)) io.out(`${item.padEnd(20)} ${what}\n`);
  io.out('\nname one to print it, or add --out <dir> to write them all.\n');
  return 0;
}

const AGENT_ACTIONS = ['install', 'remove', 'check', 'assistants'];

/** `topo agent install | remove | check | assistants`: set up the steering and skills for the AI assistants a repository uses. */
function assistants(action: string, stray: string | undefined, values: { for?: string; dir?: string; 'dry-run'?: boolean; force?: boolean; out?: string }, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  if (action === 'assistants') {
    for (const [id, a] of Object.entries(ASSISTANTS)) io.out(`${id.padEnd(9)} ${a.label}\n${' '.repeat(10)}writes ${a.how}\n`);
    io.out('\nchoose with --for <name>[,<name>], --for all, or leave it out to use the ones this repository already has.\n');
    return 0;
  }
  const root = resolve(values.dir ?? '.'), dry = values['dry-run'] === true;
  let ids: string[];
  try { ids = choose(values.for, root); } catch (error) { return fail((error as Error).message); }
  const done: Done[] = action === 'install' ? install(root, ids, { dry, force: values.force === true }) : action === 'remove' ? remove(root, ids, { dry }) : verify(root, ids);
  io.err(`${action === 'check' ? 'Checking' : dry ? 'Would write for' : action === 'install' ? 'Setting up' : 'Removing from'}: ${ids.map((id) => ASSISTANTS[id]!.label.split(' (')[0]).join(', ')}${values.for === undefined ? ' (found in this folder)' : ''}\n`);
  for (const d of done) io.out(`${(dry && d.outcome !== 'unchanged' && action !== 'check' ? `would be ${d.outcome}` : d.outcome).padEnd(18)} ${d.path}${d.why ? `  (${d.why})` : ''}\n`);
  const bad = done.filter((d) => ['blocked', 'missing', 'stale'].includes(d.outcome) && action !== 'remove');
  if (action === 'install' && !dry) io.err(bad.length ? 'Some files were left alone; see above.\n' : `Done. They match topo ${version()}. Next: open the repository in your assistant and ask it to draw the architecture. Run topo agent check any time to see that they are still there and current.\n`);
  if (action === 'check' && !bad.length) io.err('Everything is in place and matches this version of topo.\n');
  return bad.length ? 1 : 0;
}

/** `topo import`: a bill of materials as a workspace. Without --out it prints the text, so it can be piped. */
function importBill(file: string | undefined, stray: string | undefined, values: { out?: string; system?: string; depth?: string; owner?: string; force?: boolean }, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  if (file === undefined) return fail('import needs a file: topo import <bill.json or bill.xml>; see topo help import');
  let source: string;
  try { source = readFileSync(resolve(file), 'utf8'); } catch { return fail(`cannot read ${file}`); }
  const depth = values.depth === undefined ? undefined : Number(values.depth);
  let done;
  try { done = importBom(source, { system: values.system, depth, owner: values.owner }); } catch (error) { return fail(`${file}: ${(error as Error).message}`); }
  for (const n of done.notes) io.err(`${n.level}: ${n.item}: ${n.message}\n`);
  if (values.out === undefined) {
    io.out(done.topo);
    io.err(`Next: save this as workspace.topo in a folder, or use --out <dir>, then run topo check <dir>.\n`);
    return 0;
  }
  const path = inside(resolve(values.out), 'workspace.topo');
  if (existsSync(path) && values.force !== true) return fail(`${join(values.out, 'workspace.topo')} already exists; choose another folder, or add --force to replace it`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, done.topo);
  io.out(join(values.out, 'workspace.topo') + '\n');
  io.err(`Imported ${done.imported} of ${done.components} parts from ${done.format}. Next: topo check ${values.out}, then topo serve ${values.out}\n`);
  return 0;
}

/** The example folders another example imports with `import x from "../name"`. */
const needs = (name: string): string[] => [...EXAMPLES[name]!['workspace.topo']!.matchAll(/import\s+\w+\s+from\s+"\.\.\/([\w-]+)"/g)].map((m) => m[1]!).filter((n) => n in EXAMPLES);

/** `topo examples`: the example workspaces that come with this program. */
function examples(name: string | undefined, stray: string | undefined, out: string | undefined, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  if (name !== undefined && !(name in EXAMPLES)) return fail(`unknown example '${name}'; run topo examples to list them`);
  if (out !== undefined) {
    const chosen = name === undefined ? Object.keys(EXAMPLES) : [...new Set([name, ...needs(name)])];
    for (const example of chosen) {
      for (const [file, text] of Object.entries(EXAMPLES[example]!)) {
        const path = inside(resolve(out), join(example, file));
        mkdirSync(dirname(path), { recursive: true });
        writeFileSync(path, text);
        io.out(join(out, example, file) + '\n');
      }
    }
    io.err(`Next: topo serve ${join(out, name ?? '')}\n`);
    return 0;
  }
  if (name !== undefined) { io.out(EXAMPLES[name]!['workspace.topo']!); return 0; }
  for (const example of Object.keys(EXAMPLES)) {
    const title = /^[ \t]*workspace[ \t]+[^\s"{]+[ \t]+"((?:[^"\\\n]|\\.)*)"/m.exec(EXAMPLES[example]!['workspace.topo']!)![1];
    io.out(`${example.padEnd(24)} ${title}\n`);
  }
  io.out('\nname one to print it, or add --out <dir> to write it (or all of them) into a folder.\n');
  return 0;
}

/** `topo home`: where the home folder is, what is in it, and with --init, creates it. */
function home(stray: string | undefined, init: boolean, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  const dir = topoHome();
  io.out(`${dir}\n`);
  if (init) {
    let written: string[];
    try { written = initHome(dir); } catch (error) { return fail(`could not create ${dir}: ${(error as Error).message}`); }
    io.out(written.length ? `Wrote ${written.length} file${written.length === 1 ? '' : 's'}. Nothing that was already there was changed.\n` : 'Everything was already there. Nothing was changed.\n');
    io.err(`Next: topo serve ${join(dir, 'examples')}, or put your own workspaces in ${join(dir, 'workspaces')} and run topo serve from any folder.\n`);
    return 0;
  }
  io.out(existsSync(dir) ? `settings    ${existsSync(join(dir, 'config.json')) ? 'config.json' : 'none'}\nworkspaces  ${workspacesIn(join(dir, 'workspaces')).length}\nexamples    ${workspacesIn(join(dir, 'examples')).length}\n` : 'It does not exist yet. Run topo home --init to create it.\n');
  return 0;
}

/** With no workspace named: this folder if it holds one, otherwise your workspaces, then the examples, in the home folder. A first run makes the workspaces folder. An error comes back as text. */
function fromHome(here: string): { path: string; made: boolean } | string {
  if (!loadWorkspace(here).diagnostics.some((d) => d.code === 'workspace-not-found') || workspacesIn(here).length) return { path: here, made: false };
  const dir = topoHome();
  // Your own workspaces folder wins as soon as it exists, even when it is empty, so what you make there is always found again.
  if (existsSync(join(dir, 'workspaces'))) return { path: join(dir, 'workspaces'), made: false };
  if (workspacesIn(join(dir, 'examples')).length) return { path: join(dir, 'examples'), made: false };
  // Nothing to show yet: make the place your workspaces will live, so the page can offer to make the first one.
  try {
    mkdirSync(join(dir, 'workspaces'), { recursive: true });
  } catch (error) {
    return `could not make ${join(dir, 'workspaces')}: ${(error as Error).message}. Run topo home --init, or name a folder: topo serve <folder>.`;
  }
  return { path: join(dir, 'workspaces'), made: true };
}

/** Colours the parts of the output that carry meaning, when the stream shows colour. */
function painted(io: Io): Io {
  const out = styler(io.colour?.out ?? false), err = styler(io.colour?.err ?? false);
  return {
    ...io,
    out: (text) => io.out(text
      .replace(/^No problems\./, (m) => out.green(m))
      .replace(/^(\d+ errors?, \d+ warnings?)$/m, (m) => (m.startsWith('0 ') ? out.yellow(m) : out.red(m)))
      .replace(/^(missing|out of date):/gm, (m) => out.red(m))),
    err: (text) => io.err(text.replace(/^Next:/, (m) => err.cyan(m))),
  };
}

/** The overview: the usage lines, where to start, and where more help is. */
function overview(s: Style): string {
  const usage = USAGE.replace(/^Usage:/, s.bold('Usage:')).replace(/^Commands$/m, s.bold('Commands')).replace(/\btopo (serve|export|check|formats|examples|home|language|agent|icons|version)\b/g, (m) => s.cyan(m));
  const start = START.map(([command, what]) => `  ${s.cyan(command)}\n      ${s.dim(what)}`).join('\n');
  return `${usage}\n${s.bold('Start here')}\n${start}\n\n${s.bold('More help')}\n  ${s.cyan('topo help <command>')}   a page for one command, with examples (also: topo <command> --help)\n  ${s.cyan('topo formats')}          what to do with each export format\n  Guide: ${GUIDE}\n\n${s.bold('Colour')}\n  Colour shows only in a terminal. Set NO_COLOR=1 to turn it off, or FORCE_COLOR=1 to keep it when you pipe the output.\n`;
}

/** `topo help [command]`. */
function help(name: string | undefined, stray: string | undefined, s: Style, io: Io, fail: (message: string) => number): number {
  if (stray !== undefined) return fail(`unexpected argument '${stray}'`);
  if (name === undefined) { io.out(overview(s)); return 0; }
  if (!(name in PAGES)) {
    return fail(`no help for '${name}'.${didYouMean(name, Object.keys(PAGES))} Run topo help to see every command.`);
  }
  io.out(render(name, s));
  return 0;
}

/** " Did you mean 'x'?" when a command name is a near miss, otherwise nothing. */
function didYouMean(word: string, names: string[]): string {
  const near = suggest(word, names);
  return near === undefined ? '' : " Did you mean '" + near + "'?";
}
