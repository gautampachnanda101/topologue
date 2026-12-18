/** A self-contained, accessible SVG of a view. */
import { accent, BOX, COLOURS, fit, type Scene } from './scene.js';

export const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** `themed` takes colours from the surrounding page and prefixes IDs, for use inside HTML. */
export function svg(s: Scene, themed?: string): string {
  const { ink, muted, paper, box, external } = themed
    ? { ink: 'var(--ink)', muted: 'var(--muted)', paper: 'var(--paper)', box: 'var(--box)', external: 'var(--external)' }
    : COLOURS;
  const id = themed ?? '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.width}" height="${s.height}" viewBox="0 0 ${s.width} ${s.height}" role="${themed ? 'group' : 'img'}" aria-labelledby="${id}t ${id}d">`,
    `  <title id="${id}t">${xml(s.title)}</title>`,
    `  <desc id="${id}d">${xml(s.description)}</desc>`,
    `  <style>text{font-family:system-ui,sans-serif;fill:${ink};text-anchor:middle}rect{fill:${box};stroke:${ink};stroke-width:1.5}.external rect{fill:${external};stroke-dasharray:4 3}path{fill:none;stroke:${muted};stroke-width:1.5}.name{font-size:14px;font-weight:600}.detail{font-size:11px;fill:${muted}}.label{font-size:11px;paint-order:stroke;stroke:${paper};stroke-width:4px}.heading{font-size:18px;font-weight:600;text-anchor:start}.boundary rect{fill:none;stroke:${muted};stroke-dasharray:8 5;stroke-width:1}.boundary text{font-size:12px;font-weight:600;text-anchor:start;fill:${muted}}.node .accent{stroke:none}</style>`,
    `  <defs><marker id="${id}arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" style="fill:${muted};stroke:none"/></marker></defs>`,
    `  <rect x="0" y="0" width="${s.width}" height="${s.height}" style="fill:${paper};stroke:none"/>`,
    `  <text class="heading" x="32" y="40">${xml(s.title)}</text>`,
    ...s.groups.map((g) => `  <g class="boundary"><rect x="${g.x}" y="${g.y}" width="${g.width}" height="${g.height}"/><text x="${g.x + 10}" y="${g.y + 16}">${xml(g.label)}</text></g>`),
    ...s.nodes.map(({ node: n, x, y, detail }) =>
      `  <g class="node${n.external ? ' external' : ''}" data-id="${n.id}" data-path="${xml(n.path)}"${themed ? ` tabindex="0" role="button" aria-label="${xml([n.label, detail].join(', '))}"` : ''}><title>${xml([n.label, detail, n.description].filter(Boolean).join('. '))}</title>` +
      `<rect x="${x}" y="${y}" width="${BOX.w}" height="${BOX.h}"${n.kind === 'person' ? ' rx="28"' : ''}/>` +
      (n.kind === 'person' ? '' : `<rect class="accent" x="${x + 1}" y="${y + 1}" width="5" height="${BOX.h - 2}" style="fill:${accent(n.kind)}"/>`) +
      `<text class="name" x="${x + BOX.w / 2}" y="${y + 30}">${xml(fit(n.label, 24))}</text>` +
      `<text class="detail" x="${x + BOX.w / 2}" y="${y + 52}">${xml(fit(detail, 32))}</text></g>`),
    ...s.edges.map((e) => {
      const [x1, y1, ax, ay, bx, by, x2, y2] = e.curve;
      return `  <g class="edge" data-from="${e.from}" data-to="${e.to}"><title>${xml(e.description)}</title><path d="M ${x1} ${y1} C ${ax} ${ay}, ${bx} ${by}, ${x2} ${y2}"${e.async ? ' stroke-dasharray="6 4"' : ''} marker-end="url(#${id}arrow)"/>` +
        `<text class="label" x="${e.x}" y="${e.y}">${xml(fit(e.label, 34))}</text></g>`;
    }),
    '</svg>',
  ].join('\n') + '\n';
}
