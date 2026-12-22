import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyEdits, format, formatValue, loadSources, parse, parseCondition, type EditOp, type Model } from '../index.js';

const ROOT = '/w/workspace.topo';
const load = (source: string, extra: Record<string, string> = {}) => loadSources({ [ROOT]: source, ...extra }, ROOT);
/** Applies the edits and reloads the result, which must still be a valid workspace. */
const edit = (source: string, ops: EditOp[]) => {
  const result = applyEdits(load(source), ops);
  const text = result.files[ROOT] ?? source;
  const reloaded = load(text);
  assert.deepEqual(reloaded.diagnostics.filter((d) => d.severity === 'error'), [], text);
  return { ...result, text, model: reloaded };
};
const has = (model: Model, ...paths: string[]) => assert.deepEqual(paths.filter((p) => !model.elements.has(p)), []);

describe('adding a diagram', () => {
  const base = 'system s { container a }\n';

  it('writes a view with its type, scope and title, and the workspace still loads', () => {
    const { text, model } = edit(base, [{ op: 'addView', id: 'inside', type: 'container', scope: 's', title: 'Inside s' }, { op: 'addView', id: 'all', type: 'landscape' }]);
    assert.match(text, /view inside "Inside s" \{\n  type container\n  scope s\n\}/);
    assert.match(text, /view all \{\n  type landscape\n\}/);
    has(model, 'inside', 'all');
    assert.equal(model.elements.get('inside')!.view!.scope, 's');
  });

  it('writes the new name of a scope renamed in the same batch', () => {
    const { text } = edit(base, [{ op: 'rename', element: 's', newId: 't' }, { op: 'addView', id: 'v', type: 'container', scope: 's' }]);
    assert.match(text, /scope t/);
  });

  it('refuses a bad id, type, scope, a taken id and a file it cannot write', () => {
    const m = load(base);
    const errors = (op: EditOp) => applyEdits(m, [op]).errors;
    assert.equal(errors({ op: 'addView', id: 'a b', type: 'container' }).length, 1);
    assert.match(errors({ op: 'addView', id: 'v', type: 'sequence' })[0]!, /not a diagram type/);
    assert.match(errors({ op: 'addView', id: 'v', type: 'container', scope: 'nowhere' })[0]!, /Unknown scope/);
    assert.match(errors({ op: 'addView', id: 's', type: 'container' })[0]!, /already exists/);
    assert.equal(errors({ op: 'addView', id: 'v', type: 'container', file: '/nowhere.topo' }).length, 1);
    assert.match(applyEdits(m, [{ op: 'addView', id: 'v', type: 'landscape' }, { op: 'addView', id: 'v', type: 'landscape' }]).errors[0]!, /already exists/);
  });
});

describe('adding a rule', () => {
  const base = 'system s { container a }\n';
  const rule = (extra: Partial<Extract<EditOp, { op: 'addRule' }>> = {}): EditOp => ({ op: 'addRule', id: 'no-direct', title: 'Nothing calls a datastore directly', check: 'deny relationship', where: 'target.kind == datastore', severity: 'error', ...extra });

  it('writes a deny rule with its condition and severity, and the workspace still loads', () => {
    const { text, model } = edit(base, [rule()]);
    assert.match(text, /rule no-direct "Nothing calls a datastore directly" \{\n  deny relationship where target\.kind == datastore\n  severity error\n\}/);
    has(model, 'no-direct');
    assert.equal(model.elements.get('no-direct')!.kind, 'rule');
  });

  it('writes a require rule with a when condition', () => {
    const { text, model } = edit(base, [rule({ id: 'owned', title: 'Production has an owner', check: 'require element', when: 'lifecycle == production', where: 'owner exists', severity: 'warning' })]);
    assert.match(text, /rule owned "Production has an owner" \{\n  require element when lifecycle == production where owner exists\n  severity warning\n\}/);
    has(model, 'owned');
  });

  it('refuses what is not one plain rule', () => {
    const m = load(base);
    const errors = (op: EditOp) => applyEdits(m, [op]).errors;
    assert.equal(errors(rule({ id: 'a b' })).length, 1);
    assert.match(errors(rule({ check: 'allow anything' as never }))[0]!, /deny relationship or require element/);
    assert.match(errors(rule({ severity: 'fatal' as never }))[0]!, /severity/);
    assert.match(errors(rule({ where: 'target.kind ==' }))[0]!, /condition/i);
    assert.match(errors(rule({ where: 'x } system evil {' }))[0]!, /condition/i);
    assert.match(errors(rule({ where: 'owner exists\nsystem evil' }))[0]!, /one line/);
    assert.match(errors(rule({ check: 'require element', when: 'lifecycle ==' }))[0]!, /condition/i);
    assert.match(errors(rule({ when: 'a\r\nb' }))[0]!, /one line/);
    assert.match(errors(rule({ id: 's' }))[0]!, /already exists/);
    assert.match(errors(rule({ title: 'two\nlines' }))[0]!, /one line/);
    assert.equal(errors(rule({ file: '/nowhere.topo' })).length, 1);
    assert.match(applyEdits(m, [rule(), rule()]).errors[0]!, /already exists/);
  });

  it('puts a when only on a require rule', () => {
    assert.match(applyEdits(load(base), [rule({ when: 'lifecycle == production' })]).errors[0]!, /only for a require rule/);
  });
});

describe('adding a decision', () => {
  const base = 'system s { container a }\n';
  const record = (path = './adr/0001.md', affects?: string[]): EditOp => ({ op: 'addDecision', path, ...(affects ? { affects } : {}) });

  it('links a decision record to what it affects', () => {
    const { text, model } = edit(base, [record('./adr/0001-use-queues.md', ['s', 's.a'])]);
    assert.match(text, /decision "\.\/adr\/0001-use-queues\.md" \{\n  affects \[s, s\.a\]\n\}/);
    assert.deepEqual(model.elements.get('adr-0001-use-queues')!.decision!.affects, ['s', 's.a']);
  });

  it('can name a record that affects nothing yet', () => {
    const { text, model } = edit(base, [record()]);
    assert.match(text, /decision "\.\/adr\/0001\.md"\n/);
    assert.equal([...model.elements.values()].filter((e) => e.kind === 'decision').length, 1);
  });

  it('writes the new name of something renamed in the same batch', () => {
    const { text } = edit(base, [{ op: 'rename', element: 's', newId: 't' }, record('./d.md', ['s'])]);
    assert.match(text, /affects \[t\]/);
  });

  it('refuses a path that is not one plain file name, something unknown, and a record already there', () => {
    const m = load(base + 'decision "./d.md"\n');
    const errors = (op: EditOp) => applyEdits(m, [op]).errors;
    assert.match(errors(record(''))[0]!, /path/);
    assert.match(errors(record('a"b.md'))[0]!, /path/);
    assert.match(errors(record('a\nb.md'))[0]!, /path/);
    assert.match(errors(record('./e.md', ['nowhere']))[0]!, /Unknown element 'nowhere'/);
    assert.match(errors(record('./d.md'))[0]!, /already/);
    assert.match(applyEdits(load(base), [record(), record()]).errors[0]!, /already/);
    assert.equal(errors({ op: 'addDecision', path: './f.md', file: '/nowhere.topo' }).length, 1);
  });
});

describe('edits to one-line bodies', () => {
  it('keeps the existing statements when adding to them', () => {
    const { model } = edit('system s { container a }\n', [{ op: 'addElement', parent: 's', kind: 'container', id: 'b' }]);
    has(model, 's.a', 's.b');
  });

  it('keeps the parent when removing a child or a property', () => {
    const removed = edit('system s { container a }\n', [{ op: 'removeElement', element: 's.a' }]);
    has(removed.model, 's');
    assert.ok(!removed.model.elements.has('s.a'));
    const unset = edit('system s { description "d" }\n', [{ op: 'removeProperty', element: 's', key: 'description' }]);
    has(unset.model, 's');
    assert.doesNotMatch(unset.text, /description/);
  });

  it('removes the whole line, with its trailing comment, when nothing else is on it', () => {
    assert.equal(edit('system s {\n  description "d" // why\n  container a // gone\n}\n', [{ op: 'removeProperty', element: 's', key: 'description' }, { op: 'removeElement', element: 's.a' }]).text, 'system s {\n}\n');
  });
});

describe('several edits in one batch', () => {
  it('writes one block for an element that had none', () => {
    const { model } = edit('system s\n', [
      { op: 'setProperty', element: 's', key: 'description', value: 'first' },
      { op: 'setProperty', element: 's', key: 'technology', value: 'Node' },
      { op: 'addElement', parent: 's', kind: 'container', id: 'a' },
      { op: 'setProperty', element: 's', key: 'description', value: 'last' },
    ]);
    has(model, 's.a');
    assert.equal(model.elements.get('s')!.technology, 'Node');
    assert.deepEqual(model.elements.get('s')!.properties.description, ['last']);
  });

  it('lets the last value win for an existing property', () => {
    const { text } = edit('system s {\n  description "a"\n}\n', [
      { op: 'setProperty', element: 's', key: 'description', value: 'bb' },
      { op: 'setProperty', element: 's', key: 'description', value: 'ccc' },
    ]);
    assert.equal(text, 'system s {\n  description "ccc"\n}\n');
  });

  it('drops changes inside an element that the same batch removes', () => {
    const { text } = edit('system s {\n  container a {\n    description "d"\n  }\n}\n', [
      { op: 'setProperty', element: 's.a', key: 'description', value: 'new' },
      { op: 'removeElement', element: 's.a' },
    ]);
    assert.equal(text, 'system s {\n}\n');
  });

  it('refuses the same new id twice', () => {
    const r = edit('system s\n', [
      { op: 'addElement', kind: 'system', id: 't' }, { op: 'addElement', kind: 'system', id: 't' },
      { op: 'addElement', parent: 's', kind: 'container', id: 'a' }, { op: 'addElement', parent: 's', kind: 'container', id: 'a' },
    ]);
    assert.equal(r.errors.length, 2);
  });
});

describe('edits refuse input that would break the source', () => {
  const refused = (op: EditOp, source = 'system s {\n  container a\n  container b\n}\n') => {
    const r = applyEdits(load(source), [op]);
    assert.equal(r.errors.length, 1, JSON.stringify(op));
    assert.deepEqual(r.files, {});
  };

  it('checks ids, kinds, keys and files', () => {
    refused({ op: 'rename', element: 's.a', newId: 'b' });
    refused({ op: 'addElement', kind: 'system', id: 'x y' });
    refused({ op: 'addElement', kind: 'system x\n', id: 'y' });
    refused({ op: 'addElement', kind: 'system', id: 'y', properties: { 'a\nsystem z': '1' } });
    refused({ op: 'setProperty', element: 's', key: 'a\nsystem z', value: '1' });
    refused({ op: 'addElement', kind: 'system', id: 'y', file: '/nowhere.topo' });
    refused({ op: 'addRelationship', source: 's', target: 's.a."m\nsystem z"' });
  });

  it('does not let a value smuggle in statements', () => {
    for (const value of ['[a]\nsystem z\n[b]', '"a"\nsystem z "', '[a] }\nsystem z {[']) {
      const { model } = edit('system s\n', [{ op: 'setProperty', element: 's', key: 'description', value }]);
      assert.ok(!model.elements.has('z'), value);
    }
    assert.equal(formatValue('[a, b]'), '[a, b]');
    assert.equal(formatValue('"kept \\" quote"'), '"kept \\" quote"');
  });

  it('never writes to an imported workspace', () => {
    const model = load('import pay from "../pay"\nsystem s\n', { '/pay/workspace.topo': 'system ledger\n' });
    for (const op of [
      { op: 'addElement', kind: 'system', id: 'x', file: '/pay/workspace.topo' },
      { op: 'addElement', parent: 'pay.ledger', kind: 'container', id: 'x' },
      { op: 'addRelationship', source: 'pay.ledger', target: 's' },
      { op: 'addRelationship', source: 's', target: 's', file: '/pay/workspace.topo' },
      { op: 'setProperty', element: 'pay.ledger', key: 'description', value: 'x' },
      { op: 'removeProperty', element: 'pay.ledger', key: 'description' },
      { op: 'removeElement', element: 'pay.ledger' },
      { op: 'rename', element: 'pay.ledger', newId: 'x' },
    ] as EditOp[]) assert.match(applyEdits(model, [op]).errors[0] ?? '', /read-only/, op.op);
  });
});

describe('org units declared more than once', () => {
  const source = 'workspace w {\n  org o {\n    domain d\n  }\n}\norg o {\n  pod p\n}\nsystem s {\n  owner o.p\n}\n';

  it('renames every declaration', () => {
    const { model } = edit(source, [{ op: 'rename', element: 'o', newId: 'n' }]);
    has(model, 'n', 'n.d', 'n.p');
    assert.ok(!model.elements.has('o'));
  });

  it('removes every declaration', () => {
    const { model } = edit(source.replace('  owner o.p\n', ''), [{ op: 'removeElement', element: 'o' }]);
    assert.ok(!model.elements.has('o'));
    has(model, 's');
  });
});

describe('every operation', () => {
  it('adds, links, sets, unsets, renames and removes', () => {
    const r = edit('system s {\n  container a\n  flow f {\n  }\n}\nsystem t\n', [
      { op: 'addElement', kind: 'system', id: 'u', title: 'U', description: 'A "u"', properties: { technology: 'Go', lifecycle: 'beta' } },
      { op: 'addRelationship', source: 's.a', target: 't', label: 'calls', async: true, properties: { protocol: 'https' } },
      { op: 'addRelationship', source: 's.a', target: 't', flow: 's.f' },
      { op: 'rename', element: 's', newId: 'shop' },
    ]);
    has(r.model, 'u', 'shop.a', 'shop.f');
    assert.match(r.diff, /\+system u "U" "A \\"u\\""/);
    assert.equal(r.model.relationships.length, 2);
  });

  it('reports what it cannot find', () => {
    const model = load('system s {\n  container a\n}\ns.a -> s\ndecision "d.md"\nsystem t {\n  owner team\n}\nteam team\n', { '/w/x.topo': '' });
    for (const [op, message] of [
      [{ op: 'addElement', parent: 'no', kind: 'system', id: 'x' }, /Unknown parent/],
      [{ op: 'addElement', parent: 's', kind: 'container', id: 'a' }, /already exists/],
      [{ op: 'addElement', kind: 'system', id: 's' }, /already exists/],
      [{ op: 'addRelationship', source: 'no', target: 's' }, /Unknown source/],
      [{ op: 'addRelationship', source: 's', target: 'no' }, /Unknown target/],
      [{ op: 'addRelationship', source: 's', target: 's', flow: 's' }, /Unknown flow/],
      [{ op: 'setProperty', element: 'no', key: 'k', value: 'v' }, /Unknown element/],
      [{ op: 'removeProperty', element: 'no', key: 'k' }, /Unknown element/],
      [{ op: 'removeProperty', element: 's', key: 'k' }, /has no 'k'/],
      [{ op: 'removeElement', element: 'no' }, /Unknown element/],
      [{ op: 'rename', element: 'no', newId: 'x' }, /Unknown element/],
      [{ op: 'rename', element: 'adr-d', newId: 'x' }, /no explicit id/],
    ] as [EditOp, RegExp][]) assert.match(applyEdits(model, [op]).errors[0] ?? '', message, JSON.stringify(op));
  });

  it('warns about references left behind in other files, and adds beside a workspace file', () => {
    const model = load('workspace w {\n  import "a.topo"\n}\ns -> t\n', { '/w/a.topo': 'system s\n', '/w/b.topo': '' });
    model.relationships.length;
    const withT = load('import "a.topo"\ns -> t\nsystem t\n', { '/w/a.topo': 'system s' });
    assert.match(applyEdits(withT, [{ op: 'removeElement', element: 's' }]).errors[0]!, /1 reference\(s\) to 's' remain/);
    assert.equal(applyEdits(model, [{ op: 'addElement', kind: 'system', id: 'z' }]).files['/w/a.topo'], 'system s\n\nsystem z\n');
    const packed = load('person a\nperson b\n\nsystem s\ns -> b\n');
    assert.equal(applyEdits(packed, [{ op: 'addElement', kind: 'person', id: 'c' }]).files[ROOT], 'person a\nperson b\nperson c\n\nsystem s\ns -> b\n', 'people stay together, packed like the others');
    assert.equal(applyEdits(packed, [{ op: 'addRelationship', source: 's', target: 'b', label: 'x' }]).files[ROOT], 'person a\nperson b\n\nsystem s\ns -> b\ns -> b "x"\n', 'a connection goes after the other connections');
    const spaced = load('person a\n\nperson b\n\nsystem s\n');
    assert.equal(applyEdits(spaced, [{ op: 'addElement', kind: 'person', id: 'c' }]).files[ROOT], 'person a\n\nperson b\n\nperson c\n\nsystem s\n');
    const lone = load('person a\n');
    assert.equal(applyEdits(lone, [{ op: 'addElement', kind: 'person', id: 'b' }]).files[ROOT], 'person a\n\nperson b\n', 'a first neighbour is set apart');
    const only = load('workspace w\n');
    assert.equal(applyEdits(only, [{ op: 'addElement', kind: 'system', id: 'z' }]).files[ROOT], 'workspace w\n\nsystem z\n');
  });
});

describe('formatting and conditions keep meaning', () => {
  it('keeps the spaces inside strings of a condition', () => {
    const source = 'view v {\n  include   title  ==  "a  b"\n}\n';
    assert.match(format(parse(source).file), /include title {2}== {2}"a  b"/);
  });

  it('keeps comments inside a list', () => {
    const source = 'system s {\n  tags [\n    a, // first\n    /* second */ b\n  ]\n}\n';
    const once = format(parse(source).file);
    assert.match(once, /\/\/ first/);
    assert.match(once, /\/\* second \*\//);
    assert.equal(format(parse(once).file), once);
    assert.deepEqual(load(once).elements.get('s')!.tags, ['a', 'b']);
  });

  it('treats a quoted word as text, and refuses an unclosed string', () => {
    assert.doesNotThrow(() => parseCondition('"not" in tags'));
    assert.throws(() => parseCondition('title == "abc'), /Unclosed string/);
  });

  it('reports a bad view condition or severity when the workspace loads', () => {
    const codes = (s: string) => load(s).diagnostics.map((d) => d.code);
    assert.deepEqual(codes('view v {\n  type landscape\n  include (\n}\n'), ['invalid-condition']);
    assert.deepEqual(codes('view v {\n  type landscape\n  exclude kind ==\n}\n'), ['invalid-condition']);
    assert.deepEqual(codes('rule r {\n  severity loud\n}\n'), ['invalid-rule']);
  });
});

describe('a rename with other edits in the same batch', () => {
  it('writes the new name in everything the batch adds', () => {
    const { model } = edit('system s {\n  container a {\n    provides api p\n  }\n}\nteam t\nview v {\n  type landscape\n}\n', [
      { op: 'addRelationship', source: 's.a', target: 's.a.p."get"' },
      { op: 'setProperty', element: 's', key: 'owner', value: 't' },
      { op: 'addElement', kind: 'system', id: 'u', properties: { owner: 't' } },
      { op: 'rename', element: 's', newId: 'shop' },
      { op: 'rename', element: 't', newId: 'crew' },
    ]);
    assert.equal(model.elements.get('shop')!.owner, 'crew');
    assert.equal(model.elements.get('u')!.owner, 'crew');
    assert.equal(model.relationships[0]!.target, 'shop.a.p');
  });
});

describe('changing a title or description', () => {
  it('rewrites the words in the header and nothing else', () => {
    const source = '// keep\nsystem s "Old" "Old text" { // note\n  container a\n}\nsystem t\nsystem u "Only title"\n';
    const r = edit(source, [
      { op: 'setTitle', element: 's', title: 'New "quoted"' }, { op: 'setTitle', element: 't', title: 'Added' },
      { op: 'setTitle', element: 'u', description: 'And words' },
    ]);
    assert.equal(r.text, '// keep\nsystem s "New \\"quoted\\"" "Old text" { // note\n  container a\n}\nsystem t "Added"\nsystem u "Only title" "And words"\n');
    assert.equal(r.model.elements.get('s')!.title, 'New "quoted"');
  });

  it('sets both together, and a later change replaces only what it names', () => {
    const r = edit('system s\n', [{ op: 'setTitle', element: 's', title: 'A', description: 'B' }, { op: 'setTitle', element: 's', title: 'C' }]);
    assert.equal(r.text, 'system s "C" "B"\n');
  });

  it('leaves out a title change for something removed in the same batch', () => {
    const r = edit('system s "A"\nsystem t "T"\n', [{ op: 'setTitle', element: 's', title: 'B' }, { op: 'removeElement', element: 's' }]);
    assert.equal(r.text, 'system t "T"\n');
  });

  it('leaves out a title change for something inside what is removed', () => {
    const r = edit('system s {\n  container c "A"\n}\nsystem t "T"\n', [{ op: 'setTitle', element: 's.c', title: 'B' }, { op: 'removeElement', element: 's' }]);
    assert.equal(r.text, 'system t "T"\n');
  });

  it('changes every declaration of an org unit', () => {
    const r = edit('org o "One"\norg o "Two"\n', [{ op: 'setTitle', element: 'o', title: 'Same' }]);
    assert.equal(r.text, 'org o "Same"\norg o "Same"\n');
  });

  it('says what it cannot do', () => {
    const model = load('system s\ndecision "d.md"\nsystem t "T"\n', { '/w/d.md': '# D\n' });
    const error = (op: EditOp) => applyEdits(model, [op]).errors[0];
    assert.match(error({ op: 'setTitle', element: 's' })!, /needs a title or a description/);
    assert.match(error({ op: 'setTitle', element: 's', description: 'x' })!, /title first/);
    assert.match(error({ op: 'setTitle', element: 'adr-d', title: 'x' })!, /no explicit id|decision/);
    assert.match(error({ op: 'setTitle', element: 'nowhere', title: 'x' })!, /Unknown element/);
  });
});

describe('typed connections and neighbourhood diagrams', () => {
  const base = 'system s {\n  container a\n  container b\n}\n';
  const errors = (op: EditOp) => applyEdits(load(base), [op]).errors;

  it('writes the type of a connection on its line, and nothing for the plain kind', () => {
    const { text, model } = edit(base, [
      { op: 'addRelationship', source: 's.a', target: 's.b', label: 'needs', type: 'depends-on' },
      { op: 'addRelationship', source: 's.b', target: 's.a', label: 'calls', type: 'uses' },
    ]);
    assert.match(text, /a -> b "needs" type=depends-on/);
    assert.match(text, /b -> a "calls"\n/);
    assert.equal(model.relationships.find((r) => r.label === 'needs')!.properties.type, 'depends-on');
    assert.match(errors({ op: 'addRelationship', source: 's.a', target: 's.b', type: 'friends' })[0]!, /A connection is uses, depends-on, part-of, owned-by, runs-on/);
  });

  it('writes how far a neighbourhood diagram follows, and refuses nonsense', () => {
    const { text, model } = edit(base, [{ op: 'addView', id: 'near', type: 'neighbourhood', scope: 's.a', direction: 'uses', hops: 3, follow: ['uses', 'part-of'] }, { op: 'addView', id: 'far', type: 'neighbourhood', scope: 's.a', hops: 'all' }]);
    assert.match(text, /view near \{\n  type neighbourhood\n  scope s.a\n  direction uses\n  hops 3\n  follow \[uses, part-of\]\n\}/);
    assert.match(text, /view far \{\n  type neighbourhood\n  scope s.a\n  hops all\n\}/);
    assert.deepEqual([model.elements.get('near')!.view!.hops, model.elements.get('far')!.view!.hops, model.elements.get('near')!.view!.follow], [3, 'all', ['uses', 'part-of']]);
    assert.match(errors({ op: 'addView', id: 'v', type: 'neighbourhood', scope: 's.a', direction: 'up' })[0]!, /uses, used-by or both/);
    assert.match(errors({ op: 'addView', id: 'v', type: 'neighbourhood', scope: 's.a', hops: 0 })[0]!, /whole number from 1/);
    assert.match(errors({ op: 'addView', id: 'v', type: 'neighbourhood', scope: 's.a', follow: [] })[0]!, /Follow lists some of/);
    assert.match(errors({ op: 'addView', id: 'v', type: 'neighbourhood', scope: 's.a', follow: ['x'] })[0]!, /Follow lists some of/);
  });
});
