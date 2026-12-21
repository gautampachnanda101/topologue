/** PNG of a view, rasterised here with a built-in 5×7 font so that nothing else is needed. */
import { deflateSync } from 'node:zlib';
import { glyphLines, outlineOf, tileColour } from '@topologue/core';
import { accent, BOX, COLOURS, fit, nameLines, nameRows, type Scene } from './scene.js';

/** Glyphs for U+0020–U+007E: five columns each, lowest bit at the top. */
const FONT = Buffer.from(
  '000000000000005f00000007000700147f147f14242a7f2a122313086462364955225000050300 00001c2241000041221c00082a1c2a0808083e080800503000000808080808006060000020100804023e5149453e00427f4000426151494621414 54b311814127f1027454545393c4a4949300171090503364949493606494929 1e003636000000563600000008142241141414141441221408000201510906324979413e7e1111117e7f494949363e414141227f4141221c7f494949417f090901013e414151327f0808087f00417f41002040413f017f081422417f404040407f0204027f7f0408107f3e4141413e7f090909063e4151215e7f091929464649494931 01017f01013f4040403f1f2040201f7f2018207f6314081463030478040361514945 4300007f41410204081020 41417f000004020102044040404040000102040020545454787f484444383844444420384444487f3854545418087e090102081454543c7f0804047800447d40002040443d00007f1028440041 7f40007c041804787c080404783844444438 7c14141408081414187c7c080404084854545420043f4440203c4040207c1c2040201c3c4030403c44281028440c5050503c4464544c44000836410000007f000000413608000804081008'
    .replace(/ /g, ''), 'hex');

type RGB = [number, number, number];
const rgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const SCALE = 2, MAX_PIXELS = 40_000_000;

export function png(s: Scene): { data: Buffer; width: number; height: number } {
  const width = Math.ceil(s.width * SCALE), height = Math.ceil(s.height * SCALE);
  if (width * height > MAX_PIXELS) throw new Error(`view '${s.name}' is too large for PNG (${width}×${height} pixels, the limit is ${MAX_PIXELS.toLocaleString('en-US')}). Export it as SVG or PDF instead (add --format svg), or split it into smaller views.`);
  // One filter byte (0) starts each row.
  const stride = width * 3 + 1;
  const px = Buffer.alloc(stride * height);
  const paint = (x: number, y: number, c: RGB, alpha = 1) => {
    if (x < 0 || y < 0 || x >= width || y >= height || alpha <= 0) return;
    const at = y * stride + 1 + x * 3;
    for (let i = 0; i < 3; i++) px[at + i] = Math.round(px[at + i]! * (1 - alpha) + c[i]! * alpha);
  };
  const rect = (x: number, y: number, w: number, h: number, c: RGB) => {
    for (let j = Math.round(y); j < Math.round(y + h); j++) for (let i = Math.round(x); i < Math.round(x + w); i++) paint(i, j, c);
  };
  /** Anti-aliased line: coverage falls off with distance from the segment. */
  const line = (x1: number, y1: number, x2: number, y2: number, c: RGB, weight = 3) => {
    const dx = x2 - x1, dy = y2 - y1, len = dx * dx + dy * dy || 1;
    for (let y = Math.floor(Math.min(y1, y2) - weight); y <= Math.max(y1, y2) + weight; y++) {
      for (let x = Math.floor(Math.min(x1, x2) - weight); x <= Math.max(x1, x2) + weight; x++) {
        const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / len));
        paint(x, y, c, Math.min(1, weight / 2 + 0.5 - Math.hypot(x - x1 - t * dx, y - y1 - t * dy)));
      }
    }
  };
  /** Fills a closed outline, row by row, between each pair of edge crossings. */
  const fillPoly = (points: [number, number][], c: RGB) => {
    const top = Math.floor(Math.min(...points.map((p) => p[1]))), bottom = Math.ceil(Math.max(...points.map((p) => p[1])));
    for (let y = top; y <= bottom; y++) {
      const crossings: number[] = [];
      for (let i = 1; i < points.length; i++) {
        const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!;
        if ((ay <= y + 0.5) !== (by <= y + 0.5)) crossings.push(ax + ((y + 0.5 - ay) / (by - ay)) * (bx - ax));
      }
      crossings.sort((u, v) => u - v);
      for (let k = 0; k + 1 < crossings.length; k += 2) rect(crossings[k]!, y, crossings[k + 1]! - crossings[k]!, 1, c);
    }
  };
  const poly = (points: [number, number][], c: RGB, dashed = false, weight = 3) => {
    let travelled = 0;
    for (let i = 1; i < points.length; i++) {
      const [ax, ay] = points[i - 1]!, [bx, by] = points[i]!;
      const length = Math.hypot(bx - ax, by - ay);
      // Walk in short pieces so that dashes keep their length on straight runs.
      const pieces = dashed ? Math.max(1, Math.ceil(length / 4)) : 1;
      for (let k = 0; k < pieces; k++) {
        if (!dashed || travelled % 20 < 12) line(ax + ((bx - ax) * k) / pieces, ay + ((by - ay) * k) / pieces, ax + ((bx - ax) * (k + 1)) / pieces, ay + ((by - ay) * (k + 1)) / pieces, c);
        travelled += length / pieces;
      }
    }
  };
  /** The font has no ellipsis or middle dot, so they are drawn as three dots and a dash. */
  const plain = (t: string) => t.replace(/·/g, '-').replace(/…/g, '...');
  const textWidth = (t: string, size: number) => [...plain(t)].length * 6 * size - size;
  const text = (t: string, x: number, y: number, size: number, c: RGB) => {
    [...plain(t)].forEach((ch, n) => {
      const code = ch.codePointAt(0)!;
      const glyph = (code >= 32 && code <= 126 ? code : 63) - 32;
      for (let col = 0; col < 5; col++) for (let row = 0; row < 7; row++) {
        if (FONT[glyph * 5 + col]! & (1 << row)) rect(x + (n * 6 + col) * size, y + row * size, size, size, c);
      }
    });
  };
  const centred = (t: string, cx: number, baseline: number, size: number, c: RGB, halo?: RGB) => {
    const w = textWidth(t, size), x = Math.round(cx * SCALE - w / 2), y = Math.round(baseline * SCALE - 7 * size);
    if (halo) rect(x - 4, y - 3, w + 8, 7 * size + 6, halo);
    text(t, x, y, size, c);
  };

  const ink = rgb(COLOURS.ink), muted = rgb(COLOURS.muted), paper = rgb(COLOURS.paper);
  const icon = (shape: string | undefined, x: number, y: number, size: number, named?: string) => {
    const lines = glyphLines(shape, x + size * 0.17, y + size * 0.17, size * 0.66, named);
    if (!lines) return;
    rect(x * SCALE, y * SCALE, size * SCALE, size * SCALE, rgb(tileColour(shape!)));
    for (const l of lines) poly(l.map(([px, py]): [number, number] => [px * SCALE, py * SCALE]), rgb('#ffffff'));
  };
  rect(0, 0, width, height, paper);
  text(s.title, 32 * SCALE, 24 * SCALE, 4, ink);
  for (const g of s.groups) {
    const X = g.x * SCALE, Y = g.y * SCALE, W = g.width * SCALE, H = g.height * SCALE;
    poly([[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]], muted, true);
    text(g.label, Math.round(X + 20), Math.round(Y + 14), 2, muted);
    icon(g.shape, g.x + g.width - 32, g.y + 4, 24, g.icon);
  }
  for (const { node, x, y, h, detail } of s.nodes) {
    const X = x * SCALE, Y = y * SCALE, W = BOX.w * SCALE, H = h * SCALE;
    const o = outlineOf(node.shape, x, y, BOX.w, h);
    const scaled = (p: [number, number][]) => p.map(([px, py]): [number, number] => [px * SCALE, py * SCALE]);
    if (o) {
      if (o.body) fillPoly(scaled(o.body), rgb(node.external ? COLOURS.external : COLOURS.box));
      if (o.body) poly(scaled(o.body), ink, node.external || o.dashed);
      for (const l of o.lines) poly(scaled(l), ink);
      for (const l of o.solid) fillPoly(scaled(l), ink);
    } else {
      rect(X, Y, W, H, rgb(node.tint ?? (node.external ? COLOURS.external : COLOURS.box)));
      poly([[X, Y], [X + W, Y], [X + W, Y + H], [X, Y + H], [X, Y]], ink, node.external);
      if (node.kind !== 'person') rect(X + 2, Y + 2, 10, H - 4, rgb(accent(node.kind)));
    }
    const lines = nameLines(node, o?.chars).map((t) => fit(t, 21)), rows = nameRows(lines.length, 32);
    lines.forEach((t, i) => centred(t, x + BOX.w / 2, y + rows.names[i]! + (o?.shift ?? 0), 3, ink));
    if (o?.roomy !== false) centred(fit(detail, 28), x + BOX.w / 2, y + rows.detail + (o?.shift ?? 0), 2, muted);
    icon(node.shape, x + BOX.w - 38, y + 4, 32, node.icon);
    if (node.rows && o?.roomy !== false) {
      line(X + 20, (y + 62) * SCALE, X + W - 20, (y + 62) * SCALE, muted, 1);
      node.rows.forEach((t, i) => centred(fit(t, 30), x + 14 + textWidth(fit(t, 30), 2) / SCALE / 2, y + 80 + 16 * i, 2, ink));
    }
  }
  for (const e of s.edges) {
    const points = e.points.map(([px, py]): [number, number] => [px * SCALE, py * SCALE]);
    const [x2, y2] = points.at(-1)!;
    poly(points, muted, e.async || e.style === 'dotted', e.style === 'heavy' ? 6 : 3);
    for (let i = 0; i <= 16; i++) line(x2 - e.direction * 16, y2 - 8 + i, x2, y2, muted, 1.5);
  }
  for (const e of s.edges) centred(fit(e.label, 34), e.x, e.y, 2, ink, paper);

  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const out = Buffer.alloc(body.length + 8);
    out.writeUInt32BE(data.length, 0);
    body.copy(out, 4);
    out.writeUInt32BE(crc32(body), body.length + 4);
    return out;
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  const data = Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header), chunk('IDAT', deflateSync(px)), chunk('IEND', Buffer.alloc(0))]);
  return { data, width, height };
}

const CRC = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
export function crc32(data: Buffer): number {
  let c = 0xffffffff;
  for (const byte of data) c = CRC[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
