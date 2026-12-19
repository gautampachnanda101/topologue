/** The home folder: `~/.topo`, or the folder named in TOPO_HOME. It holds settings, the examples and your workspaces. */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { EXAMPLES } from './kit.js';

export interface Config {
  /** The port `topo serve` uses when --port is not given. */
  port?: string;
  /** The format `topo export` uses when --format is not given. */
  format?: string;
}

/** Where the home folder is. It is not created until `topo home --init`. */
export function topoHome(env: Record<string, string | undefined> = process.env): string {
  return env.TOPO_HOME ? env.TOPO_HOME : join(homedir(), '.topo');
}

/** The settings in config.json. A missing file means no settings; a file that cannot be read is an error. */
export function readConfig(home: string): Config {
  const path = join(home, 'config.json');
  if (!existsSync(path)) return {};
  let data: unknown;
  try { data = JSON.parse(readFileSync(path, 'utf8')); } catch { throw new Error(`${path} is not valid JSON`); }
  if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error(`${path} must hold a JSON object`);
  const { port, format, ...rest } = data as Record<string, unknown>;
  const unknown = Object.keys(rest)[0];
  if (unknown !== undefined) throw new Error(`${path}: unknown setting '${unknown}'; the settings are port and format`);
  if (port !== undefined && (typeof port !== 'number' || !Number.isInteger(port))) throw new Error(`${path}: port must be a whole number`);
  if (format !== undefined && typeof format !== 'string') throw new Error(`${path}: format must be text`);
  return { port: port === undefined ? undefined : String(port), format };
}

/** Creates the folder, with `workspaces/`, a copy of the examples and a config.json. A file that is already there is never overwritten. Returns what it wrote. */
export function initHome(home: string): string[] {
  const written: string[] = [];
  const put = (rel: string, text: string) => {
    const path = join(home, rel);
    if (existsSync(path)) return;
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
    written.push(rel);
  };
  mkdirSync(join(home, 'workspaces'), { recursive: true });
  put('config.json', '{\n  "port": 4321\n}\n');
  for (const [name, files] of Object.entries(EXAMPLES)) for (const [file, text] of Object.entries(files)) put(join('examples', name, file), text);
  return written;
}
