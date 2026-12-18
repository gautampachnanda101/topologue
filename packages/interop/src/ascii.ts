/**
 * ASCII art shared by Ditaa, Svgbob and GoAT: boxes stacked in one column, with each connector
 * routed through its own vertical channel on the right.
 */
import type { Graph } from './graph.js';

export function asciiArt(g: Graph): string {
  // Characters that all three tools read as drawing marks are removed from labels.
  const safe = (s: string) => s.replace(/[^\p{L}\p{N} .,:]/gu, ' ').replace(/\s+/g, ' ').trim();
  const labels = g.nodes.map((n) => safe(n.label) || n.id);
  const width = Math.max(...labels.map((l) => l.length), 8) + 4;
  const ports = new Map(g.nodes.map((n) => [n.id, 0]));
  for (const e of g.edges) for (const id of [e.from, e.to]) ports.set(id, ports.get(id)! + 1);

  const grid: string[][] = [];
  const put = (row: number, col: number, ch: string) => {
    while (grid.length <= row) grid.push([]);
    const line = grid[row]!;
    while (line.length <= col) line.push(' ');
    line[col] = ch;
  };
  const write = (row: number, col: number, text: string) => [...text].forEach((ch, i) => put(row, col + i, ch));

  const free = new Map<string, number[]>();
  let top = 0;
  g.nodes.forEach((n, i) => {
    // Port rows are two apart so that neighbouring connectors stay distinct.
    const count = ports.get(n.id)!;
    const height = Math.max(3, count * 2 + 1);
    const border = '+' + '-'.repeat(width - 2) + '+';
    write(top, 0, border);
    for (let r = 1; r < height - 1; r++) write(top + r, 0, '|' + ' '.repeat(width - 2) + '|');
    write(top + height - 1, 0, border);
    write(top + 1, 2, labels[i]!);
    free.set(n.id, Array.from({ length: count }, (_, p) => top + p * 2 + 1));
    top += height + 1;
  });

  const numberWidth = String(g.edges.length).length;
  g.edges.forEach((e, i) => {
    const a = free.get(e.from)!.shift()!;
    const b = free.get(e.to)!.shift()!;
    const channel = width + numberWidth + 3 + i * 3;
    for (let r = Math.min(a, b) + 1; r < Math.max(a, b); r++) {
      if ((grid[r]?.[channel] ?? ' ') === ' ') put(r, channel, e.async ? ':' : '|');
    }
    for (const row of [a, b]) {
      for (let c = width; c < channel; c++) {
        const here = grid[row]?.[c] ?? ' ';
        if (here === ' ' || here === '|' || here === ':') put(row, c, '-');
      }
      put(row, channel, '+');
    }
    put(b, width, '<');
    write(a, width + 1, String(i + 1));
  });

  const legend = g.edges.map((e, i) => `${i + 1}: ${safe(g.nodes.find((n) => n.id === e.from)!.label)} to ${safe(g.nodes.find((n) => n.id === e.to)!.label)}, ${safe(e.label)}${e.async ? ', asynchronous' : ''}`);
  return [...grid.map((l) => l.join('').trimEnd()), ...(legend.length ? ['', ...legend] : [])].join('\n').trimEnd() + '\n';
}
