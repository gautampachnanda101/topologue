// Visual + accessibility QA for the Topologue mockups.
//
// For every built page (mockups/*.html), in light and dark theme, at three viewports:
//   - screenshot  -> qa/out/<page>.<theme>.<viewport>.png
//   - console errors and uncaught exceptions
//   - axe-core (WCAG 2.0/2.1/2.2 A + AA, plus best practices)
//   - layout checks: horizontal page overflow, text overlapping other text,
//     clipped text (overflow hidden without ellipsis), off-screen controls,
//     interactive targets smaller than 24x24 (WCAG 2.5.8), missing focus outline
//
// Usage: node qa.mjs [page.html ...] [--only-light] [--vp=desktop]
// Report: qa/out/report.<pages>.md and .json (one per run, so parallel runs don't clash). Exit code 1 if any page has errors.

import { readdirSync, mkdirSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const out = join(here, 'out');
mkdirSync(out, { recursive: true });

const CHROME = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const args = process.argv.slice(2);
const pagesArg = args.filter((a) => a.endsWith('.html'));
const onlyLight = args.includes('--only-light');
const vpArg = (args.find((a) => a.startsWith('--vp=')) || '').slice(5);

const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900 },
  { name: 'laptop', width: 1180, height: 760 },
  { name: 'mobile', width: 390, height: 844, isMobile: true, hasTouch: true },
].filter((v) => !vpArg || v.name === vpArg);
const THEMES = onlyLight ? ['light'] : ['light', 'dark'];

const pages = (pagesArg.length ? pagesArg : readdirSync(root).filter((f) => f.endsWith('.html'))).map((f) => basename(f));
const axeSource = readFileSync(join(here, 'node_modules/axe-core/axe.min.js'), 'utf8');

const layoutChecks = (theme) => {
  const issues = [];
  const vw = document.documentElement.clientWidth;
  const label = (el) => {
    const id = el.id ? '#' + el.id : '';
    const cls = el.classList && el.classList.length ? '.' + [...el.classList].slice(0, 2).join('.') : '';
    const txt = (el.getAttribute && (el.getAttribute('aria-label') || '')) || (el.textContent || '').trim().slice(0, 40);
    return `${el.tagName.toLowerCase()}${id}${cls}${txt ? ` "${txt.replace(/\s+/g, ' ')}"` : ''}`;
  };
  const visible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  // visually-hidden (screen-reader only) content is intentionally clipped
  const srOnly = (el) => {
    for (let e = el; e && e !== document.body; e = e.parentElement) {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      if ((r.width <= 1 && r.height <= 1) || (cs.clip && cs.clip !== 'auto') || (cs.clipPath && cs.clipPath.includes('inset(50%'))) return true;
      if (e.classList && (e.classList.contains('sr-only') || e.classList.contains('visually-hidden'))) return true;
    }
    return false;
  };
  // is `el` actually painted at (x, y)? False if an opaque element sits above it there.
  const paintedAt = (el, x, y) => {
    const stack = document.elementsFromPoint(x, y);
    for (const s of stack) {
      if (s === el || el.contains(s) || s.contains(el)) return true;
      const cs = getComputedStyle(s);
      const bg = cs.backgroundColor.match(/[\d.]+/g);
      const opaque = bg && (bg.length < 4 || Number(bg[3]) > 0.85);
      if (opaque || ['IMG', 'CANVAS', 'VIDEO'].includes(s.tagName)) return false;
      if (s.tagName.toLowerCase() === 'rect' || s.tagName.toLowerCase() === 'path') {
        const fill = cs.fill; if (fill && fill !== 'none' && Number(cs.fillOpacity || 1) > 0.85) return false;
      }
    }
    return false;
  };
  // 1. Page-level horizontal overflow
  if (document.documentElement.scrollWidth > vw + 1) {
    issues.push({ type: 'page-overflow-x', detail: `document is ${document.documentElement.scrollWidth}px wide in a ${vw}px viewport` });
  }
  // 2. Clipped text: overflow hidden, content wider/taller than the box, no ellipsis
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || el.closest('svg') || srOnly(el)) continue;
    const cs = getComputedStyle(el);
    const hidesX = ['hidden', 'clip'].includes(cs.overflowX);
    if (hidesX && el.scrollWidth > el.clientWidth + 2 && cs.textOverflow !== 'ellipsis' && el.children.length === 0 && (el.textContent || '').trim()) {
      issues.push({ type: 'text-clipped', detail: label(el) });
    }
  }
  // 3. Interactive elements: off-screen, too small, overlapping each other
  const interactive = [...document.querySelectorAll('a[href], button, input, select, textarea, [role="button"], [tabindex]:not([tabindex="-1"])')].filter((el) => visible(el) && !srOnly(el) && !el.closest('svg'));
  for (const el of interactive) {
    const r = el.getBoundingClientRect();
    if (r.right > vw + 1 || r.left < -1) issues.push({ type: 'control-offscreen-x', detail: label(el) });
    const inText = el.tagName === 'A' && getComputedStyle(el).display === 'inline';
    if (!inText && !el.closest('svg') && (r.width < 24 || r.height < 24)) issues.push({ type: 'target-size<24', detail: `${label(el)} ${Math.round(r.width)}x${Math.round(r.height)}` });
  }
  // 4. Text overlapping text (leaf text elements, HTML and SVG <text>)
  const texts = [...document.querySelectorAll('body *')].filter((el) => {
    if (!visible(el) || srOnly(el)) return false;
    if (el.tagName.toLowerCase() === 'text') return true;
    if (el.closest('svg')) return false;
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    return own;
  }).slice(0, 1500);
  const rects = texts.map((el) => {
    if (el.tagName.toLowerCase() === 'text') return { el, r: el.getBoundingClientRect() };
    const range = document.createRange();
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    range.selectNodeContents(node);
    return { el, r: range.getBoundingClientRect() };
  }).filter((x) => x.r.width > 2 && x.r.height > 2);
  let overlaps = 0;
  for (let i = 0; i < rects.length && overlaps < 40; i++) {
    for (let j = i + 1; j < rects.length && overlaps < 40; j++) {
      const a = rects[i], b = rects[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ix > 4 && iy > 4) {
        const area = Math.min(a.r.width * a.r.height, b.r.width * b.r.height);
        if ((ix * iy) / area > 0.25) {
          const cx = Math.max(a.r.left, b.r.left) + ix / 2, cy = Math.max(a.r.top, b.r.top) + iy / 2;
          if (cx >= 0 && cy >= 0 && cx <= vw && cy <= window.innerHeight && paintedAt(a.el, cx, cy) && paintedAt(b.el, cx, cy)) {
            overlaps++;
            issues.push({ type: 'text-overlap', detail: `${label(a.el)} ⟷ ${label(b.el)}` });
          }
        }
      }
    }
  }
  // 5. SVG labels colliding with each other (painted or not, a collision is a layout bug)
  const svgTexts = [...document.querySelectorAll('svg text')].filter((t) => visible(t) && (t.textContent || '').trim()).slice(0, 800)
    .map((el) => ({ el, r: el.getBoundingClientRect() }))
    .filter((x) => x.r.right > 0 && x.r.left < vw && x.r.bottom > 0 && x.r.top < window.innerHeight);
  let collisions = 0;
  for (let i = 0; i < svgTexts.length && collisions < 25; i++) {
    for (let j = i + 1; j < svgTexts.length && collisions < 25; j++) {
      const a = svgTexts[i].r, b = svgTexts[j].r;
      const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (ix > 3 && iy > 3 && (ix * iy) / Math.min(a.width * a.height, b.width * b.height) > 0.2) {
        collisions++;
        issues.push({ type: 'svg-label-collision', detail: `${label(svgTexts[i].el)} ⟷ ${label(svgTexts[j].el)}` });
      }
    }
  }
  // 6. Dark theme: large light-filled shapes (usually a missing dark token)
  if (theme === 'dark') {
    const lum = (c) => { const m = (c || '').match(/[\d.]+/g); if (!m) return 0; const [r, g, b] = m.map(Number); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };
    let n = 0;
    for (const el of document.querySelectorAll('svg rect, svg path, svg polygon, body *:not(svg *)')) {
      if (n > 15 || !visible(el) || srOnly(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.width * r.height < 1500 || r.right < 0 || r.left > vw || r.bottom < 0 || r.top > window.innerHeight) continue;
      const cs = getComputedStyle(el);
      const fill = el.closest('svg') ? cs.fill : cs.backgroundColor;
      const m = (fill || '').match(/[\d.]+/g);
      if (!m || (m.length === 4 && Number(m[3]) < 0.6)) continue;
      if (lum(fill) > 0.82) { n++; issues.push({ type: 'light-fill-in-dark', detail: `${label(el)} fill ${fill} ${Math.round(r.width)}x${Math.round(r.height)}` }); }
    }
  }
  // 7. Single-line controls whose label wraps, and single words split across lines
  for (const el of document.querySelectorAll('body *')) {
    if (!visible(el) || srOnly(el) || el.closest('svg')) continue;
    const node = [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
    if (!node) continue;
    const range = document.createRange(); range.selectNodeContents(node);
    const tops = new Set([...range.getClientRects()].filter((q) => q.width > 1).map((q) => Math.round(q.top)));
    if (tops.size < 2) continue;
    const text = node.textContent.trim();
    if (!/\s/.test(text)) issues.push({ type: 'word-split', detail: label(el) });
    else if (el.matches('button, [role="button"], [role="tab"], a.btn, .btn, label, th')) issues.push({ type: 'label-wraps', detail: label(el) });
  }
  return issues;
};

const focusCheck = async (page) => {
  // Tab through up to 40 stops; flag focused elements with no visible focus indicator.
  const missing = [];
  for (let i = 0; i < 40; i++) {
    await page.keyboard.press('Tab');
    const r = await page.evaluate(() => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      const cs = getComputedStyle(el);
      const outline = cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0;
      const ring = cs.boxShadow && cs.boxShadow !== 'none';
      const name = el.getAttribute('aria-label') || (el.textContent || '').trim().slice(0, 40) || el.tagName;
      return { ok: outline || ring, name: `${el.tagName.toLowerCase()} "${name.replace(/\s+/g, ' ')}"` };
    });
    if (!r) continue;
    if (!r.ok) missing.push(r.name);
  }
  return [...new Set(missing)].map((d) => ({ type: 'focus-not-visible', detail: d }));
};

const browser = await puppeteer.launch({ executablePath: CHROME, headless: true, args: ['--allow-file-access-from-files', '--no-first-run'] });
const report = [];
let failed = false;

for (const file of pages) {
  const url = pathToFileURL(join(root, file)).href;
  if (!existsSync(join(root, file))) { console.error('missing', file); continue; }
  for (const theme of THEMES) {
    for (const vp of VIEWPORTS) {
      const page = await browser.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push('pageerror: ' + e.message + ' | ' + String(e.stack || '').split('\n').slice(1, 3).join(' ').trim()));
      page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
      await page.setViewport({ width: vp.width, height: vp.height, deviceScaleFactor: 1, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
      await page.evaluateOnNewDocument((t) => {
        try { localStorage.setItem('vd-theme', t); } catch {}
        const apply = () => document.documentElement && document.documentElement.setAttribute('data-theme', t);
        if (document.documentElement) apply(); else document.addEventListener('readystatechange', apply, { once: true });
      }, theme);
      await page.emulateMediaFeatures([{ name: 'prefers-color-scheme', value: theme }]);
      try {
        await page.goto(url, { waitUntil: 'load', timeout: 30000 });
      } catch (e) { errors.push('load: ' + e.message); }
      await new Promise((r) => setTimeout(r, 900));
      const shot = `${file.replace('.html', '')}.${theme}.${vp.name}.png`;
      await page.screenshot({ path: join(out, shot) });
      const layout = await page.evaluate(layoutChecks, theme).catch((e) => [{ type: 'check-failed', detail: e.message }]);
      let axe = { violations: [] };
      if (vp.name === 'desktop') {
        await page.evaluate(axeSource);
        axe = await page.evaluate(async () => window.axe.run(document, {
          runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
          resultTypes: ['violations'],
        }));
      }
      const focus = vp.name === 'desktop' && theme === 'light' ? await focusCheck(page) : [];
      const violations = axe.violations.map((v) => ({
        id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.length,
        targets: v.nodes.slice(0, 4).map((n) => n.target.join(' ')),
        summary: (v.nodes[0] && v.nodes[0].failureSummary || '').split('\n').slice(0, 3).join(' '),
      }));
      const entry = { page: file, theme, viewport: vp.name, screenshot: shot, errors, axe: violations, layout: [...layout, ...focus] };
      const serious = violations.filter((v) => v.impact === 'critical' || v.impact === 'serious').length;
      if (errors.length || serious) failed = true;
      report.push(entry);
      console.log(`${file} ${theme} ${vp.name}: ${errors.length} errors, ${violations.length} axe (${serious} serious+), ${entry.layout.length} layout`);
      await page.close();
    }
  }
}
await browser.close();

const tag = pagesArg.length ? pagesArg.map((f) => basename(f, '.html')).join('+').slice(0, 80) : 'all';
writeFileSync(join(out, `report.${tag}.json`), JSON.stringify(report, null, 2));
const md = ['# Mockup QA report', '', `Generated ${new Date().toISOString()}`, ''];
for (const file of [...new Set(report.map((r) => r.page))]) {
  md.push(`## ${file}`, '');
  for (const r of report.filter((x) => x.page === file)) {
    md.push(`### ${r.theme} · ${r.viewport}  ([screenshot](${r.screenshot}))`);
    if (r.errors.length) md.push('**JS errors:**', ...r.errors.map((e) => `- ${e}`));
    if (r.axe.length) md.push('**axe:**', ...r.axe.map((v) => `- [${v.impact}] ${v.id} (${v.nodes}): ${v.help} — ${v.targets.join(' | ')}`));
    const byType = {};
    for (const l of r.layout) (byType[l.type] ||= []).push(l.detail);
    for (const [t, ds] of Object.entries(byType)) md.push(`**${t}** (${ds.length}): ${ds.slice(0, 6).join('; ')}${ds.length > 6 ? ' …' : ''}`);
    if (!r.errors.length && !r.axe.length && !r.layout.length) md.push('No issues.');
    md.push('');
  }
}
writeFileSync(join(out, `report.${tag}.md`), md.join('\n'));
console.log(`\nReport: qa/out/report.${tag}.md (screenshots in qa/out/)`);
process.exit(failed ? 1 : 0);
