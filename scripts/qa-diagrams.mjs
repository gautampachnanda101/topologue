#!/usr/bin/env node
// Draws every example and checks the geometry of every connector.
//   node scripts/qa-diagrams.mjs            (after `npm run build`)
// Fails if a connector runs through a box or along another connector, and reports crossings.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const root = resolve(new URL('..', import.meta.url).pathname);
const out = mkdtempSync(join(tmpdir(), 'topo-qa-'));
const total = { views: 0, connectors: 0, throughBoxes: 0, alongOthers: 0, crossings: 0 };
let failed = false;
try {
  for (const example of readdirSync(join(root, 'examples'))) {
    execFileSync(process.execPath, [join(root, 'packages/cli/dist/bin.js'), 'export', join(root, 'examples', example), '--format', 'svg', '--out', join(out, example)], { stdio: 'pipe' });
    for (const file of readdirSync(join(out, example)).filter((f) => f.endsWith('.svg'))) {
      const svg = readFileSync(join(out, example, file), 'utf8');
      const boxes = [...svg.matchAll(/<g class="node[^>]*>.*?<rect x="([\d.]+)" y="([\d.]+)" width="200" height="([\d.]+)"/g)].map((m) => ({ x: +m[1], y: +m[2], h: +m[3] }));
      const paths = [...svg.matchAll(/<path d="(M [^"]+)"/g)].map((m) => [...m[1].matchAll(/[ML] ([\d.-]+) ([\d.-]+)/g)].map((p) => [+p[1], +p[2]]));
      const segs = paths.flatMap((pts, i) => pts.slice(1).map((b, k) => ({ i, a: pts[k], b })));
      total.views++; total.connectors += paths.length;
      const here = { through: 0, along: 0, cross: 0 };
      for (const s of segs) for (const b of boxes) {
        if (Math.max(s.a[0], s.b[0]) > b.x + 0.5 && Math.min(s.a[0], s.b[0]) < b.x + 199.5 && Math.max(s.a[1], s.b[1]) > b.y + 0.5 && Math.min(s.a[1], s.b[1]) < b.y + b.h - 0.5) here.through++;
      }
      for (let u = 0; u < segs.length; u++) for (let v = u + 1; v < segs.length; v++) {
        const p = segs[u], q = segs[v];
        if (p.i === q.i) continue;
        const ph = p.a[1] === p.b[1], qh = q.a[1] === q.b[1];
        if (ph === qh) {
          const k = ph ? 1 : 0, l = ph ? 0 : 1;
          const shared = Math.min(Math.max(p.a[l], p.b[l]), Math.max(q.a[l], q.b[l])) - Math.max(Math.min(p.a[l], p.b[l]), Math.min(q.a[l], q.b[l]));
          if (Math.abs(p.a[k] - q.a[k]) < 0.5 && shared > 0) here.along++;
        } else {
          const h = ph ? p : q, w = ph ? q : p;
          if (w.a[0] > Math.min(h.a[0], h.b[0]) && w.a[0] < Math.max(h.a[0], h.b[0]) && h.a[1] > Math.min(w.a[1], w.b[1]) && h.a[1] < Math.max(w.a[1], w.b[1])) here.cross++;
        }
      }
      total.throughBoxes += here.through; total.alongOthers += here.along; total.crossings += here.cross;
      if (here.through || here.along) { failed = true; console.error(`FAIL ${example}/${file}: ${here.through} through boxes, ${here.along} along another connector`); }
    }
  }
} finally {
  rmSync(out, { recursive: true, force: true });
}
console.log(JSON.stringify(total));
console.log(failed ? 'FAILED: connectors must not run through boxes or along each other' : 'OK: no connector runs through a box or along another (crossings are reported, not failed)');
process.exit(failed ? 1 : 0);
