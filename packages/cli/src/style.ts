/** Colour for the terminal: on only where it will show, and never when the person has said no. */

export interface Style {
  bold(text: string): string;
  dim(text: string): string;
  red(text: string): string;
  green(text: string): string;
  yellow(text: string): string;
  cyan(text: string): string;
}

/**
 * Whether to colour what goes to one stream.
 * NO_COLOR (any non-empty value) always wins, then FORCE_COLOR (0 or false turns it off), then TERM=dumb.
 * Otherwise only a terminal gets colour, so a pipe or a file stays plain text. On Windows a terminal
 * must say it understands colour (Windows Terminal, VS Code, ConEmu, ANSICON or a TERM).
 */
export function wantsColour(env: Record<string, string | undefined>, isTTY: boolean, platform: string = process.platform): boolean {
  if (env.NO_COLOR) return false;
  const force = env.FORCE_COLOR;
  if (force !== undefined && force !== '') return force !== '0' && force !== 'false';
  if (env.TERM === 'dumb') return false;
  if (!isTTY) return false;
  if (platform === 'win32') return Boolean(env.WT_SESSION || env.TERM_PROGRAM || env.ConEmuANSI === 'ON' || env.ANSICON || env.TERM);
  return true;
}

const wrap = (open: number, close: number) => (text: string) => `\u001b[${open}m${text}\u001b[${close}m`;
const same = (text: string) => text;

/** Functions that colour text, or hand it back unchanged when colour is off. */
export function styler(on: boolean): Style {
  return on
    ? { bold: wrap(1, 22), dim: wrap(2, 22), red: wrap(31, 39), green: wrap(32, 39), yellow: wrap(33, 39), cyan: wrap(36, 39) }
    : { bold: same, dim: same, red: same, green: same, yellow: same, cyan: same };
}
