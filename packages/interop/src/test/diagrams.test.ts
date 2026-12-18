import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources, loadWorkspace, type Model } from '@topologue/core';
import { DIAGRAM_FORMATS, EXPORT_FORMATS, exportModel } from '../index.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const retail = (): Model => loadWorkspace(join(repo, 'examples/acme-retail'));

describe('diagram exports', () => {
  it('writes files for every format from the example workspace', () => {
    const model = retail();
    for (const format of EXPORT_FORMATS) {
      const { files, binary } = exportModel(model, format);
      assert.ok(Object.keys(files).length + Object.keys(binary ?? {}).length, `${format} wrote nothing`);
      for (const [name, data] of Object.entries(binary ?? {})) assert.ok(data.length, `${format}: ${name} is empty`);
      for (const [name, text] of Object.entries(files)) assert.ok(text.trim(), `${format}: ${name} is empty`);
    }
  });

  it('is deterministic', () => {
    for (const format of DIAGRAM_FORMATS) assert.deepEqual(exportModel(retail(), format), exportModel(retail(), format), format);
  });

  it('draws each view as SVG with a text alternative', () => {
    for (const [name, text] of Object.entries(exportModel(retail(), 'svg').files)) {
      assert.match(text, /^<svg [^>]*role="img"/, name);
      assert.match(text, /<desc id="d">[^<]+<\/desc>/, name);
    }
  });

  it('writes a self-contained interactive page', () => {
    const page = exportModel(retail(), 'html').files['architecture.html']!;
    assert.match(page, /Content-Security-Policy" content="default-src 'none'/);
    assert.doesNotMatch(page, /<(script|link|img)[^>]+(src|href)=/);
    new Function(page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>')));
    const ids = [...page.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
    assert.equal(new Set(ids).size, ids.length, 'duplicate ids');
  });

  it('keeps its keyboard shortcuts out of form fields, and can bring a box into view', () => {
    const page = exportModel(retail(), 'html').files['architecture.html']!;
    const script = page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'));
    const el = (extra: Record<string, unknown> = {}): Record<string, any> => ({
      textContent: '', value: '', hidden: false, dataset: {}, attrs: {} as Record<string, string>,
      classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
      setAttribute(k: string, v: string) { this.attrs[k] = v; }, getAttribute: () => '100', append() {}, replaceChildren() {}, querySelectorAll: () => [], addEventListener() {}, ...extra,
    });
    const svg = el({ getScreenCTM: () => ({ inverse: () => ({}) }) });
    const node = el({ dataset: { path: 'shop.web', id: 'n1' }, getBBox: () => ({ x: 100, y: 100, width: 10, height: 10 }), querySelector: () => ({ textContent: 'Web' }) });
    const view = el({ querySelector: () => svg, querySelectorAll: (sel: string) => (sel === '.node' ? [node] : []), addEventListener() {} });
    const named: Record<string, Record<string, any>> = {};
    const byId = (id: string) => (named[id] ??= el());
    const document: Record<string, any> = {
      querySelectorAll: (sel: string) => (sel === '.view' ? [view] : []), getElementById: byId, createElement: () => el(),
      documentElement: el({ dataset: {} }),
    };
    const window: Record<string, any> = {};
    new Function('document', 'window', 'localStorage', 'matchMedia', 'DOMPoint', script)(document, window, { getItem: () => null, setItem() {} }, () => ({ matches: false }), class {});
    let prevented = 0;
    const press = (key: string, target: Record<string, unknown>) => { document.onkeydown({ key, target, preventDefault: () => prevented++ }); return prevented; };
    assert.equal(press('-', { closest: () => ({}), getAttribute: () => null }), 0, 'typing in a field is left alone');
    assert.equal(press('ArrowLeft', { closest: () => ({}), getAttribute: () => null }), 0);
    assert.equal(press('-', { closest: () => null, getAttribute: () => null }), 1, 'on the diagram it still zooms');
    assert.equal(press('-', { getAttribute: () => null }), 2, 'a target with no closest also zooms');
    assert.equal(window.topologue.reveal('nowhere'), false);
    assert.equal(window.topologue.reveal('shop.web'), true);
    assert.match(svg.attrs.viewBox, /^[\d.-]+ [\d.-]+ [\d.-]+ [\d.-]+$/);
    assert.equal(window.topologue.current(), 0);
    assert.equal(window.topologue.views(), 1);
    byId('search').value = 'web';
    byId('search').onkeydown({ key: 'Enter' });
    byId('search').onkeydown({ key: 'a' });
    assert.equal(byId('theme').attrs['aria-pressed'], 'false');
    byId('theme').onclick();
    assert.equal(byId('theme').attrs['aria-pressed'], 'true');
  });

  it('labels the page search for what it does', () => {
    const page = exportModel(retail(), 'html').files['architecture.html']!;
    assert.match(page, /placeholder="Filter this view \( \/ \)"/);
    assert.match(page, /try another view/);
    assert.match(page, /prefers-reduced-motion/);
  });

  it('writes images and Word documents in their own file formats', () => {
    const starts = (format: 'png' | 'pdf' | 'docx' | 'confluence', magic: string) => {
      const binary = Object.values(exportModel(retail(), format).binary ?? {});
      assert.ok(binary.length, format);
      for (const data of binary) assert.equal(Buffer.from(data.slice(0, magic.length)).toString('latin1'), magic, format);
    };
    starts('png', '\x89PNG');
    starts('confluence', '\x89PNG');
    starts('pdf', '%PDF');
    starts('docx', 'PK\x03\x04');
  });

  it('does not let a title add lines to a diagram', () => {
    const model = retail();
    for (const e of model.elements.values()) e.title = 'x"\n!include /etc/passwd\n\\input{/etc/passwd}';
    for (const format of DIAGRAM_FORMATS) {
      for (const [name, text] of Object.entries(exportModel(model, format).files)) {
        assert.doesNotMatch(text, /^\s*(!include \/|\\input)/m, `${format}: ${name}`);
      }
    }
  });

  it('says so when there is nothing to draw', () => {
    const model = loadSources({ '/w/workspace.topo': 'workspace w "W" {}\n' }, '/w/workspace.topo');
    const result = exportModel(model, 'dbml');
    assert.deepEqual(result.files, {});
    assert.equal(result.notes[0]?.level, 'info');
  });
});

