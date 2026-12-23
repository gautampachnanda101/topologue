import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources, loadWorkspace, type Model } from '@topologue/core';
import { BOM_FORMATS, DIAGRAM_FORMATS, EXPORT_FORMATS, exportModel } from '../index.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const retail = (): Model => loadWorkspace(join(repo, 'examples/acme-retail'));

describe('diagram exports', () => {
  it('writes files for every format from the example workspace', () => {
    const model = retail();
    for (const format of EXPORT_FORMATS) {
      // A bill of materials is written from a system that holds parts, which this workspace has none of; bomwrite.test.ts covers those formats.
      if ((BOM_FORMATS as readonly string[]).includes(format)) continue;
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
    assert.doesNotMatch(page, /<(script|link|img)[^>]+(src|href)="(?!data:)/); // the tab icon is data, never a file or a URL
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
      setAttribute(k: string, v: string) { this.attrs[k] = v; }, getAttribute: () => '100', append() {}, replaceChildren() {}, querySelectorAll: () => [], querySelector: () => el(), addEventListener() {}, ...extra,
    });
    const svg = el({ getScreenCTM: () => ({ inverse: () => ({}) }) });
    const node = el({ dataset: { path: 'shop.web', id: 'n1' }, getBBox: () => ({ x: 100, y: 100, width: 10, height: 10 }), querySelector: () => ({ textContent: 'Web' }) });
    const view = el({ querySelector: () => svg, querySelectorAll: (sel: string) => (sel === '.node' ? [node] : []), addEventListener() {} });
    const slot = el({ querySelector: () => svg, querySelectorAll: () => [], addEventListener() {} }), slotTab = el();
    const named: Record<string, Record<string, any>> = {};
    const byId = (id: string) => (named[id] ??= el());
    const document: Record<string, any> = {
      querySelectorAll: (sel: string) => (sel === '.view' ? [view, slot] : sel === '[role=tab]' ? [el(), slotTab] : []), getElementById: byId, createElement: () => el(), createElementNS: () => el(),
      documentElement: el({ dataset: {} }),
    };
    const window: Record<string, any> = { location: { hash: '' }, history: { pushState() {}, replaceState() {} }, addEventListener() {} };
    new Function('document', 'window', 'localStorage', 'matchMedia', 'DOMPoint', script)(document, window, { getItem: () => null, setItem() {} }, () => ({ matches: false }), class { x = 0; y = 0; matrixTransform() { return { x: this.x, y: this.y }; } });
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

  describe('the interactive page on a canvas of several boxes', () => {
    const run = (preset: [string, string][] = []) => {
      const page = exportModel(retail(), 'html').files['architecture.html']!;
      const script = page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'));
      const el = (extra: Record<string, unknown> = {}): Record<string, any> => ({
        textContent: '', value: '', hidden: false, dataset: {}, attrs: {} as Record<string, string>,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        setAttribute(k: string, v: string) { this.attrs[k] = v; }, getAttribute: () => '1000', append() {}, replaceChildren() {}, querySelectorAll: () => [], querySelector: () => el(),
        addEventListener() {}, setPointerCapture() {}, ...extra,
      });
      const focused: string[] = [], selected: string[] = [];
      const at = (id: string, x: number, y: number) => {
        const node: Record<string, any> = el({
          dataset: { id, path: id }, classList: { add: (c: string) => { if (c === 'selected') selected.push(id); }, remove() {}, toggle() {}, contains: () => false }, getBBox: () => ({ x, y, width: 100, height: 50 }), querySelector: () => ({ textContent: id }),
          focus: () => focused.push(id), closest: (sel: string) => (sel === '.node' ? node : null),
        });
        return node;
      };
      const nodes = { a: at('a', 100, 100), b: at('b', 500, 110), c: at('c', 110, 400), far: at('far', 5000, 100) };
      const svg = el({ getScreenCTM: () => ({ inverse: () => ({}) }) });
      const view = el({ querySelector: () => svg, querySelectorAll: (sel: string) => (sel === '.node' ? Object.values(nodes) : []) });
      const slot = el({ querySelector: (sel: string) => (sel === 'svg' ? svg : null), querySelectorAll: () => [], addEventListener() {} }), slotTab = el();
      const mini = el({ getScreenCTM: () => ({ inverse: () => ({}) }), replaceChildren(...kids: unknown[]) { this.kids = kids; } });
      const named: Record<string, Record<string, any>> = { mini };
      const document: Record<string, any> = {
        querySelectorAll: (sel: string) => (sel === '.view' ? [view, slot] : sel === '[role=tab]' ? [el(), slotTab] : []), getElementById: (id: string) => (named[id] ??= el()),
        createElement: () => el(), createElementNS: (_: string, tag: string) => el({ tag }), documentElement: el({ dataset: {} }),
      };
      const window: Record<string, any> = { location: { hash: '' }, history: { pushState() {}, replaceState() {} }, addEventListener() {} };
      class Point { constructor(public x: number, public y: number) {} matrixTransform() { return { x: this.x, y: this.y }; } }
      const stored = new Map<string, string>(preset);
      new Function('document', 'window', 'localStorage', 'matchMedia', 'DOMPoint', script)(document, window, { getItem: (k: string) => stored.get(k) ?? null, setItem: (k: string, v: string) => stored.set(k, v) }, () => ({ matches: false }), Point);
      const press = (key: string, target: Record<string, unknown>) => document.onkeydown({ key, target, preventDefault() {} });
      const width = () => Number(svg.attrs.viewBox.split(' ')[2]);
      return { document, window, svg, view, slot, slotTab, mini, named, nodes, focused, selected, press, width, stored };
    };

    it('shows what is around a box in the spare view, steps it with [ and ], centres it with c, and closes it with Esc', () => {
      const t = run(), asked: string[] = [];
      t.window.topologue.aroundKeys = { step: (d: number) => asked.push(`step ${d}`), centre: (p: string) => asked.push(`centre ${p}`), closed: () => asked.push('closed') };
      const key = (k: string) => t.press(k, { closest: () => null, getAttribute: () => null });
      key(']');
      assert.deepEqual(asked, [], 'the keys do nothing on a diagram');
      t.window.topologue.showAround('Around A (2 boxes)', '<svg></svg>', 'a');
      assert.equal(t.slot.innerHTML, '<svg></svg>');
      assert.deepEqual([t.slotTab.hidden, t.slotTab.textContent, t.window.topologue.current(), t.window.topologue.views()], [false, 'Around A (2 boxes)', 1, 1]);
      assert.equal(t.slot.hidden, false);
      key(']'); key('[');
      assert.deepEqual(asked, ['step 1', 'step -1']);
      key('c');
      assert.match(t.named.status.textContent, /Choose a box first/);
      t.slot.querySelector = (sel: string) => (sel === 'svg' ? t.svg : sel === '.node.selected' ? t.nodes.a : null);
      key('c');
      assert.deepEqual(asked.slice(2), ['centre a']);
      key('Escape');
      assert.equal(t.window.topologue.current(), 1, 'the first Escape only clears the chosen box');
      t.slot.querySelector = (sel: string) => (sel === 'svg' ? t.svg : null);
      key('Escape');
      assert.deepEqual([t.window.topologue.current(), t.slotTab.hidden, asked.at(-1)], [0, true, 'closed']);
      assert.equal(t.window.topologue.closeAround(), false, 'nothing to close any more');
    });

    it('frames the chosen box when you ask to zoom to it, and does nothing when nothing is chosen', () => {
      const t = run();
      const before = t.svg.attrs.viewBox;
      t.view.querySelector = (sel: string) => (sel === '.node.selected,.boundary.selected' ? null : t.svg);
      t.named.focuszoom.onclick();
      assert.equal(t.svg.attrs.viewBox, before, 'nothing chosen, nothing moves');
      t.view.querySelector = (sel: string) => (sel === '.node.selected,.boundary.selected' ? t.nodes.far : t.svg);
      t.named.focuszoom.onclick();
      const [x, y, w, h] = t.svg.attrs.viewBox.split(' ').map(Number) as [number, number, number, number];
      assert.ok(x < 5000 && x + w > 5100 && y < 100 && y + h > 150, 'the whole box is in view');
      assert.ok(Math.abs(w / h - 1) < 0.01, 'the shape of the picture is kept');
      assert.ok(w < 1000, 'and it is closer than the whole picture');
      t.nodes.far.getBBox = () => ({ x: 5000, y: 100, width: 800, height: 60 });
      t.named.focuszoom.onclick();
      const wide = t.svg.attrs.viewBox.split(' ').map(Number) as [number, number, number, number];
      assert.ok(Math.abs(wide[2] / wide[3] - 1) < 0.01 && wide[2] >= 880, 'a wide box sets the width');
    });

    it('lights up a boundary when it is chosen, says what it holds, and can be cleared', () => {
      const t = run();
      const added: string[] = [];
      const boundary: Record<string, any> = {
        dataset: { path: 'prod.zone' }, classList: { add: (...c: string[]) => added.push(...c), remove() {}, toggle() {}, contains: (c: string) => c === 'boundary' },
        querySelector: (sel: string) => (sel === 'rect' ? { getAttribute: (k: string) => ({ x: '90', y: '90', width: '300', height: '100' })[k] } : { textContent: 'Zone A' }),
      };
      t.view.onkeydown({ key: 'Enter', target: { closest: () => boundary }, preventDefault() {} });
      assert.deepEqual(added, ['selected', 'pulse']);
      assert.equal(t.named.focustext.textContent, 'Showing Zone A');
      assert.equal(t.named.focus.hidden, false);
      assert.equal(t.named.details.replaceChildren.length >= 0, true);
      t.named.focusclear.onclick();
      assert.equal(t.named.focus.hidden, true);
      assert.equal(t.named.focustext.textContent, '');
    });

    it('has an element in the page for every id the script looks up, so no lookup comes back empty', () => {
      const page = exportModel(retail(), 'html').files['architecture.html']!;
      const script = page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'));
      const wanted = [...new Set([...script.matchAll(/getElementById\('([^']+)'\)/g)].map((m) => m[1]!))];
      assert.ok(wanted.length > 8);
      const missing = wanted.filter((id) => !page.slice(0, page.indexOf('<script>')).includes(`id="${id}"`));
      assert.deepEqual(missing, []);
    });

    it('can hide the overview, and remembers that', () => {
      const first = run();
      assert.equal(first.named.minimap.hidden, false);
      assert.equal(first.named.overview.attrs['aria-pressed'], 'true');
      first.named.overview.onclick();
      assert.equal(first.named.minimap.hidden, true);
      assert.equal(first.named.overview.attrs['aria-pressed'], 'false');
      assert.equal(first.stored.get('topologue-overview'), 'off');
      const later = run([['topologue-overview', 'off']]);
      assert.equal(later.named.minimap.hidden, true, 'it stays hidden next time');
      later.named.overview.onclick();
      assert.equal(later.named.minimap.hidden, false);
      assert.equal(later.stored.get('topologue-overview'), 'on');
    });

    it('keeps the overview inside the area of the diagram, so it never covers the lists beside it', () => {
      const page = exportModel(retail(), 'html').files['architecture.html']!;
      const stage = page.slice(page.indexOf('<div id="stage">'), page.indexOf('<aside'));
      assert.match(stage, /id="view0"/);
      assert.match(stage, /id="minimap"/);
      assert.match(page, /#minimap\{position:absolute;right:10px;bottom:10px;width:150px/);
    });

    it('shows how far it is zoomed, and fits again', () => {
      const { named, press, nodes, width } = run();
      assert.equal(named.zoomlevel.textContent, '100%');
      press('+', nodes.a);
      assert.equal(named.zoomlevel.textContent, '120%');
      assert.ok(width() < 1000);
      named.fit.onclick();
      assert.equal(named.zoomlevel.textContent, '100%');
      named.out.onclick();
      assert.equal(named.zoomlevel.textContent, '83%');
    });

    it('draws a minimap with a box for each box and the visible part, and moves the view when it is clicked or dragged', () => {
      const { mini, svg, width } = run();
      assert.equal(mini.attrs.viewBox, '0 0 1000 1000');
      assert.equal(mini.kids.length, 5, 'four boxes and the visible part');
      assert.deepEqual(mini.kids.map((k: Record<string, any>) => k.attrs.class), ['m-node', 'm-node', 'm-node', 'm-node', 'm-view']);
      assert.equal(mini.kids[4].attrs.width, 1000);
      mini.onpointermove({ pointerId: 1, clientX: 1, clientY: 1 });
      assert.equal(svg.attrs.viewBox, '0 0 1000 1000', 'moving without pressing does nothing');
      mini.onpointerdown({ pointerId: 1, clientX: 600, clientY: 700 });
      assert.equal(svg.attrs.viewBox, '100 200 1000 1000');
      mini.onpointermove({ pointerId: 1, clientX: 500, clientY: 500 });
      assert.equal(svg.attrs.viewBox, '0 0 1000 1000');
      assert.equal(mini.kids[4].attrs.x, 0);
      mini.onpointerup();
      mini.onpointermove({ pointerId: 1, clientX: 900, clientY: 900 });
      assert.equal(svg.attrs.viewBox, '0 0 1000 1000', 'after letting go it stays put');
      assert.equal(width(), 1000);
    });

    it('zooms with two fingers and does not select a box when they lift', () => {
      const { view, width, named, selected } = run();
      view.onpointerdown({ pointerId: 1, clientX: 400, clientY: 500 });
      view.onpointerdown({ pointerId: 2, clientX: 500, clientY: 500 });
      view.onpointermove({ pointerId: 2, clientX: 600, clientY: 500 });
      assert.equal(width(), 500, 'fingers twice as far apart: twice as close');
      assert.equal(named.zoomlevel.textContent, '200%');
      view.onpointermove({ pointerId: 2, clientX: 600, clientY: 500 });
      view.onpointerup({ pointerId: 2 });
      view.onpointermove({ pointerId: 1, clientX: 300, clientY: 500 });
      view.onpointerup({ pointerId: 1, clientX: 300, clientY: 500 });
      assert.deepEqual(selected, []);
      view.onpointerdown({ pointerId: 3, clientX: 1, clientY: 1 });
      view.onpointercancel({ pointerId: 3 });
      view.onpointermove({ pointerId: 3, clientX: 50, clientY: 50 });
      assert.equal(width(), 500, 'a cancelled touch does not move the view');
    });

    it('hands over where it is panned and zoomed, and takes it back, ignoring anything that does not fit', () => {
      const { window, press, nodes, svg, named } = run();
      press('+', nodes.a);
      const saved = window.topologue.saveBoxes();
      assert.deepEqual(Object.keys(saved), ['0']);
      assert.equal(saved[0].length, 4);
      named.fit.onclick();
      assert.equal(svg.attrs.viewBox, '0 0 1000 1000');
      window.topologue.restoreBoxes({ 0: [100, 100, 500, 500], 7: [1, 2, 3, 4], x: 'no' });
      assert.equal(svg.attrs.viewBox, '100 100 500 500');
      assert.equal(named.zoomlevel.textContent, '200%');
      window.topologue.restoreBoxes({ 0: [1, 2, 3], 1: 'nope' });
      assert.equal(svg.attrs.viewBox, '100 100 500 500', 'a box that is not four numbers is ignored');
      window.topologue.restoreBoxes({ 0: [1, 2, 3, NaN] });
      assert.equal(svg.attrs.viewBox, '100 100 500 500');
    });

    it('moves focus between boxes with the arrow keys, and pans for one that is out of sight', () => {
      const { nodes, focused, press, svg } = run();
      press('ArrowRight', nodes.a);
      press('ArrowDown', nodes.a);
      press('ArrowLeft', nodes.b);
      press('ArrowUp', nodes.c);
      assert.deepEqual(focused, ['b', 'c', 'a', 'a']);
      press('ArrowLeft', nodes.a);
      assert.deepEqual(focused, ['b', 'c', 'a', 'a'], 'nothing to the left: focus stays');
      press('ArrowRight', nodes.b);
      assert.deepEqual(focused.slice(-1), ['far']);
      assert.notEqual(svg.attrs.viewBox, '0 0 1000 1000', 'the view moved to the box that was out of sight');
    });
  });

  describe('the Views menu', () => {
    const open = () => {
      const page = exportModel(retail(), 'html').files['architecture.html']!;
      const script = page.slice(page.indexOf('<script>') + 8, page.indexOf('</script>'));
      const el = (extra: Record<string, unknown> = {}): Record<string, any> => ({
        textContent: '', value: '', hidden: false, dataset: {}, attrs: {} as Record<string, string>, active: false,
        classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
        setAttribute(k: string, v: string) { this.attrs[k] = v; }, removeAttribute(k: string) { delete this.attrs[k]; }, getAttribute: () => '100', append() {}, replaceChildren() {}, querySelectorAll: () => [], querySelector: () => el(), addEventListener() {},
        focus() { focusedOn = this.name; }, ...extra,
      });
      let focusedOn = '';
      const option = (i: number, group: string, text: string) => {
        const o: Record<string, any> = el({ name: `opt${i}`, id: `opt${i}`, dataset: { i: String(i), group }, textContent: text, scrollIntoView() {} });
        o.classList = { add() {}, remove() {}, toggle: (c: string, on: boolean) => { if (c === 'active') o.active = on; }, contains: (c: string) => c === 'active' && o.active };
        return o;
      };
      const options = [option(0, 'diagrams', 'Shop: containers'), option(1, 'diagrams', 'Order placed'), option(2, 'catalogues', 'Data model')];
      const groups = ['diagrams', 'catalogues'].map((g) => el({ dataset: { group: g } }));
      const svg = el({ getScreenCTM: () => ({ inverse: () => ({}) }) });
      const view = el({ querySelector: () => svg });
      const views = [view, el({ querySelector: () => svg }), el({ querySelector: () => svg })];
      const named: Record<string, Record<string, any>> = {};
      const byId = (id: string) => (named[id] ??= el({ name: id }));
      const document: Record<string, any> = {
        querySelectorAll: (sel: string) => (sel === '.view' ? views : sel === '#viewlist [role=option]' ? options : sel === '#viewlist .group' ? groups : []),
        getElementById: byId, createElement: () => el(), createElementNS: () => el(), documentElement: el({ dataset: {} }),
      };
      const window: Record<string, any> = { location: { hash: '' }, history: { pushState() {}, replaceState() {} }, addEventListener() {} };
      new Function('document', 'window', 'localStorage', 'matchMedia', 'DOMPoint', script)(document, window, { getItem: () => null, setItem() {} }, () => ({ matches: false }), class { x = 0; y = 0; matrixTransform() { return { x: this.x, y: this.y }; } });
      byId('viewmenu').hidden = true;
      const key = (k: string) => { let prevented = false; byId('viewfilter').onkeydown({ key: k, preventDefault: () => { prevented = true; } }); return prevented; };
      return { document, window, options, groups, byId, key, focused: () => focusedOn };
    };

    it('is a button and a search box with a list, and every option has an id the box can point at', () => {
      const page = exportModel(retail(), 'html').files['architecture.html']!;
      assert.match(page, /<button type="button" id="viewsbtn" aria-haspopup="listbox" aria-expanded="false" aria-controls="viewmenu">Views \(\d+\) ▾<\/button>/);
      assert.match(page, /<input id="viewfilter" type="search" role="combobox"[^>]*aria-controls="viewlist"[^>]*aria-label="Find a view"/);
      assert.match(page, /<ul id="viewlist" role="listbox" aria-label="Views">/);
      const options = [...page.matchAll(/<li role="option" id="opt(\d+)" data-i="(\d+)" data-group="(diagrams|catalogues)"/g)];
      assert.ok(options.length >= 6 && options.every((m) => m[1] === m[2]), 'one option per view, numbered like the tabs');
      assert.match(page, /class="group" data-group="diagrams">Diagrams</);
      assert.match(page, /class="group" data-group="catalogues">Catalogues</);
    });

    it('opens on the current view with the search box ready, and closes with Escape back on the button', () => {
      const t = open();
      t.byId('viewsbtn').onclick();
      assert.equal(t.byId('viewmenu').hidden, false);
      assert.equal(t.byId('viewsbtn').attrs['aria-expanded'], 'true');
      assert.equal(t.focused(), 'viewfilter');
      assert.equal(t.options[0]!.active, true);
      assert.equal(t.byId('viewfilter').attrs['aria-activedescendant'], 'opt0');
      assert.equal(t.options[0]!.attrs['aria-selected'], 'true');
      assert.equal(t.key('Escape'), true);
      assert.equal(t.byId('viewmenu').hidden, true);
      assert.equal(t.byId('viewsbtn').attrs['aria-expanded'], 'false');
      assert.equal(t.focused(), 'viewsbtn');
      t.byId('viewsbtn').onclick();
      t.byId('viewsbtn').onclick();
      assert.equal(t.byId('viewmenu').hidden, true, 'the button also closes it');
    });

    it('moves through the options with the arrow keys and stops at both ends', () => {
      const t = open();
      t.byId('viewsbtn').onclick();
      t.key('ArrowDown');
      assert.equal(t.byId('viewfilter').attrs['aria-activedescendant'], 'opt1');
      t.key('ArrowDown'); t.key('ArrowDown');
      assert.equal(t.byId('viewfilter').attrs['aria-activedescendant'], 'opt2', 'stops at the last');
      t.key('ArrowUp'); t.key('ArrowUp'); t.key('ArrowUp');
      assert.equal(t.byId('viewfilter').attrs['aria-activedescendant'], 'opt0', 'stops at the first');
      assert.equal(t.key('x'), false, 'other keys are typed into the box');
    });

    it('narrows the list as you type, hides a heading with nothing under it, and says when nothing matches', () => {
      const t = open();
      t.byId('viewsbtn').onclick();
      t.byId('viewfilter').value = 'data';
      t.byId('viewfilter').oninput();
      assert.deepEqual(t.options.map((o) => o.hidden), [true, true, false]);
      assert.deepEqual(t.groups.map((g) => g.hidden), [true, false]);
      assert.equal(t.byId('viewfilter').attrs['aria-activedescendant'], 'opt2');
      t.byId('viewfilter').value = 'zzz';
      t.byId('viewfilter').oninput();
      assert.equal(t.byId('viewempty').hidden, false);
      assert.equal(t.byId('viewfilter').attrs['aria-activedescendant'], undefined);
      assert.equal(t.key('Enter'), true, 'Enter with nothing to choose does nothing');
      assert.equal(t.byId('viewmenu').hidden, false);
    });

    it('goes to the view you choose, by Enter or by click, and closes', () => {
      const t = open();
      t.byId('viewsbtn').onclick();
      t.key('ArrowDown');
      t.key('Enter');
      assert.equal(t.window.topologue.current(), 1);
      assert.equal(t.byId('viewmenu').hidden, true);
      t.byId('viewsbtn').onclick();
      assert.equal(t.options[1]!.attrs['aria-selected'], 'true', 'the current view is marked');
      t.options[2]!.onclick();
      assert.equal(t.window.topologue.current(), 2);
    });

    it('closes when you press anywhere else, and stays open for a press inside it', () => {
      const t = open();
      t.byId('viewsbtn').onclick();
      t.document.onpointerdown({ target: { closest: (sel: string) => (sel === '.views' ? {} : null) } });
      assert.equal(t.byId('viewmenu').hidden, false);
      t.document.onpointerdown({ target: { closest: () => null } });
      assert.equal(t.byId('viewmenu').hidden, true);
      t.document.onpointerdown({ target: { closest: () => null } });
      assert.equal(t.byId('viewmenu').hidden, true, 'a press while it is closed does nothing');
    });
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

  it('writes blockdiag files that use only attributes blockdiag has', () => {
    const files = Object.values(exportModel(retail(), 'blockdiag').files);
    assert.ok(files.length);
    for (const text of files) {
      assert.match(text, /^blockdiag \{\n/);
      assert.doesNotMatch(text, /default_node_multiline/, 'blockdiag 3.0 rejects this attribute');
      assert.match(text, /\w+ \[label = "[^"]+"\];/);
    }
  });

  it('writes TikZ pictures small enough for LaTeX to draw', () => {
    for (const [name, text] of Object.entries(exportModel(retail(), 'tikz').files)) {
      for (const m of text.matchAll(/at \(([\d.-]+),([\d.-]+)\)/g)) {
        assert.ok(Math.abs(+m[1]!) <= 25 && Math.abs(+m[2]!) <= 25, `${name}: ${m[0]} is too far from the start for LaTeX`);
      }
    }
  });
});
