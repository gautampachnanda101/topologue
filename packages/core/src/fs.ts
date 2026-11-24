import * as nodeFs from 'node:fs';
import * as nodePath from 'node:path';

/** Minimal file-system abstraction so the loader works on disk, in memory (tests) or in a browser. */
export interface FileSystem {
  readFile(path: string): string;
  exists(path: string): boolean;
  isDirectory(path: string): boolean;
  readdir(path: string): string[];
  resolve(...parts: string[]): string;
  dirname(path: string): string;
  relative(from: string, to: string): string;
}

export const nodeFileSystem: FileSystem = {
  readFile: (p) => nodeFs.readFileSync(p, 'utf8'),
  exists: (p) => nodeFs.existsSync(p),
  isDirectory: (p) => nodeFs.existsSync(p) && nodeFs.statSync(p).isDirectory(),
  readdir: (p) => nodeFs.readdirSync(p),
  resolve: (...parts) => nodePath.resolve(...parts),
  dirname: (p) => nodePath.dirname(p),
  relative: (a, b) => nodePath.relative(a, b),
};

/** In-memory FS keyed by POSIX paths (absolute, starting with '/'). */
export function memoryFileSystem(files: Record<string, string>): FileSystem {
  const norm = (p: string) => nodePath.posix.normalize(p);
  const map = new Map(Object.entries(files).map(([k, v]) => [norm(k), v]));
  const isDir = (p: string) => {
    const d = norm(p).replace(/\/$/, '') + '/';
    return [...map.keys()].some((k) => k.startsWith(d));
  };
  return {
    readFile: (p) => {
      const v = map.get(norm(p));
      if (v === undefined) throw new Error(`ENOENT: ${p}`);
      return v;
    },
    exists: (p) => map.has(norm(p)) || isDir(p),
    isDirectory: isDir,
    readdir: (p) => {
      const d = norm(p).replace(/\/$/, '') + '/';
      return [...new Set([...map.keys()].filter((k) => k.startsWith(d)).map((k) => k.slice(d.length).split('/')[0]!))];
    },
    resolve: (...parts) => nodePath.posix.resolve('/', ...parts),
    dirname: (p) => nodePath.posix.dirname(p),
    relative: (a, b) => nodePath.posix.relative(a, b),
  };
}

/** Expands a simple glob (`*`, `**`) relative to `base`. Returns sorted absolute paths. */
export function expandGlob(fs: FileSystem, base: string, pattern: string): string[] {
  if (!/[*?]/.test(pattern)) {
    const p = fs.resolve(base, pattern);
    return fs.exists(p) && !fs.isDirectory(p) ? [p] : [];
  }
  const parts = pattern.split('/').filter((s) => s !== '' && s !== '.');
  const results: string[] = [];
  const toRe = (seg: string) => new RegExp('^' + seg.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[^/]*').replace(/\?/g, '[^/]') + '$');
  const walk = (dir: string, idx: number) => {
    if (idx === parts.length) {
      if (fs.exists(dir) && !fs.isDirectory(dir)) results.push(dir);
      return;
    }
    const seg = parts[idx]!;
    if (seg === '..') return walk(fs.resolve(dir, '..'), idx + 1);
    if (seg === '**') {
      walk(dir, idx + 1);
      if (!fs.isDirectory(dir)) return;
      for (const name of fs.readdir(dir)) {
        const child = fs.resolve(dir, name);
        if (fs.isDirectory(child) && !name.startsWith('.') && name !== 'node_modules') walk(child, idx);
      }
      return;
    }
    if (!/[*?]/.test(seg)) return walk(fs.resolve(dir, seg), idx + 1);
    if (!fs.isDirectory(dir)) return;
    const re = toRe(seg);
    for (const name of fs.readdir(dir)) if (re.test(name)) walk(fs.resolve(dir, name), idx + 1);
  };
  walk(base, 0);
  return [...new Set(results)].sort();
}
