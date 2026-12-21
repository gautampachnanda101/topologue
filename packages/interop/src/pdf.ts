/** Vector PDF with one page per view, using the Helvetica fonts every reader has. */
import { glyphLines, outlineOf, tileColour } from '@topologue/core';
import { accent, BOX, COLOURS, fit, nameLines, nameRows, type Scene } from './scene.js';

/** Helvetica advance widths for U+0020–U+007E, in thousandths of the font size. */
const WIDTHS = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];

/** WinAnsi bytes; characters outside it become `?`. */
const ansi = (s: string) => [...s].map((c) => (c === '…' ? '\x85' : c.codePointAt(0)! <= 0xff ? c : '?')).join('');
const literal = (s: string) => '(' + ansi(s).replace(/[\\()]/g, '\\$&') + ')';
const widthOf = (s: string, size: number) => [...s].reduce((sum, c) => sum + (WIDTHS[c.charCodeAt(0) - 32] ?? 556), 0) * (size / 1000);
const colour = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
const n = (v: number) => String(Math.round(v * 100) / 100);

function page(s: Scene): string {
  const out: string[] = [];
  const Y = (y: number) => n(s.height - y);
  const fill = (hex: string) => out.push(`${colour(hex)} rg`);
  const stroke = (hex: string) => out.push(`${colour(hex)} RG`);
  const icon = (shape: string | undefined, x: number, y: number, size: number, named?: string) => {
    const lines = glyphLines(shape, x + size * 0.17, y + size * 0.17, size * 0.66, named);
    if (!lines) return;
    fill(tileColour(shape!));
    out.push(`${n(x)} ${Y(y + size)} ${n(size)} ${n(size)} re f`);
    stroke('#ffffff');
    out.push('[] 0 d', '1.2 w', ...lines.map((l) => l.map(([px, py], i) => `${n(px)} ${Y(py)} ${i ? 'l' : 'm'}`).join(' ') + ' S'), '1.5 w');
  };
  const centred = (t: string, x: number, y: number, size: number, hex: string, bold = false, halo = false) => {
    const w = widthOf(t, size);
    if (halo) { fill(COLOURS.paper); out.push(`${n(x - w / 2 - 2)} ${Y(y + 3)} ${n(w + 4)} ${n(size + 3)} re f`); }
    fill(hex);
    out.push(`BT /F${bold ? 2 : 1} ${size} Tf ${n(x - w / 2)} ${Y(y)} Td ${literal(t)} Tj ET`);
  };
  fill(COLOURS.paper);
  out.push(`0 0 ${n(s.width)} ${n(s.height)} re f`);
  fill(COLOURS.ink);
  out.push(`BT /F2 18 Tf 32 ${Y(40)} Td ${literal(s.title)} Tj ET`, '1.5 w');
  for (const g of s.groups) {
    stroke(COLOURS.muted);
    fill(COLOURS.muted);
    out.push('[8 5] 0 d', `${n(g.x)} ${Y(g.y + g.height)} ${n(g.width)} ${n(g.height)} re S`, `BT /F2 12 Tf ${n(g.x + 10)} ${Y(g.y + 16)} Td ${literal(g.label)} Tj ET`);
    icon(g.shape, g.x + g.width - 32, g.y + 4, 24, g.icon);
  }
  for (const { node, x, y, h, detail } of s.nodes) {
    fill(node.tint ?? (node.external ? COLOURS.external : COLOURS.box));
    stroke(COLOURS.ink);
    const o = outlineOf(node.shape, x, y, BOX.w, h);
    const path = (p: [number, number][]) => p.map(([px, py], i) => `${n(px)} ${Y(py)} ${i ? 'l' : 'm'}`).join(' ');
    out.push(node.external || o?.dashed ? '[4 3] 0 d' : '[] 0 d');
    if (o) {
      if (o.body) out.push(`${path(o.body)} b`);
      out.push('[] 0 d', ...o.lines.map((l) => `${path(l)} S`));
      fill(COLOURS.ink);
      out.push(...o.solid.map((l) => `${path(l)} f`));
    } else if (node.kind === 'person') {
      const r = 28, k = r * 0.5523, l = x, t = y, rt = x + BOX.w, b = y + h;
      const c = (...p: number[]) => `${n(p[0]!)} ${Y(p[1]!)} ${n(p[2]!)} ${Y(p[3]!)} ${n(p[4]!)} ${Y(p[5]!)} c`;
      out.push(`${n(l + r)} ${Y(t)} m ${n(rt - r)} ${Y(t)} l`, c(rt - r + k, t, rt, t + r - k, rt, t + r), `${n(rt)} ${Y(b - r)} l`,
        c(rt, b - r + k, rt - r + k, b, rt - r, b), `${n(l + r)} ${Y(b)} l`, c(l + r - k, b, l, b - r + k, l, b - r), `${n(l)} ${Y(t + r)} l`,
        c(l, t + r - k, l + r - k, t, l + r, t), 'b');
    } else out.push(`${n(x)} ${Y(y + h)} ${BOX.w} ${h} re B`);
    if (!o && node.kind !== 'person') {
      fill(accent(node.kind));
      out.push(`${n(x + 1)} ${Y(y + h - 1)} 5 ${h - 2} re f`);
    }
    const lines = nameLines(node, o?.chars), rows = nameRows(lines.length, 30);
    lines.forEach((t, i) => centred(t, x + BOX.w / 2, y + rows.names[i]! + (o?.shift ?? 0), 14, COLOURS.ink, true));
    if (o?.roomy !== false) centred(fit(detail, 28), x + BOX.w / 2, y + rows.detail + (o?.shift ?? 0), 11, COLOURS.muted);
    icon(node.shape, x + BOX.w - 38, y + 4, 32, node.icon);
    if (node.rows && o?.roomy !== false) {
      stroke(COLOURS.muted);
      out.push('[] 0 d', '0.6 w', `${n(x + 10)} ${Y(y + 62)} m ${n(x + BOX.w - 10)} ${Y(y + 62)} l S`, '1.5 w');
      node.rows.forEach((t, i) => centred(fit(t, 30), x + 14 + widthOf(fit(t, 30), 10) / 2, y + 80 + 16 * i, 10, COLOURS.ink));
    }
  }
  for (const e of s.edges) {
    const [x2, y2] = e.points.at(-1)!;
    stroke(COLOURS.muted);
    out.push(e.async ? '[6 4] 0 d' : e.style === 'dotted' ? '[2 5] 0 d' : '[] 0 d', e.style === 'heavy' ? '4 w' : '1.5 w', `${e.points.map(([px, py], i) => `${n(px)} ${Y(py)} ${i ? 'l' : 'm'}`).join(' ')} S`);
    fill(COLOURS.muted);
    out.push(`${n(x2)} ${Y(y2)} m ${n(x2 - e.direction * 9)} ${Y(y2 - 4.5)} l ${n(x2 - e.direction * 9)} ${Y(y2 + 4.5)} l f`);
  }
  for (const e of s.edges) centred(fit(e.label, 34), e.x, e.y, 11, COLOURS.ink, false, true);
  return out.join('\n');
}

export function pdf(scenes: readonly Scene[]): Buffer {
  const font = (name: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${name} /Encoding /WinAnsiEncoding >>`;
  // Objects: 1 catalog, 2 page tree, 3 and 4 fonts, then a page and its content per view.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R /Lang (en) >>',
    `<< /Type /Pages /Count ${scenes.length} /Kids [${scenes.map((_, i) => `${5 + i * 2} 0 R`).join(' ')}] >>`,
    font('Helvetica'), font('Helvetica-Bold'),
    ...scenes.flatMap((s, i) => {
      const content = page(s);
      return [
        `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${n(s.width)} ${n(s.height)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${6 + i * 2} 0 R >>`,
        `<< /Length ${content.length} >>\nstream\n${content}\nendstream`,
      ];
    }),
  ];
  // Every character is one byte in latin1, so string lengths are byte offsets.
  let body = '%PDF-1.7\n';
  const offsets = objects.map((o, i) => {
    const at = body.length;
    body += `${i + 1} 0 obj\n${o}\nendobj\n`;
    return at;
  });
  const xref = body.length;
  body += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`;
  body += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(body, 'latin1');
}
