/** `topo`: the Topologue command line. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import type { Server } from 'node:http';
import { parseArgs } from 'node:util';
import { QUIET_SHAPES, SHAPES, check, formatDiagnostic, loadWorkspace, placeGlyph, tileColour, type Model } from '@topologue/core';
import { EXPORT_FORMATS, exportModel, type ExportFormat } from '@topologue/interop';
import { startServer, workspacesIn } from './serve.js';
import { GUIDE, NEXT_STEP } from './steps.js';

const USAGE = `Usage: topo serve [workspace] [--port <number>]
       topo export [workspace] --format <format>[,<format>…] [--view <id>] [--out <dir>]
       topo check [workspace] [--strict] [--against <dir> --format <format>[,<format>…]]
       topo formats [format]
       topo icons [--out <dir>]

  workspace   folder containing workspace.topo, or a .topo file (default: .)
  --format    ${EXPORT_FORMATS.join(', ')}, or all
  --view      export one view only
  --out       folder to write to. Without it, a single text file is printed.

With several formats, each one is written to its own folder under --out.

check lists the errors and warnings, including your rule blocks, and exits 1 on an error (or on a warning with --strict).
With --against it also exports the formats and fails if a file in <dir> is missing or differs, so a pipeline can catch diagrams that are out of date.

formats says what to do with the files each format writes, so you know how to open or import them. Name a format to see only that one.
export prints the same hint for each format it writes. The full steps are in the guide: ${GUIDE}

icons lists the shapes Topologue draws. With --out it also writes icons.svg, a sheet showing every one.

serve opens the workspace in your browser at http://127.0.0.1:<port>/ (default port 4321).
Give it a folder of workspaces, such as examples, and the page opens the first one, with a selector in the header to switch.
You can look at every view and change the workspace. Saved changes are written to your .topo files.
`;

export interface Io {
  out: (text: string) => void;
  err: (text: string) => void;
  /** Called with the exit code if the server stops on an error. Default: set the process exit code. */
  exit?: (code: number) => void;
  /** Called with the running server, so a caller can stop it. */
  started?: (server: Server) => void;
}

/** Where an export file goes. Names that would leave the output folder are refused. */
export function inside(root: string, name: string): string {
  const path = resolve(root, name);
  if (!path.startsWith(root.endsWith(sep) ? root : root + sep)) throw new Error(`refusing to write outside ${root}: ${name}`);
  return path;
}

/** Runs one command and returns the exit code. */
export function run(argv: string[], io: Io = { out: (t) => process.stdout.write(t), err: (t) => process.stderr.write(t) }): number {
  const fail = (message: string) => { io.err(`topo: ${message}\n`); return 1; };
  let args;
  try {
    args = parseArgs({
      args: argv, allowPositionals: true,
      options: { strict: { type: 'boolean' }, against: { type: 'string' }, format: { type: 'string', short: 'f' }, view: { type: 'string' }, out: { type: 'string', short: 'o' }, port: { type: 'string', short: 'p' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    return fail((error as Error).message);
  }
  const { values, positionals } = args;
  const [command, workspace = '.', ...extra] = positionals;
  if (values.help) { io.out(USAGE); return 0; }
  if (command !== 'export' && command !== 'serve' && command !== 'icons' && command !== 'formats' && command !== 'check') { io.err(USAGE); return 1; }
  if (command === 'icons') return icons(values.out, positionals[1], io, fail);
  if (command === 'formats') return describeFormats(positionals[1], positionals[2], io, fail);
  if (extra.length) return fail(`unexpected argument '${extra[0]}'`);
  if (command === 'check') return checkWorkspace(resolve(workspace), values, io, fail);
  if (command === 'serve') return serve(resolve(workspace), values.port ?? '4321', io, fail);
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
        }
        written.push(format);
      }
    } catch (error) {
      failed++;
      io.err(`topo: ${format}: ${(error as Error).message}\n`);
    }
  }
  if (written.length && written.length <= 3) for (const f of written) io.err(`Next: ${f}: ${NEXT_STEP[f]}\n`);
  else if (written.length) io.err('Next: run `topo formats` to see what to do with each format, or read ' + GUIDE + '\n');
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
function serve(workspace: string, portText: string, io: Io, fail: (message: string) => number): number {
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) return fail(`'${portText}' is not a port number between 1 and 65535`);
  const found = !loadWorkspace(workspace).diagnostics.some((d) => d.code === 'workspace-not-found');
  const holdsWorkspaces = !found && workspacesIn(workspace).length > 0;
  if (!found && !holdsWorkspaces) return fail(`no workspace.topo found at ${workspace}`);
  const { server, url } = startServer({ workspace, port });
  server.on('error', (error) => {
    io.err(`topo: ${error.message}\n`);
    (io.exit ?? ((code) => { process.exitCode = code; }))(1);
  });
  io.started?.(server);
  io.out(`Serving ${workspace}\nOpen ${url} in your browser. Changes you save are written to the .topo files there.\nPress Ctrl+C to stop.\n`);
  return 0;
}

/** The files one format writes, by name. */
function filesOf(model: Model, format: ExportFormat): [string, string | Uint8Array][] {
  const result = exportModel(model, format);
  return [...Object.entries(result.files), ...Object.entries(result.binary ?? {})];
}

/** `topo check`: problems in the workspace and, with --against, diagrams that no longer match it. */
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
    if (stale) code = fail(`${stale} of ${compared} diagram files do not match the workspace; run topo export again`);
    else io.out(`All ${compared} diagram files in ${values.against} match the workspace.\n`);
  }
  return code;
}
