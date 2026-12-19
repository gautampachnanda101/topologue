import type { Diagnostic } from './diagnostics.js';
import type { FileSystem } from './fs.js';

/** The largest icon file read. A bigger one is skipped, so a page stays small. */
export const MAX_ICON_BYTES = 65536;

/** How an `icon pack:name` is looked up: lower case, letters and digits only, with the colon kept. */
export const iconKey = (icon: string): string => icon.toLowerCase().replace(/[^a-z0-9:]/g, '');

/** What makes an SVG unsafe to put in a page. The files are drawn as pictures, which cannot run scripts, but they are still refused. */
const UNSAFE = /<script|<foreignObject|\son\w+\s*=|javascript:|<!ENTITY/i;

/** Sorts names by code unit, the same on every machine (names are unique, so there are no ties). */
export const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : 1);

/**
 * Reads the author's own icons from `dir/<pack>/<name>.svg` (for example `icons/aws/lambda.svg`, downloaded from
 * the vendor under its own terms). Each good file becomes an image that `icon aws:lambda` draws. A file that is
 * too big, not an SVG or unsafe is skipped with a warning, and the box gets Topologue's own shape instead.
 */
export function loadIconPack(fs: FileSystem, dir: string, file: string, diagnostics: Diagnostic[]): Record<string, string> {
  const pack: Record<string, string> = {};
  const warn = (message: string) => diagnostics.push({ severity: 'warning', code: 'icon-pack', message, file, span: { start: 0, end: 0 } });
  if (!fs.isDirectory(dir)) {
    warn(`The icon folder ${dir} does not exist`);
    return pack;
  }
  for (const provider of fs.readdir(dir).sort(byCodeUnit)) {
    const folder = fs.resolve(dir, provider);
    if (!fs.isDirectory(folder)) continue;
    for (const name of fs.readdir(folder).sort(byCodeUnit)) {
      if (!name.toLowerCase().endsWith('.svg')) continue;
      const text = fs.readFile(fs.resolve(folder, name));
      const where = `${provider}/${name}`;
      if (text.length > MAX_ICON_BYTES) warn(`Icon ${where} is larger than ${MAX_ICON_BYTES / 1024} KB, so it was skipped`);
      else if (!/<svg[\s>]/i.test(text)) warn(`Icon ${where} is not an SVG, so it was skipped`);
      else if (UNSAFE.test(text)) warn(`Icon ${where} has a script, an event handler or an external reference, so it was skipped`);
      else pack[iconKey(`${provider}:${name.slice(0, -4)}`)] = `data:image/svg+xml;base64,${Buffer.from(text).toString('base64')}`;
    }
  }
  return pack;
}
