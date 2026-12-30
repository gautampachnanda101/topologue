import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyEdits, check, checkRules, evaluate, format, loadSources, loadWorkspace, parse, parseCondition, query, type FileSystem } from '../index.js';

const ROOT = '/w/workspace.topo';
const load = (source: string, extra: Record<string, string> = {}) => loadSources({ [ROOT]: source, ...extra }, ROOT);
const codes = (source: string, extra: Record<string, string> = {}) => load(source, extra).diagnostics.filter((d) => d.code !== 'missing-owner').map((d) => d.code);

describe('syntax errors name the problem', () => {
  const cases: [string, string, RegExp?][] = [
    ['/* open', 'unterminated-comment'],
    ['system s "open', 'unterminated-string'],
    ['system s "open\nsystem t', 'unterminated-string'],
    ['%', 'unexpected-character'],
    ['system s {', 'unclosed-block'],
    ['}', 'syntax-error', /Unexpected '}'/],
    ['import "a" b', 'syntax-error', /at end of statement/],
    ['import x form "a"', 'syntax-error', /Expected 'from'/],
    ['import x from', 'syntax-error', /end of file/],
    ['import x 1', 'syntax-error', /found '1'/],
    ['a -> b true', 'syntax-error', /optional label/],
    ['schema S {\n  a: string ,\n}', 'syntax-error', /in field/],
    ['system s {\n  tags [a b]\n}', 'syntax-error', /in list/],
    ['system s {\n  tags [{]\n}', 'syntax-error', /Expected a value/],
    ['a -> 1', 'syntax-error', /Expected a reference/],
    ['= 1', 'syntax-error', /Unexpected '='/],
    ['"text"', 'syntax-error', /Unexpected/],
    ['a.1 -> b', 'syntax-error'],
  ];
  for (const [source, code, message] of cases) {
    it(JSON.stringify(source), () => {
      const found = parse(source).diagnostics.find((d) => d.code === code);
      assert.ok(found, JSON.stringify(parse(source).diagnostics));
      if (message) assert.match(found.message, message);
    });
  }

  it('carries on after a bad line, skipping any block it opened', () => {
    const { file } = parse('= {\n  x\n}\nsystem s {\n  = }\nsystem t\n');
    assert.deepEqual(file.statements.map((s) => (s.type === 'element' ? s.id : s.type)), ['s', 't']);
  });
});

describe('formatting', () => {
  it('writes each value and statement shape, and keeps comments', () => {
    const source = [
      '// top', 'import "a.topo"', 'import pay from "../pay"', '', 'system s "S" "D" criticality=high {', '  // note', '  container c {}', '  container d {} // empty', '  x-on true', '  x-n 1.5',
      '  x-l [a, "b"] flag=false', '  icon aws:lambda', '  run s replicas=2', '  // last', '} // end of s', 'system t // t', 'schema X {', '  a: string[] required max=3', '}',
      's.c ~> t "go" protocol=https {', '  data pii', '}', 'view v {', '  include', '}', '', '/* end', '   of file */', '',
    ].join('\n');
    const once = format(parse(source).file);
    assert.equal(once, source);
    assert.equal(format(parse('system s {\n  a->b\n}').file), 'system s {\n  a -> b\n}\n');
    assert.equal(format(parse('// only\n').file), '// only\n');
    const closing = format(parse('system s {\n  container a\n} // end\n').file);
    assert.equal(format(parse(closing).file), closing);
  });
});

describe('conditions', () => {
  const ctx = { kind: 'system', tags: ['a', 'b'], title: 'Big shop', target: { kind: 'queue' } };
  const truth: [string, boolean][] = [
    ['kind == system', true], ['kind != system', false], ['kind == 1', false], ['not kind == person and (tags contains a or title == x)', true],
    ['kind in [person, system]', true], ['kind in person', false], ['title contains "shop"', true], ['title contains 1', false], ['title exists', true],
    ['owner exists', false], ['owner == team', false], ['title', true], ['true', true], ['false', false], ['target.kind == queue', true], ['source.kind == queue', false],
    ['1 == 1.0', true], ["title == 'Big shop'", true], ['title == "Big \\"shop"', false],
  ];
  it('evaluates', () => {
    for (const [source, expected] of truth) assert.equal(evaluate(parseCondition(source), ctx), expected, source);
  });

  it('rejects what it cannot read', () => {
    for (const source of ['%', '', '(kind', 'kind ==', '== kind', 'kind kind', '[a', 'and']) assert.throws(() => parseCondition(source), source);
  });

  it('runs rules over relationships and elements', () => {
    const model = load([
      'system s {\n  tags [old]\n}', 'system t', 'system u', 's -> t', 's -> t', 's -> u', 's -> nowhere',
      'rule d "No t" {\n  deny relationship when source.id == s where target.id == t\n}',
      'rule q {\n  require relationship where target.id == t\n  severity warning\n}',
      'rule e {\n  require element when kind == system where not tags contains old\n}',
      'rule f {\n  deny element where id == u\n  severity info\n}',
      'rule bad {\n  deny element where (\n}', 'rule w {\n  deny element when ( where id == u\n}',
      'view v {\n  type landscape\n}',
    ].join('\n'));
    const found = checkRules(model).map((d) => `${d.severity} ${d.code} ${d.message}`).sort();
    assert.deepEqual(found, [
      'error invalid-rule Expected token in condition \'(\'', 'error invalid-rule Expected token in condition \'(\'',
      'error rule:d No t: s → t', 'error rule:e e: s', 'info rule:f f: u', 'warning rule:q q: s → u',
    ]);
    assert.ok(check(model).length > found.length);
    assert.deepEqual(query(model, 'id == u').elements.map((e) => e.path), ['u']);
    assert.equal(query(model, 'target.id == t').relationships.length, 2);
    assert.deepEqual(evaluate(parseCondition('kind exists'), {}), false);
  });
});

describe('loading a workspace', () => {
  it('reports problems with files and imports', () => {
    assert.deepEqual(loadSources({}, '/none').diagnostics.map((d) => d.code), ['workspace-not-found']);
    const unreadable: FileSystem = { isDirectory: () => false, resolve: (...p) => p.join('/'), exists: () => true, dirname: () => '/', readdir: () => [], relative: (_, to) => to, readFile: () => { throw new Error('denied'); } };
    assert.deepEqual(loadWorkspace('/x.topo', { fs: unreadable }).diagnostics.map((d) => [d.code, d.message]), [['file-unreadable', 'denied'], ['layout-file', 'topo.layout.json could not be read (denied), so every box is laid out automatically']]);
    assert.deepEqual(codes('import a from "https://x/y"\nimport b from "git+x"\nimport c from "../none"\nimport "none.topo"\n'), ['unsupported-import', 'unsupported-import', 'import-not-found', 'import-empty']);
    assert.deepEqual(codes('import a from "one.topo"\nimport "workspace.topo"\nimport "one.topo"\n', { '/w/one.topo': 'system o\n' }), ['import-empty']);
  });

  it('loads a nested import without listing it as its own', () => {
    const model = load('workspace w {\n  version 2\n  import a from "../a"\n}\n', { '/a/workspace.topo': 'workspace inner {\n  version 9\n}\nimport b from "../b"\n', '/b/workspace.topo': 'system deep\n' });
    assert.deepEqual(model.workspace.imports.map((i) => i.alias), ['a']);
    assert.equal(model.workspace.version, '2');
    assert.ok(model.elements.has('a.b.deep'));
  });

  it('reads the uuid of a workspace, in lower case, and refuses one that is not a UUID', () => {
    const id = '3F2B8C1E-5D4A-4E6B-9C7D-1A2B3C4D5E6F';
    const ok = load(`workspace w {\n  uuid "${id}"\n}\n`);
    assert.equal(ok.workspace.uuid, id.toLowerCase());
    assert.deepEqual(ok.diagnostics.map((d) => d.code), []);
    for (const bad of ['uuid "not-a-uuid"', 'uuid 7', 'uuid', 'uuid "3f2b8c1e5d4a4e6b9c7d1a2b3c4d5e6f"']) {
      const model = load(`workspace w {\n  ${bad}\n}\n`);
      assert.deepEqual(model.diagnostics.map((d) => d.code), ['invalid-workspace-uuid'], bad);
      assert.equal(model.workspace.uuid, undefined, bad);
    }
    assert.equal(load('workspace w\n').workspace.uuid, undefined);
    // Only the workspace that is opened names the workspace. An imported one has its own.
    const nested = load('workspace w {\n  import a from "../a"\n}\n', { '/a/workspace.topo': `workspace inner {\n  uuid "${id}"\n}\nsystem deep\n` });
    assert.equal(nested.workspace.uuid, undefined);
  });

  it('adds the element kinds a workspace declares', () => {
    const model = load('workspace w {\n  vocabulary {\n    element gateway group=software exports=backstage:Component\n    element guild\n    element "x"\n    other y\n  }\n}\ngateway g\nguild h\n');
    assert.equal(model.elements.get('g')!.group, 'software');
    assert.equal(model.elements.get('h')!.group, 'software');
    assert.ok(load('vocabulary {\n  element widget\n}\nwidget w\n').elements.has('w'));
    assert.deepEqual(codes('vocabulary\n'), []);
  });

  it('warns or fails on misused statements', () => {
    assert.deepEqual(codes('version 1\nfoo 1\n'), ['property-outside-element']);
    assert.deepEqual(codes('a: string\n'), ['field-outside-schema']);
    assert.deepEqual(codes('system s {\n  colour red\n  x-mine 1\n  icons a\n}\n'), ['unknown-property']);
    assert.deepEqual(codes('system s {\n  owner "x"\n}\n'), ['invalid-owner']);
    assert.deepEqual(codes('cluster c {\n  run "x"\n}\n'), ['invalid-run']);
    assert.deepEqual(codes('provides system s\n'), ['provides-non-contract']);
    assert.deepEqual(codes('system s\nsystem s\n'), ['duplicate-id']);
    assert.deepEqual(codes('rule r {\n  deny everything\n}\n'), ['invalid-rule']);
    assert.deepEqual(codes('system s {\n  visibility secret\n}\n'), ['invalid-visibility']);
    assert.deepEqual(codes('sytem -> x\nsystem system\n'), ['unresolved-reference', 'unresolved-reference']);
  });

  it('leaves keys that only mean something elsewhere as plain properties', () => {
    const model = load('system s {\n  deny a\n  severity high\n  include b\n  type c\n  scope d\n  version 3\n}\ndecision "d.md" {\n  affects [s, "x"]\n}\nrule r {\n  severity warning\n  deny element where id == s\n}\nview v {\n  type landscape\n  scope 1\n  preset p\n}\ncluster k {\n  run s replicas="two"\n}\n', { '/w/d.md': '# T\n\n## Status\n\nAccepted\n' });
    assert.deepEqual(model.elements.get('s')!.properties.severity, ['high']);
    assert.equal(model.elements.get('adr-d')!.title, 'T');
    assert.equal(model.elements.get('adr-d')!.decision!.status, 'Accepted');
    assert.equal(model.elements.get('r')!.rule!.severity, 'warning');
    assert.equal(model.placements[0]!.replicas, undefined);
  });

  it('reads decision files, with or without front matter', () => {
    const model = load('system s\ndecision "full.md" {\n  affects s\n}\ndecision "bare.md"\ndecision "gone.md"\n', { '/w/full.md': '---\nstatus: "Proposed"\ndate: 2026-01-01\ntitle: Full\n---\n', '/w/bare.md': 'no heading' });
    assert.deepEqual([model.elements.get('adr-full')!.title, model.elements.get('adr-full')!.decision!.status], ['Full', 'Proposed']);
    assert.equal(model.elements.get('adr-bare')!.title, undefined);
    assert.deepEqual(model.diagnostics.filter((d) => d.code === 'missing-decision-file').length, 1);
  });

  it('keeps named values and multi-value properties', () => {
    const model = load('system s team=core {\n  x-a 1 true "b" [c, 2] k=v\n  -> \n}\nsystem t\ns -> t {\n  async true\n  data [a]\n  x-many 1 2\n}\n');
    assert.deepEqual(model.elements.get('s')!.properties.team, ['core']);
    assert.deepEqual(model.elements.get('s')!.properties['x-a.k'], ['v']);
    assert.equal(model.relationships[0]!.async, true);
    assert.deepEqual(model.relationships[0]!.properties['x-many'], [1, 2]);
  });

  it('checks contract members, visibility and cycles', () => {
    const api = 'paths:\n  /a:\n    get:\n      operationId: getA\n';
    assert.deepEqual(codes('system s {\n  container c {\n    provides api a {\n      openapi "a.yaml"\n    }\n  }\n}\nsystem t\nt -> s.c.a."nope"\nt -> s.c.a."getA"\n', { '/w/a.yaml': api }), ['unknown-contract-member']);
    const org = (visibility: string, extra = '') => `org a {\n  domain d {\n    pod p\n  }\n  domain e {\n    pod r\n  }\n}\norg b {\n  pod q\n}\nsystem s {\n  owner a.d.p\n}\nsystem t {\n  owner b.q\n  visibility ${visibility}\n}\nsystem u {\n  owner a.e.r\n  visibility private\n}\nsystem free\ns -> t ${extra}\ns -> t\n`;
    assert.deepEqual(codes(org('public')), []);
    assert.deepEqual(codes(org('partner')), ['visibility-violation']);
    assert.deepEqual(codes(org('partner', 'agreement="x"')), []);
    assert.deepEqual(codes(org('internal')), ['visibility-violation']);
    assert.deepEqual(codes(org('private')), ['visibility-violation']);
    assert.deepEqual(codes(`${org('public')}s -> u\nfree -> u\n`), ['visibility-violation']);
    assert.deepEqual(codes('system a\nsystem b\nsystem c\na -> b\nb -> c\nc -> a\nb -> b\na ~> c\n'), ['sync-cycle']);
  });
});

describe('editing around the edges', () => {
  it('adds to a file that has no final newline, and finds elements nested in a workspace block', () => {
    const model = load('workspace w {\n  system s {\n    container a\n  }\n}');
    const { files, errors } = applyEdits(model, [{ op: 'addElement', kind: 'system', id: 't', file: ROOT }, { op: 'setProperty', element: 's.a', key: 'technology', value: 'Go' }]);
    assert.deepEqual(errors, []);
    assert.equal(files[ROOT], 'workspace w {\n  system s {\n    container a {\n      technology "Go"\n    }\n  }\n}\n\nsystem t\n');
  });

  it('refuses bad names on relationships and imported flows, and skips additions to what it removes', () => {
    const model = load('import pay from "../pay"\nsystem s {\n  container a\n}\n', { '/pay/workspace.topo': 'system ledger {\n  visibility public\n  flow f {\n  }\n}\n' });
    assert.match(applyEdits(model, [{ op: 'addRelationship', source: 's', target: 's.a', properties: { 'a b': '1' } }]).errors[0]!, /property name/);
    assert.match(applyEdits(model, [{ op: 'addRelationship', source: 's', target: 's.a', flow: 'pay.ledger.f' }]).errors[0]!, /read-only/);
    const gone = applyEdits(model, [{ op: 'setProperty', element: 's.a', key: 'technology', value: 'Go' }, { op: 'removeElement', element: 's' }]);
    assert.equal(gone.files[ROOT], 'import pay from "../pay"\n');
  });
});

describe('unusual but legal input', () => {
  it('lexes a lone minus and negative numbers', () => {
    assert.equal(parse('-').diagnostics.some((d) => d.code === 'unexpected-character'), true);
    assert.equal(format(parse('system s {\n  x-n -2\n}\n').file), 'system s {\n  x-n -2\n}\n');
  });

  it('keeps a property that has a block', () => {
    const source = 'system s {\n  x-meta {\n    a 1\n  }\n}\n';
    assert.equal(format(parse(source).file), source);
  });

  it('copes with values of the wrong shape', () => {
    assert.deepEqual(codes('rule r {\n  severity [error]\n}\n'), ['invalid-rule']);
    assert.deepEqual(codes('view v {\n  type "landscape"\n}\n'), []);
    assert.deepEqual(codes('view v {\n  type 1\n}\n'), ['invalid-view-type', 'view-without-scope']);
    assert.deepEqual(codes('view v {\n  type true\n}\n'), ['invalid-view-type', 'view-without-scope']);
    assert.deepEqual(codes('view v {\n  type container\n  scope ghost\n}\n'), ['unresolved-reference']);
    const model = load('workspace w {\n  version\n}\nsystem s\nsystem t\ns -> t {\n  data\n}\n');
    assert.equal(model.workspace.version, '');
    assert.deepEqual(model.relationships[0]!.properties.data, []);
  });

  it('runs a rule only where its filter matches', () => {
    const model = load('system s\nsystem t\ns -> t\nt -> s\nrule r {\n  deny relationship when source.id == s where target.id exists\n}\n');
    assert.deepEqual(checkRules(model).map((d) => d.message), ['r: s → t']);
  });

  it('edits an empty file, and renames an org unit among other statements', () => {
    assert.equal(applyEdits(load(''), [{ op: 'addElement', kind: 'system', id: 's' }]).files[ROOT], 'system s\n');
    const model = load('workspace w\nimport "none*.topo"\norg o\nsystem s\nsystem t\ns -> t\n');
    assert.equal(applyEdits(model, [{ op: 'rename', element: 'o', newId: 'p' }]).files[ROOT], 'workspace w\nimport "none*.topo"\norg p\nsystem s\nsystem t\ns -> t\n');
  });
});

describe('comments in the middle of a statement', () => {
  it('are accepted and kept above the statement when formatted', () => {
    const source = 'system s {\n  container a\n}\nsystem t\ns.a -> /* to t */ t "go" /* really */\nsystem u /* inline */ "U" {\n  tags [a /* in list */]\n}\n';
    const { file, diagnostics } = parse(source);
    assert.deepEqual(diagnostics, []);
    const once = format(file);
    for (const c of ['/* to t */', '/* really */', '/* inline */', '/* in list */']) assert.ok(once.includes(c), c);
    assert.ok(once.indexOf('/* to t */') < once.indexOf('s.a -> t'));
    assert.equal(format(parse(once).file), once);
    assert.equal(load(source).relationships[0]!.label, 'go');
  });
});

describe('values with several colons', () => {
  it('reads a vocabulary export such as backstage:Resource:ml-model', () => {
    const model = load('workspace w {\n  vocabulary {\n    element ml-model group=software exports=backstage:Resource:ml-model\n  }\n}\nml-model m\n');
    assert.deepEqual(model.diagnostics.filter((d) => d.severity === 'error'), []);
    assert.equal(model.elements.get('m')!.kind, 'ml-model');
    assert.equal(format(parse('system s {\n  icon aws:lambda:x\n}\n').file), 'system s {\n  icon aws:lambda:x\n}\n');
  });
});

describe('flow steps', () => {
  it('are illustrations, not dependencies, so rules and visibility checks leave them alone', () => {
    const source = (flowFirst: boolean) => {
      const orgs = 'org a {\n  pod p\n}\norg b {\n  pod q\n}\nsystem s {\n  owner a.p\n}\nsystem t {\n  owner b.q\n  visibility partner\n}\n';
      const flow = 'flow f {\n  s -> t "go"\n}\n';
      const dependency = 's -> t {\n  agreement "A-1"\n}\n';
      const rule = 'rule need "Needs an agreement" {\n  require relationship where agreement exists\n}\n';
      return orgs + (flowFirst ? flow + dependency : dependency + flow) + rule;
    };
    for (const flowFirst of [true, false]) {
      const model = load(source(flowFirst));
      assert.deepEqual(check(model).filter((d) => d.severity === 'error').map((d) => d.code), [], `flow first: ${flowFirst}`);
    }
  });
});
