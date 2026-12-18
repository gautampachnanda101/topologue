/** `topo`: the Topologue command line. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import type { Server } from 'node:http';
import { parseArgs } from 'node:util';
import { formatDiagnostic, loadWorkspace } from '@topologue/core';
import { EXPORT_FORMATS, exportModel, type ExportFormat } from '@topologue/interop';
import { startServer } from './serve.js';

const USAGE = `Usage: topo serve [workspace] [--port <number>]
       topo export [workspace] --format <format>[,<format>…] [--view <id>] [--out <dir>]

  workspace   folder containing workspace.topo, or a .topo file (default: .)
  --format    ${EXPORT_FORMATS.join(', ')}, or all
  --view      export one view only
  --out       folder to write to. Without it, a single text file is printed.

With several formats, each one is written to its own folder under --out.

serve opens the workspace in your browser at http://127.0.0.1:<port>/ (default port 4321).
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
      options: { format: { type: 'string', short: 'f' }, view: { type: 'string' }, out: { type: 'string', short: 'o' }, port: { type: 'string', short: 'p' }, help: { type: 'boolean', short: 'h' } },
    });
  } catch (error) {
    return fail((error as Error).message);
  }
  const { values, positionals } = args;
  const [command, workspace = '.', ...extra] = positionals;
  if (values.help) { io.out(USAGE); return 0; }
  if (command !== 'export' && command !== 'serve') { io.err(USAGE); return 1; }
  if (extra.length) return fail(`unexpected argument '${extra[0]}'`);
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
      }
    } catch (error) {
      failed++;
      io.err(`topo: ${format}: ${(error as Error).message}\n`);
    }
  }
  return failed ? 1 : 0;
}

/** `topo serve`: starts the local page and returns at once. The server keeps the process alive. */
function serve(workspace: string, portText: string, io: Io, fail: (message: string) => number): number {
  const port = Number(portText);
  if (!/^\d+$/.test(portText) || port < 1 || port > 65535) return fail(`'${portText}' is not a port number between 1 and 65535`);
  if (loadWorkspace(workspace).diagnostics.some((d) => d.code === 'workspace-not-found')) return fail(`no workspace.topo found at ${workspace}`);
  const { server, url } = startServer({ workspace, port });
  server.on('error', (error) => {
    io.err(`topo: ${error.message}\n`);
    (io.exit ?? ((code) => { process.exitCode = code; }))(1);
  });
  io.started?.(server);
  io.out(`Serving ${workspace}\nOpen ${url} in your browser. Changes you save are written to the .topo files there.\nPress Ctrl+C to stop.\n`);
  return 0;
}
