import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { allViews, check, computeView, linksOf, loadSources, neighbourhood, RELATION_NAMES, RELATION_TYPES, relationType } from '../index.js';

const text = `workspace w "W" {
}
team ops "Operations"
system shop "Shop" {
  owner ops
  container web "Web"
  container api "Api"
  container cache "Cache"
}
system core "Core" {
  container db "Db"
  container queue "Queue"
}
shop.web -> shop.api "calls"
shop.api -> core.db "reads"
shop.api ~> core.queue "publishes"
shop.api -> shop.cache "needs" type=depends-on
shop.cache -> shop.api "is part of" type=part-of
deployment live "Live" {
  node host "Host" {
    run shop.api
  }
}
flow f "Flow" {
  shop.web -> shop.api "step"
}
`;
const model = loadSources({ '/w/workspace.topo': text }, '/w/workspace.topo');
const links = linksOf(model);
const has = (source: string, target: string, type: string) => links.some((l) => l.source === source && l.target === target && l.type === type);

describe('connection types', () => {
  it('name the five types, each both ways', () => {
    assert.deepEqual([...RELATION_TYPES], ['uses', 'depends-on', 'part-of', 'owned-by', 'runs-on']);
    assert.equal(RELATION_NAMES['part-of'].backward, 'Has parts');
    assert.equal(RELATION_NAMES.uses.forward, 'Connects to');
  });

  it('read the type written on an arrow, and call everything else uses', () => {
    assert.equal(relationType({ properties: { type: 'part-of' } }), 'part-of');
    assert.equal(relationType({ properties: { type: ['depends-on'] } }), 'depends-on');
    assert.equal(relationType({ properties: {} }), 'uses');
    assert.equal(relationType({ properties: { type: 'friends-with' } }), 'uses');
  });

  it('list written arrows with their type, and leave out the steps of a flow', () => {
    assert.ok(has('shop.web', 'shop.api', 'uses'));
    assert.ok(has('shop.api', 'shop.cache', 'depends-on'));
    assert.ok(has('shop.cache', 'shop.api', 'part-of'));
    assert.equal(links.filter((l) => l.label === 'step').length, 0);
    assert.equal(links.find((l) => l.label === 'publishes')?.async, true);
  });

  it('imply part-of from nesting, owned-by from owner and runs-on from run', () => {
    assert.ok(has('shop.web', 'shop', 'part-of'));
    assert.ok(has('shop', 'ops', 'owned-by'));
    assert.ok(has('shop.api', 'live.host', 'runs-on'));
    assert.equal(links.filter((l) => l.type === 'owned-by').length, 1, 'only an owner that was written, not one inherited from above');
    assert.ok(links.filter((l) => l.implied).every((l) => l.label === undefined));
  });

  it('are reported when the type is not one of them', () => {
    const bad = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n}\nsystem a\nsystem b\na -> b "x" type=friends-with\n' }, '/w/workspace.topo');
    const found = check(bad).filter((d) => d.code === 'invalid-relation-type');
    assert.equal(found.length, 1);
    assert.match(found[0]!.message, /type must be one of uses, depends-on, part-of, owned-by, runs-on/);
    assert.equal(check(model).filter((d) => d.code === 'invalid-relation-type').length, 0);
  });
});

describe('following connections from one element', () => {
  const reach = (options: Parameters<typeof neighbourhood>[2]) => Object.fromEntries(neighbourhood(links, 'shop.api', options).map((n) => [n.path, `${n.side}${n.hops}`]));

  it('finds what an element uses and what uses it, with how far each is', () => {
    const r = reach({ follow: ['uses'], hops: 1 });
    assert.deepEqual(r, { 'shop.api': 'self0', 'core.db': 'uses1', 'core.queue': 'uses1', 'shop.web': 'used-by1' });
  });

  it('goes further with more hops, and everywhere with Infinity', () => {
    assert.equal(reach({ follow: ['uses'], hops: 1 })['shop.web'], 'used-by1');
    assert.ok(Object.keys(reach({ hops: Infinity })).length > Object.keys(reach({ hops: 1 })).length);
    const chain = neighbourhood([{ source: 'a', target: 'b', type: 'uses', async: false, implied: false }, { source: 'b', target: 'c', type: 'uses', async: false, implied: false }], 'a', { hops: 5 });
    assert.deepEqual(chain.map((n) => [n.path, n.hops]), [['a', 0], ['b', 1], ['c', 2]]);
    assert.equal(chain[2]!.via?.from, 'b');
  });

  it('follows only one direction when asked', () => {
    assert.deepEqual(Object.keys(reach({ direction: 'uses', follow: ['uses'], hops: 1 })).sort(), ['core.db', 'core.queue', 'shop.api']);
    assert.deepEqual(Object.keys(reach({ direction: 'used-by', follow: ['uses'], hops: 1 })).sort(), ['shop.api', 'shop.web']);
  });

  it('follows only the types asked for, and all of them by default', () => {
    assert.deepEqual(Object.keys(reach({ follow: ['part-of'], hops: 1 })).sort(), ['shop', 'shop.api', 'shop.cache']);
    assert.ok('live.host' in reach({ hops: 1 }) && 'ops' in reach({ hops: 2 }));
    assert.deepEqual(Object.keys(reach({ follow: [] })), ['shop.api']);
  });

  it('counts each element once, at the shortest distance, and stops at a loop', () => {
    const loop = neighbourhood([{ source: 'a', target: 'b', type: 'uses', async: false, implied: false }, { source: 'b', target: 'a', type: 'uses', async: false, implied: false }], 'a', { hops: Infinity });
    assert.deepEqual(loop.map((n) => n.path), ['a', 'b']);
    assert.equal(neighbourhood([], 'x').length, 1, 'alone, with the default of two hops');
  });
});

describe('the neighbourhood view', () => {
  const around = (lines: string, scope = 'shop.api') => {
    const m = loadSources({ '/w/workspace.topo': `${text}\nview around "Around" {\n  type neighbourhood\n  scope ${scope}\n${lines}}\n` }, '/w/workspace.topo');
    return { m, view: allViews(m).find((v) => v.id === 'around')!, diagnostics: check(m).filter((d) => /view/.test(d.code)) };
  };

  it('draws what is within the steps asked for, with the type of each connection', () => {
    const { view, diagnostics } = around('  direction uses\n  hops 1\n  follow [uses]\n');
    assert.deepEqual(diagnostics, []);
    assert.equal(view.type, 'neighbourhood');
    assert.deepEqual(view.elements.map((e) => e.path), ['core.db', 'core.queue', 'shop.api']);
    assert.deepEqual(view.edges.map((e) => [e.source, e.target, e.type, e.async]).sort(), [['shop.api', 'core.db', 'uses', false], ['shop.api', 'core.queue', 'uses', true]]);
  });

  it('follows uses and depends-on, two steps, both ways, when it is not told otherwise', () => {
    const { view } = around('');
    assert.ok(view.elements.some((e) => e.path === 'shop.web') && view.elements.some((e) => e.path === 'shop.cache'));
    assert.ok(!view.elements.some((e) => e.path === 'live.host' || e.path === 'ops'), 'owners and where it runs are only drawn when asked for');
    assert.deepEqual([...new Set(view.edges.map((e) => e.type))].sort(), ['depends-on', 'uses']);
  });

  it('draws nesting, owners and deployment when follow asks for them', () => {
    const { view } = around('  follow [uses, part-of, owned-by, runs-on]\n  hops 3\n');
    assert.ok(view.elements.some((e) => e.path === 'live.host') && view.elements.some((e) => e.path === 'ops'));
    assert.ok(view.edges.some((e) => e.type === 'part-of' && e.relationships.length === 0));
  });

  it('goes as far as it can with hops all, and takes a title from the element when it has none', () => {
    const { view } = around('  hops all\n');
    assert.ok(view.elements.length >= around('  hops 1\n').view.elements.length && around('  hops all\n  follow [uses, part-of, owned-by, runs-on]\n').view.elements.length > around('  hops 1\n').view.elements.length);
    const bare = computeView(model, { type: 'neighbourhood', scope: 'shop.api' });
    assert.equal(bare.title, 'Around Api');
    assert.equal(bare.id, 'neighbourhood-shop.api');
    assert.deepEqual([computeView(model, { type: 'neighbourhood' }).elements, computeView(model, { type: 'neighbourhood', scope: 'nowhere' }).title], [[], 'Around nothing']);
  });

  it('says what is wrong with a direction, a number of steps or a list of types', () => {
    assert.match(around('  direction sideways\n').diagnostics[0]!.message, /direction must be one of uses, used-by, both/);
    assert.match(around('  hops 0\n').diagnostics[0]!.message, /hops must be a whole number from 1, or 'all'/);
    assert.match(around('  hops some\n').diagnostics[0]!.message, /hops must be/);
    assert.match(around('  follow [uses, friends]\n').diagnostics[0]!.message, /follow must list some of uses, depends-on/);
    assert.match(around('  follow []\n').diagnostics[0]!.message, /follow must list some of/);
    assert.match(around('  follow uses\n').view.edges.length ? 'ok' : 'none', /ok/);
  });

  it('says what is wrong when a key has no value, and takes a type written as text or in a list of text', () => {
    assert.match(around('  direction\n').diagnostics[0]!.message, /direction must be one of/);
    assert.match(around('  hops\n').diagnostics[0]!.message, /hops must be/);
    assert.match(around('  follow\n').diagnostics[0]!.message, /follow must list some of/);
    assert.match(around('  follow 3\n').diagnostics[0]!.message, /follow must list some of/);
    for (const written of ['"depends-on"', '["uses", depends-on]']) {
      const { diagnostics, m } = around(`  follow ${written}\n`);
      assert.deepEqual(diagnostics, [], written);
      assert.ok([...m.elements.values()].some((e) => e.view?.follow?.length), written);
    }
  });

  it('is added to the automatic diagrams, last, and replaces none of them', () => {
    const { m } = around('');
    const ids = allViews(m).map((v) => v.id);
    assert.equal(ids.at(-1), 'around');
    assert.ok(ids.includes('landscape') && ids.includes('context-shop'), 'the landscape and system diagrams are still drawn');
    const both = loadSources({ '/w/workspace.topo': `${text}\nview around "Around" {\n  type neighbourhood\n  scope shop.api\n}\nview inside "Inside" {\n  type container\n  scope shop\n}\n` }, '/w/workspace.topo');
    const named = allViews(both).map((v) => v.id);
    assert.ok(named.includes('inside') && !named.includes('landscape'), 'another saved view still replaces the automatic ones');
    assert.ok(named.indexOf('inside') < named.indexOf('around'));
  });

  it('is reported when it has no scope', () => {
    const m = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n}\nview v "V" {\n  type neighbourhood\n}\n' }, '/w/workspace.topo');
    assert.ok(check(m).some((d) => d.code === 'view-without-scope'));
  });
});

describe('following connections from something that holds other things', () => {
  it('counts the connections of what is inside, and leaves out the ones that stay inside', () => {
    const reached = (scope: string, options: Parameters<typeof neighbourhood>[2]) => Object.fromEntries(neighbourhood(links, scope, options).map((n) => [n.path, `${n.side}${n.hops}`]));
    const r = reached('shop', { follow: ['uses'], hops: 1 });
    assert.equal(r['core.db'], 'uses1', 'the api inside shop reads the db');
    assert.equal(r['shop.web'], undefined, 'web and api are both inside shop');
    assert.equal(reached('core', { follow: ['uses'], hops: 1 })['shop'], undefined, 'it is shop.api that reaches core, so shop is not named as a thing that uses it unless it is the one found');
    assert.equal(reached('core', { follow: ['uses'], hops: 1, direction: 'used-by' })['shop.api'], 'used-by1');
  });
});
