/** The pure parts of the page editor: what to offer, what a card writes, how to repair, how text is coloured. */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { runInNewContext } from 'node:vm';
import { CARDS, buildOp, findDeclaration, fixesFor, guideFor, highlightHtml, missingFrom, offersFor, slugify, suggest, type Card } from '../editor.js';

const card = (key: string): Card => CARDS.find((c) => c.key === key)!;
const KINDS = ['person', 'system', 'container', 'datastore'];

describe('the buttons for each kind of diagram', () => {
  const labels = (type: string, scope: string | null = null) => offersFor({ id: 'v', title: 'V', type, scope }).map((o) => o.label);
  it('offers people, systems and connections on the landscape', () => {
    assert.deepEqual(labels('landscape'), ['Person', 'System', 'External system', 'Connection']);
    assert.deepEqual(labels('unknown-type'), labels('landscape'));
    assert.deepEqual(offersFor(undefined).map((o) => o.label), labels('landscape'));
  });
  it('offers what lives inside the system a container diagram is about', () => {
    assert.deepEqual(labels('container', 'shop'), ['Container in shop', 'Datastore', 'Queue', 'Person', 'Connection']);
    assert.deepEqual(offersFor({ id: 'v', title: 'V', type: 'container', scope: 'shop' }, undefined, { shop: 'Online shop' }).map((o) => o.label)[0], 'Container in Online shop');
    assert.equal(offersFor({ id: 'v', title: 'V', type: 'container', scope: 'shop' })[0]!.hint, 'shop');
    assert.deepEqual(offersFor({ id: 'v', title: 'V', type: 'container', scope: 'shop' })[0]!.preset, { kind: 'container', parent: 'shop' });
    assert.deepEqual(labels('container'), ['Container', 'Connection']);
  });
  it('offers components, steps and deployed things on their diagrams', () => {
    assert.deepEqual(labels('component', 'shop.api'), ['Component in shop.api', 'Connection']);
    assert.deepEqual(labels('component'), ['Component', 'Connection']);
    assert.deepEqual(labels('context', 'shop'), ['Person', 'External system', 'Connection']);
    assert.deepEqual(labels('deployment'), ['Something deployed', 'Connection']);
    assert.deepEqual(offersFor({ id: 'v', title: 'V', type: 'dynamic', scope: 'checkout' }), [{ card: 'step', label: 'Add a step', preset: { flow: 'checkout' } }]);
    assert.deepEqual(offersFor({ id: 'v', title: 'V', type: 'dynamic', scope: null })[0]!.preset, {});
  });
  it('adds what can live inside the chosen box', () => {
    const v = { id: 'v', title: 'V', type: 'landscape', scope: null };
    const titled = { shop: 'Online shop' };
    assert.deepEqual(offersFor(v, { path: 'shop', kind: 'system' }, titled).map((o) => o.label).slice(-4), ['Container in Online shop', 'Datastore in Online shop', 'Queue in Online shop', 'Connection from Online shop']);
    assert.deepEqual(offersFor(v, { path: 'shop.api', kind: 'container' }).map((o) => o.label).slice(-2), ['Component in shop.api', 'Connection from shop.api']);
    assert.deepEqual(offersFor(v, { path: 'u', kind: 'person' }).map((o) => o.label), ['Person', 'System', 'External system', 'Connection from u']);
    assert.deepEqual(offersFor(v, { path: 'u', kind: 'person' }).at(-1)!.preset, { source: 'u' });
    const c = { id: 'v', title: 'V', type: 'container', scope: 'shop' };
    assert.equal(offersFor(c, { path: 'shop', kind: 'system' }).filter((o) => o.label === 'Container in shop').length, 1);
    assert.equal(offersFor(c, { path: 'shop', kind: 'system' }).filter((o) => o.card === 'connection').length, 1);
  });
  it('only offers cards that exist', () => {
    for (const t of ['landscape', 'context', 'container', 'component', 'dynamic', 'deployment']) for (const o of offersFor({ id: 'v', title: 'V', type: t, scope: 's' })) assert.ok(CARDS.some((c) => c.key === o.card), o.card);
  });
});

describe('what a card writes', () => {
  it('builds the operation from what was filled in, leaving out what is empty', () => {
    assert.deepEqual(buildOp(card('element'), { kind: 'container', title: ' Web ', id: 'web', parent: 'shop', description: '' }), { op: 'addElement', kind: 'container', title: 'Web', id: 'web', parent: 'shop' });
    assert.deepEqual(buildOp(card('connection'), { source: 'a', target: 'b', label: 'asks', async: true }), { op: 'addRelationship', source: 'a', target: 'b', label: 'asks', async: true });
    assert.deepEqual(buildOp(card('connection'), { source: 'a', target: 'b', label: '', async: false }), { op: 'addRelationship', source: 'a', target: 'b' });
    assert.deepEqual(buildOp(card('connection'), { source: 'a', target: 'b', type: 'uses' }), { op: 'addRelationship', source: 'a', target: 'b' }, 'the plain kind is what an arrow is without a type');
    assert.deepEqual(buildOp(card('connection'), { source: 'a', target: 'b', type: 'depends-on' }), { op: 'addRelationship', source: 'a', target: 'b', type: 'depends-on' });
    assert.deepEqual(buildOp(card('view'), { type: 'neighbourhood', scope: 'a', id: 'n', direction: 'uses', hops: '3', follow: 'uses, part-of' }), { op: 'addView', type: 'neighbourhood', scope: 'a', id: 'n', direction: 'uses', hops: '3', follow: ['uses', 'part-of'] });
    assert.deepEqual(buildOp(card('view'), { type: 'container', scope: 'a', id: 'c', direction: 'both', hops: '2', follow: 'uses' }), { op: 'addView', type: 'container', scope: 'a', id: 'c' }, 'how far to follow is only for neighbourhood diagrams');
    assert.deepEqual(buildOp(card('decision'), { path: './a.md', affects: 'shop.web, , shop.api' }), { op: 'addDecision', path: './a.md', affects: ['shop.web', 'shop.api'] });
  });
  it('names the first thing that is missing, and a short name that cannot work', () => {
    assert.equal(missingFrom(card('connection'), { source: 'a', target: '' }), 'To is needed.');
    assert.equal(missingFrom(card('connection'), { source: 'a', target: 'b' }), undefined);
    assert.match(missingFrom(card('element'), { kind: 'system', title: 'X', id: '9x' })!, /letters, digits/);
    assert.match(missingFrom(card('rename'), { element: 'a', newId: 'bad id' })!, /letters, digits/);
    assert.equal(missingFrom(card('element'), { kind: 'system', title: 'X', id: 'x-1' }), undefined);
  });
  it('gives every card a button, an intro and a field for each thing it writes', () => {
    for (const c of CARDS) { assert.ok(c.button && c.intro && c.title && c.fields.length); for (const f of c.fields) assert.ok(f.label && f.name); }
  });
});

describe('short names', () => {
  it('makes a short name from a title and avoids the ones taken', () => {
    assert.equal(slugify('Web app', []), 'web-app');
    assert.equal(slugify('Web app', ['web-app']), 'web-app-2');
    assert.equal(slugify('Web app', ['web-app', 'web-app-2']), 'web-app-3');
    assert.equal(slugify('9 lives!', []), 'lives');
    assert.equal(slugify('???', []), 'item');
  });
});

describe('one-click repairs', () => {
  const at = (code: string, message: string, line = 3, column = 9, endColumn = 12) => ({ severity: 'error', code, message, line, column, endColumn });
  it('uses the name the check suggested', () => {
    assert.deepEqual(fixesFor(at('unresolved-reference', "Cannot resolve 'aap' (did you mean 'app'?)"), 'user -> aap "x"', []), [{ label: 'Use app', line: 3, from: 8, to: 11, with: 'app' }]);
    assert.deepEqual(fixesFor(at('unresolved-reference', "Cannot resolve 'zzz'"), 'user -> zzz', []), []);
  });
  it('renames the later of two boxes that share a name', () => {
    assert.deepEqual(fixesFor(at('duplicate-id', "'user' is already defined", 2, 1, 20), 'person user "Again"', ['user']), [{ label: 'Rename this one to user-2', line: 2, from: 7, to: 11, with: 'user-2' }]);
    assert.deepEqual(fixesFor(at('duplicate-id', 'x'), '???', []), []);
  });
  it('deletes a stray character, and leaves other problems alone', () => {
    assert.deepEqual(fixesFor(at('unexpected-character', "Unexpected character '`'", 6, 1, 2), '`', []), [{ label: 'Delete the stray character', line: 6, from: 0, to: 1, with: '' }]);
    assert.deepEqual(fixesFor(at('missing-owner', 'x'), 'system a "A"', []), []);
  });
});

describe('help while typing', () => {
  it('says what comes next for each shape of line', () => {
    assert.match(guideFor('', KINDS), /Start a line/);
    assert.match(guideFor('// note', KINDS), /comment/);
    assert.match(guideFor('a -> b', KINDS), /from -> to/);
    assert.match(guideFor('a ~> b', KINDS), /messages/);
    assert.match(guideFor('system', KINDS), /short name/);
    assert.match(guideFor('system shop', KINDS), /in quotes/);
    assert.match(guideFor('system shop "Shop"', KINDS), /Optional/);
    assert.match(guideFor('shop', KINDS), /Type ->/);
    assert.match(guideFor('owner', KINDS), /a fact about/);
    assert.match(guideFor('???', KINDS), /Keep going/);
  });
  const ctx = { kinds: KINDS, paths: ['shop', 'shop.web'], owners: ['pay'] };
  it('suggests kinds and names at the start of a line, and names after an arrow', () => {
    assert.deepEqual(suggest('sy', ctx), { from: 0, items: [{ text: 'system', detail: 'a kind of box' }] });
    assert.deepEqual(suggest('shop -> sh', ctx)!.items.map((i) => i.text), ['shop', 'shop.web']);
    assert.equal(suggest('shop -> sh', ctx)!.from, 8);
    assert.deepEqual(suggest('shop ->', ctx)!.items.map((i) => i.text), ['shop', 'shop.web']);
  });
  it('suggests facts, and the arrow after a lone name', () => {
    assert.deepEqual(suggest('  owner p', ctx)!.items, [{ text: 'pay', detail: 'a team' }]);
    assert.deepEqual(suggest('lifecycle pro', ctx)!.items.map((i) => i.text), ['production']);
    assert.deepEqual(suggest('visibility ', ctx)!.items.map((i) => i.text), ['public', 'partner', 'internal', 'private']);
    assert.deepEqual(suggest('shop ', ctx)!.items.map((i) => i.text), ['->', '~>']);
    assert.equal(suggest('system shop "Shop" xyz', ctx), undefined);
    assert.equal(suggest('zzz', ctx), undefined);
  });
  it('finds where a box is written', () => {
    const text = 'workspace w "W"\nsystem shop "Shop" {\n  container web "Web"\n}\n';
    assert.equal(findDeclaration(text, 'shop.web', KINDS), 3);
    assert.equal(findDeclaration(text, 'shop', KINDS), 2);
    assert.equal(findDeclaration(text, 'nothing', KINDS), undefined);
  });
});

describe('colouring the text', () => {
  const html = (t: string, marks: Record<number, string> = {}) => highlightHtml(t, KINDS, marks);
  it('colours kinds, names, strings, arrows, facts, numbers and comments', () => {
    const h = html('system shop "Shop" { owner pay } // hi\na -> b "x"\nsize 12');
    assert.match(h, /<span class="tk">system<\/span> <span class="ti">shop<\/span> <span class="ts">&#34;Shop&#34;<\/span>/);
    assert.match(h, /<span class="tp">owner<\/span>/);
    assert.match(h, /<span class="tc">\/\/ hi<\/span>/);
    assert.match(h, /<span class="ta">-&#62;<\/span>/);
    assert.match(h, /<span class="tn">12<\/span>/);
    assert.match(h, /<span class="tx">\{<\/span>/);
  });
  it('carries block comments across lines, and an unfinished string to the end of its line', () => {
    const h = html('/* one\ntwo */ system\n"open');
    assert.match(h, /<span class="tc">\/\* one<\/span>/);
    assert.match(h, /<span class="tc">two \*\/<\/span> <span class="tk">system<\/span>/);
    assert.match(h, /<span class="ts">&#34;open<\/span>/);
    assert.match(html('/* a */ b'), /<span class="tc">\/\* a \*\/<\/span> <span class="ti">b<\/span>/);
  });
  it('underlines exactly the characters a problem points at, cutting tokens where it starts and stops', () => {
    const h = highlightHtml('a -> bcd "x"', KINDS, {}, { 1: [[5, 7]] });
    assert.match(h, /<span class="ti">b<\/span>|<span class="ti sq">bc<\/span>/);
    assert.match(h, /<span class="ti sq">bc<\/span><span class="ti">d<\/span>/);
    const spread = highlightHtml('/* one\nstill in it\nends */ person a "A"', KINDS, {});
    for (const part of ['tc">/* one', 'tc">still in it', 'tc">ends */', 'tk">person']) assert.ok(spread.includes(part), part);
    const data = highlightHtml('{ "x": -3.5, "ok": true, "none": null, "name": "a // b", e: 1 } // not a comment', KINDS, {}, {}, true);
    for (const part of ['tp">&#34;x&#34;', 'tn">3.5', 'tk">true', 'tk">null', 'ts">&#34;a // b&#34;', 'ti">e', 'ti">not']) assert.ok(data.includes(part), part);
    assert.ok(!data.includes('tc"'), 'JSON has no comments');
    assert.doesNotMatch(highlightHtml('a', KINDS, {}, { 2: [[0, 1]] }), /sq/);
    assert.match(highlightHtml('  q', KINDS, {}, { 1: [[0, 3]] }), /<span class="sq">  <\/span><span class="ti sq">q<\/span>/);
  });

  it('marks lines, keeps empty ones, and escapes everything', () => {
    const h = html('<b>"\n\nx', { 1: 'err', 3: 'sel' });
    assert.match(h, /^<span class="ln err">/);
    assert.match(h, /<span class="ln"> <\/span>/);
    assert.match(h, /<span class="ln sel">/);
    assert.doesNotMatch(h, /<b>/);
    assert.match(h, /&#60;/);
  });
});

describe('the functions the page receives by text', () => {
  it('each work with only the other functions of the page around them, and give the same answers', () => {
    const view = { id: 'v', title: 'V', type: 'container', scope: 'shop' };
    const cases: [string, (...a: never[]) => unknown, unknown[]][] = [
      ['offersFor', offersFor as never, [view, { path: 'shop', kind: 'system' }]],
      ['highlightHtml', highlightHtml as never, ['system a "A" -> b', KINDS, { 1: 'err' }, { 1: [[2, 4]] }]],
      ['buildOp', buildOp as never, [CARDS[1], { source: 'a', target: 'b', async: true }]],
      ['missingFrom', missingFrom as never, [CARDS[1], {}]],
      ['slugify', slugify as never, ['Web app', ['web-app']]],
      ['fixesFor', fixesFor as never, [{ severity: 'error', code: 'duplicate-id', message: 'x', line: 1, column: 1, endColumn: 5 }, 'person user "A"', ['user']]],
      ['guideFor', guideFor as never, ['system', KINDS]],
      ['suggest', suggest as never, ['sh', { kinds: KINDS, paths: ['shop'], owners: [] }]],
      ['findDeclaration', findDeclaration as never, ['system shop "S"', 'shop', KINDS]],
    ];
    for (const [name, fn, args] of cases) {
      const alone = runInNewContext(`(${fn.toString()})`, { slugify: runInNewContext(`(${slugify.toString()})`, {}) }) as (...a: unknown[]) => unknown;
      assert.equal(JSON.stringify(alone(...args)), JSON.stringify((fn as (...a: unknown[]) => unknown)(...args)), name);
    }
  });
});
