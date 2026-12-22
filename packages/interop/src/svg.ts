/** A self-contained, accessible SVG of a view. */
import { glyphLines, outlineOf, tileColour } from '@topologue/core';
import { accent, COLOURS, fit, nameLines, nameRows, type Scene } from './scene.js';

/** Characters XML 1.0 does not allow at all, even escaped: most control characters, U+FFFE, U+FFFF and a surrogate with no partner. A page holding one is not XML, and Confluence and every XML reader refuse it. */
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g;
export const xml = (s: string) => s.replace(NOT_XML, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A small outline icon for a shape, or nothing for a shape that is not drawn. */
const icon = (shape: string | undefined, x: number, y: number, size: number, named?: string) => {
  // A coloured tile with the picture in white, so the family of a thing shows before its picture is read.
  const lines = glyphLines(shape, x + size * 0.17, y + size * 0.17, size * 0.66, named);
  return lines ? `<g class="icon" aria-hidden="true"><rect class="tile" x="${x}" y="${y}" width="${size}" height="${size}" rx="${size / 6}" style="fill:${tileColour(shape!)};stroke:none"/>${lines.map((l) => `<polyline style="stroke:#fff;stroke-width:1.6" points="${l.map((p) => p.join(',')).join(' ')}"/>`).join('')}</g>` : '';
};

const points = (p: [number, number][]) => p.map(([px, py]) => `${px},${py}`).join(' ');

/** How far a notation shape moves its text down. */
const shift = (n: { shape?: string }, x: number, y: number, w: number, h: number) => outlineOf(n.shape, x, y, w, h)?.shift ?? 0;

/** The outline of a box: a rectangle, or the UML, entity-relationship, flowchart or BPMN outline the shape asks for. */
const body = (n: { kind: string; shape?: string; tint?: string }, x: number, y: number, w: number, h: number) => {
  const o = outlineOf(n.shape, x, y, w, h);
  if (o === undefined) {
    return `<rect x="${x}" y="${y}" width="${w}" height="${h}"${n.kind === 'person' ? ' rx="28"' : ''}${n.tint ? ` style="fill:${n.tint}"` : ''}/>` +
      (n.kind === 'person' ? '' : `<rect class="accent" x="${x + 1}" y="${y + 1}" width="5" height="${h - 2}" style="fill:${accent(n.kind)}"/>`);
  }
  const dash = o.dashed ? ' stroke-dasharray="6 4"' : '';
  return `<rect class="hit" x="${x}" y="${y}" width="${w}" height="${h}"/>` +
    (o.body ? `<polygon class="outline" points="${points(o.body)}"${dash}/>` : '') +
    o.lines.map((l) => `<polyline class="outline-line" points="${points(l)}"/>`).join('') +
    o.solid.map((l) => `<polygon class="solid" points="${points(l)}"/>`).join('');
};

/** Lines listed inside a box, under a rule below its name. */
const rows = (lines: string[] | undefined, x: number, y: number, w: number) =>
  lines ? `<path class="rule" d="M ${x + 10} ${y + 62} L ${x + w - 10} ${y + 62}"/>` + lines.map((t, i) => `<text class="row" x="${x + 14}" y="${y + 80 + 16 * i}">${xml(fit(t, 30))}</text>`).join('') : '';

/** A box's name: one line, or two when it sits beside a picture and is long. */
const names = (n: Scene['nodes'][number]['node'], x: number, y: number, w: number, h: number): string => {
  const lines = nameLines(n, outlineOf(n.shape, x, y, w, h)?.chars);
  return nameRows(lines.length, 30).names.map((dy, i) => `<text class="name" x="${x + w / 2}" y="${y + dy + shift(n, x, y, w, h)}">${xml(lines[i]!)}</text>`).join('');
};

/** `themed` takes colours from the surrounding page and prefixes IDs, for use inside HTML. */
export function svg(s: Scene, themed?: string): string {
  const { ink, muted, paper, box, external } = themed
    ? { ink: 'var(--ink)', muted: 'var(--muted)', paper: 'var(--paper)', box: 'var(--box)', external: 'var(--external)' }
    : COLOURS;
  const id = themed ?? '';
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.width}" height="${s.height}" viewBox="0 0 ${s.width} ${s.height}" role="${themed ? 'group' : 'img'}"${s.lineage ? ' data-lineage="1"' : ''}${themed ? ` data-view="${xml(s.name)}" data-origin="${s.origin.x} ${s.origin.y}"` : ''} aria-labelledby="${id}t ${id}d">`,
    `  <title id="${id}t">${xml(s.title)}</title>`,
    `  <desc id="${id}d">${xml(s.description)}</desc>`,
    `  <style>text{font-family:system-ui,sans-serif;fill:${ink};text-anchor:middle}rect{fill:${box};stroke:${ink};stroke-width:1.5}.external rect{fill:${external};stroke-dasharray:4 3}polyline{fill:none;stroke:${muted};stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}path{fill:none;stroke:${muted};stroke-width:1.5}polygon.outline{fill:${box};stroke:${ink};stroke-width:1.5}.external polygon.outline{fill:${external}}polyline.outline-line{fill:none;stroke:${ink};stroke-width:1.5}polygon.solid{fill:${ink};stroke:none}.name{font-size:14px;font-weight:600}.detail{font-size:11px;fill:${muted}}.label{font-size:11px;paint-order:stroke;stroke:${paper};stroke-width:4px}.heading{font-size:18px;font-weight:600;text-anchor:start}.boundary rect{fill:none;stroke:${muted};stroke-dasharray:8 5;stroke-width:1}.boundary .hit,.node .hit{fill:transparent;stroke:none;pointer-events:all}.boundary text{font-size:12px;font-weight:600;text-anchor:start;fill:${muted}}.node .accent{stroke:none}.tinted text{fill:#101c24}.row{font-size:11px;font-family:ui-monospace,Menlo,monospace;text-anchor:start}path.rule{stroke:${muted};stroke-width:1;opacity:.5}${themed ? 'path.hit{stroke:transparent;stroke-width:14;fill:none;pointer-events:stroke}.edge{cursor:pointer}.edge .label{cursor:grab}' : ''}</style>`,
    `  <defs><marker id="${id}arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" style="fill:${muted};stroke:none"/></marker></defs>`,
    `  <rect x="0" y="0" width="${s.width}" height="${s.height}" style="fill:${paper};stroke:none"/>`,
    `  <text class="heading" x="32" y="40">${xml(s.title)}</text>`,
    ...s.groups.map((g) => `  <g class="boundary" data-path="${xml(g.path)}"${themed ? ` tabindex="0" role="button" aria-label="${xml(g.label)}"` : ''}><title>${xml(g.label)}</title><rect x="${g.x}" y="${g.y}" width="${g.width}" height="${g.height}"/><rect class="hit" x="${g.x}" y="${g.y}" width="${g.width}" height="24"/><text x="${g.x + 10}" y="${g.y + 16}">${xml(g.label)}</text>${icon(g.shape, g.x + g.width - 32, g.y + 4, 24, g.icon)}</g>`),
    ...s.nodes.map(({ node: n, x, y, w, h, detail }) =>
      `  <g class="node${n.external ? ' external' : ''}${n.tint ? ' tinted' : ''}" data-id="${n.id}" data-path="${xml(n.path)}"${themed ? ` tabindex="0" role="button" aria-label="${xml([n.label, detail].join(', '))}"${n.sections ? ` data-sections="${xml(JSON.stringify(n.sections))}"` : ''}` : ''}><title>${xml([n.label, detail, n.description].filter(Boolean).join('. '))}</title>` +
      body(n, x, y, w, h) +
      names(n, x, y, w, h) +
      (outlineOf(n.shape, x, y, w, h)?.roomy === false ? '' : `<text class="detail" x="${x + w / 2}" y="${y + nameRows(nameLines(n, outlineOf(n.shape, x, y, w, h)?.chars).length, 30).detail + shift(n, x, y, w, h)}">${xml(fit(detail, 28))}</text>`) +
      `${n.image ? `<image href="${n.image}" x="${x + w - 38}" y="${y + 4}" width="32" height="32"/>` : icon(n.shape, x + w - 38, y + 4, 32, n.icon)}${outlineOf(n.shape, x, y, w, h)?.roomy === false ? '' : rows(n.rows, x, y, w)}</g>`),
    ...s.edges.map((e) => {
      const d = e.points.map(([x, y], i) => `${i ? 'L' : 'M'} ${x} ${y}`).join(' ');
      const mine = themed ? ` data-key="${xml(e.key)}"${e.tweak?.via ? ` data-via="${xml(JSON.stringify(e.tweak.via))}"` : ''}${e.tweak?.label ? ` data-label="${xml(JSON.stringify(e.tweak.label))}"` : ''} tabindex="0" role="button" aria-label="${xml(e.description)}. Press Enter to bend it or move its text."` : '';
      return `  <g class="edge" data-from="${e.from}" data-to="${e.to}"${mine}><title>${xml(e.description)}</title>${themed ? `<path class="hit" d="${d}"/>` : ''}<path d="${d}"${e.async ? ' stroke-dasharray="6 4"' : e.style === 'dotted' ? ' stroke-dasharray="2 5"' : ''}${e.tone || e.style === 'heavy' ? ` style="${[e.style === 'heavy' && 'stroke-width:4', e.tone && `stroke:${e.tone === 'bad' ? '#a8271d' : '#b36b00'}`].filter(Boolean).join(';')}"` : ''} marker-end="url(#${id}arrow)"/>` +
        `<text class="label" x="${e.x}" y="${e.y}">${xml(fit(e.label, 34))}</text></g>`;
    }),
    '</svg>',
  ].join('\n') + '\n';
}
