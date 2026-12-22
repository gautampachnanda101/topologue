import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  applyEdits, check, computeView, format, loadSources, loadWorkspace, parse, parseCondition, evaluate, query,
} from '../index.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const example = join(repo, 'examples/acme-retail');

const topoFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? topoFiles(p) : p.endsWith('.topo') ? [p] : [];
  });

const codes = (ds: { code: string }[]) => ds.map((d) => d.code).sort();

describe('parser', () => {
  it('parses the five statement shapes', () => {
    const { file, diagnostics } = parse(`
import "./x.topo"
system shop "Shop" "desc" {
  owner acme.retail.pod
  container web "Web"
}
shop.web -> shop.api."POST /orders" "calls" { criticality high }
schema Money {
  amount: decimal required
  tags: string[] min=1
}
`);
    assert.deepEqual(diagnostics, []);
    assert.deepEqual(file.statements.map((s) => s.type), ['import', 'element', 'relationship', 'element']);
    const rel = file.statements[2]!;
    assert.equal(rel.type, 'relationship');
    if (rel.type === 'relationship') {
      assert.equal(rel.target.text, 'shop.api."POST /orders"');
      assert.equal(rel.target.segments[2]!.quoted, true);
      assert.equal(rel.label, 'calls');
    }
    const schema = file.statements[3]!;
    if (schema.type === 'element') {
      const f = schema.body!.statements[1]!;
      assert.equal(f.type, 'field');
      if (f.type === 'field') assert.deepEqual([f.fieldType.name, f.fieldType.array, f.named[0]!.name], ['string', true, 'min']);
    }
  });

  it('reports syntax errors and recovers on the next line', () => {
    const { file, diagnostics } = parse('system a {\n  owner = \n  container b "B"\n}\n');
    assert.equal(diagnostics.length, 1);
    assert.equal(diagnostics[0]!.code, 'syntax-error');
    const sys = file.statements[0]!;
    assert.ok(sys.type === 'element' && sys.body!.statements.some((s) => s.type === 'element' && s.id === 'b'));
  });

  it('keeps raw rule expressions and pack:name icons', () => {
    const { file } = parse('rule r "R" {\n  deny relationship where target.kind == datastore and source.domain != target.domain\n}\ncontainer c {\n  icon aws:lambda\n}\n');
    const r = file.statements[0]!;
    assert.ok(r.type === 'element' && r.body!.statements[0]!.type === 'property');
    if (r.type === 'element' && r.body!.statements[0]!.type === 'property') assert.match(r.body!.statements[0]!.raw, /^relationship where target\.kind == datastore/);
    const c = file.statements[1]!;
    if (c.type === 'element' && c.body!.statements[0]!.type === 'property') assert.equal(c.body!.statements[0]!.raw, 'aws:lambda');
  });
});

describe('formatter', () => {
  it('is idempotent and preserves comments on every example file', () => {
    for (const path of [...topoFiles(example), ...topoFiles(join(repo, 'examples/acme-payments'))]) {
      const text = readFileSync(path, 'utf8');
      const once = format(parse(text, path).file);
      const twice = format(parse(once, path).file);
      assert.equal(twice, once, `not idempotent: ${path}`);
      for (const c of text.match(/\/\/.*$/gm) ?? []) assert.ok(once.includes(c.trim()), `comment lost in ${path}: ${c}`);
    }
  });

  it('normalises indentation and spacing', () => {
    const out = format(parse('system   a "A"{\n      container b "B"   // keep me\n\n\n container c\n}').file);
    assert.equal(out, 'system a "A" {\n  container b "B" // keep me\n\n  container c\n}\n');
  });
});

describe('model', () => {
  const model = loadWorkspace(example);

  it('loads the multi-org example with no diagnostics', () => {
    assert.deepEqual(check(model).map((d) => `${d.code}: ${d.message}`), []);
    assert.equal(model.workspace.id, 'acme-retail');
    assert.deepEqual(model.workspace.imports.map((i) => i.alias), ['payments']);
  });

  it('derives ownership pod → domain → org, with inheritance and overrides', () => {
    const orders = model.elements.get('shop.orders')!;
    assert.equal(orders.owner, 'acme.retail.commerce.checkout');
    assert.equal(orders.domain, 'acme.retail.commerce');
    assert.equal(orders.org, 'acme.retail');
    const notif = model.elements.get('shop.notifications')!;
    assert.equal(notif.domain, 'acme.retail.engagement');
    const api = model.elements.get('payments.ledger.payments-service.payments-api')!;
    assert.equal(api.org, 'acme.payments');
    assert.equal(api.readOnly, true);
    assert.equal(api.visibility, 'partner');
  });

  it('reads contracts, flows, placements and decisions', () => {
    assert.ok(model.elements.get('shop.orders.orders-api')!.contract!.members.includes('POST /orders'));
    const steps = model.relationships.filter((r) => r.flow === 'order-placed');
    assert.equal(steps.length, 5);
    assert.equal(steps[1]!.member, 'POST /orders');
    assert.equal(model.placements.find((p) => p.element === 'shop.orders')!.replicas, 3);
    const adr = model.elements.get('adr-0004-use-kafka-for-order-events')!;
    assert.equal(adr.decision!.status, 'accepted');
    assert.deepEqual(adr.decision!.affects, ['shop.orders', 'shop.orders.order-events']);
  });

  const src = (body: string) => ({
    '/w/workspace.topo': 'workspace w {\n  import "./*.topo"\n}\n',
    '/w/org.topo': 'enterprise e {\n  org a {\n    domain d1 {\n      pod p1\n    }\n    domain d2 {\n      pod p2\n    }\n  }\n  org b {\n    domain d3 {\n      pod p3\n    }\n  }\n}\n',
    '/w/main.topo': body,
  });
  const diag = (body: string) => codes(check(loadSources(src(body), '/w/workspace.topo')));

  it('flags visibility violations across orgs and domains', () => {
    const body = `system s1 {\n  owner e.a.d1.p1\n  container c1\n}\nsystem s3 {\n  owner e.b.d3.p3\n  container c3 {\n    provides api x {\n      visibility partner\n    }\n    provides api y\n  }\n  container priv {\n    visibility private\n  }\n}\n`;
    assert.deepEqual(diag(body + 's1.c1 -> s3.c3.x\n'), ['visibility-violation']);
    assert.deepEqual(diag(body + 's1.c1 -> s3.c3.x { agreement "A-1" }\n'), []);
    assert.deepEqual(diag(body + 's1.c1 -> s3.c3.y\n'), ['visibility-violation']);
    assert.deepEqual(diag(body + 's3.c3 -> s3.priv\n'), []);
  });

  it('reports unresolved references with suggestions, duplicates and missing owners', () => {
    const m = loadSources(src('system s {\n  owner e.a.d1.p1\n  container web\n  container web\n}\nsystem t\nt -> s.wbe\n'), '/w/workspace.topo');
    const ds = check(m);
    assert.deepEqual(codes(ds), ['duplicate-id', 'missing-owner', 'unresolved-reference']);
    assert.match(ds.find((d) => d.code === 'unresolved-reference')!.message, /did you mean 's\.web'/);
  });

  it('detects synchronous cycles but not async ones', () => {
    const base = 'system s {\n  owner e.a.d1.p1\n  container a\n  container b\n}\n';
    assert.deepEqual(diag(base + 's.a -> s.b\ns.b -> s.a\n'), ['sync-cycle']);
    assert.deepEqual(diag(base + 's.a -> s.b\ns.b ~> s.a\n'), []);
  });

  it('runs custom rules (deny / require … when … where)', () => {
    const rules = 'rule no-db "No cross-domain DB" {\n  deny relationship where target.kind == datastore and source.domain != target.domain\n}\nrule own "Owned" {\n  require element when kind == system where owner exists\n  severity warning\n}\n';
    const body = 'system s1 {\n  owner e.a.d1.p1\n  container c\n}\nsystem s2 {\n  owner e.a.d2.p2\n  datastore db\n}\ns1.c -> s2.db\n';
    const ds = check(loadSources(src(body + rules), '/w/workspace.topo'));
    assert.deepEqual(codes(ds), ['rule:no-db']);
    const ds2 = check(loadSources(src('system lonely\n' + rules), '/w/workspace.topo'));
    assert.ok(ds2.some((d) => d.code === 'rule:own' && d.severity === 'warning'));
  });
});

describe('conditions and queries', () => {
  it('evaluates paths, short ids, lists and boolean logic', () => {
    const ctx = { kind: 'container', domain: 'acme.retail.commerce', tags: ['pci', 'web'], owner: 'x' };
    assert.ok(evaluate(parseCondition('kind == container and domain == commerce'), ctx));
    assert.ok(evaluate(parseCondition('tags contains pci and not (kind in [datastore, queue])'), ctx));
    assert.ok(!evaluate(parseCondition('lifecycle exists or kind == system'), ctx));
  });
  it('queries the example', () => {
    const m = loadWorkspace(example);
    const r = query(m, 'kind == datastore');
    assert.deepEqual(r.elements.map((e) => e.path).sort(), ['catalogue.search', 'payments.ledger.ledger-db', 'shop.orders-db']);
    const rel = query(m, 'source.org != target.org');
    assert.ok(rel.relationships.every((x) => x.target.startsWith('payments.')));
  });
});

describe('views', () => {
  const m = loadWorkspace(example);
  it('lifts relationships to the visible level in a container view', () => {
    const v = computeView(m, { type: 'container', scope: 'shop' });
    const edges = v.edges.map((e) => `${e.source}${e.async ? '~>' : '->'}${e.target}`);
    assert.ok(edges.includes('shop.web->shop.orders'));
    assert.ok(edges.includes('shop.orders->payments.ledger'));
    assert.ok(edges.includes('shop.web->catalogue'));
  });
  it('orders dynamic views by flow step', () => {
    const v = computeView(m, { type: 'dynamic', scope: 'order-placed' });
    assert.deepEqual(v.edges.map((e) => e.step), [1, 2, 3, 4, 5]);
  });
});

describe('format-preserving edits', () => {
  const m = loadWorkspace(example);
  const shopFile = join(example, 'systems/shop.topo');

  it('adds an element inside a block with minimal changes', () => {
    const r = applyEdits(m, [{ op: 'addElement', parent: 'shop', kind: 'container', id: 'search', title: 'Search', properties: { technology: 'Go' } }]);
    assert.deepEqual(r.errors, []);
    const diffLines = r.diff.split('\n').filter((l) => /^[+-][^+-]/.test(l));
    assert.deepEqual(diffLines, ['+  container search "Search" {', '+    technology "Go"', '+  }']);
    const reparsed = parse(r.files[shopFile]!, shopFile);
    assert.deepEqual(reparsed.diagnostics, []);
  });

  it('sets and replaces properties in place', () => {
    const r = applyEdits(m, [
      { op: 'setProperty', element: 'shop.orders', key: 'technology', value: 'Rust' },
      { op: 'setProperty', element: 'shop.web', key: 'visibility', value: 'public' },
    ]);
    const changed = r.diff.split('\n').filter((l) => /^[+-][^+-]/.test(l));
    assert.deepEqual(changed, ['+    visibility public', '-    technology "Go"', '+    technology "Rust"']);
  });

  it('renames an element and updates every reference across files', () => {
    const r = applyEdits(m, [{ op: 'rename', element: 'shop.orders', newId: 'ordering' }]);
    assert.deepEqual(r.errors, []);
    const after = r.files[shopFile]!;
    assert.ok(!/shop\.orders\b(?!-db)/.test(after.replace(/shop\.orders-db/g, '')), 'old references remain');
    assert.ok(after.includes('container ordering "Orders service"'));
    assert.ok(after.includes('shop.ordering.orders-api."POST /orders"'));
    // the renamed workspace still resolves cleanly
    const files: Record<string, string> = {};
    for (const f of m.files) files[f.file.path] = f.file.text;
    Object.assign(files, r.files);
    const reloaded = loadSources(files, join(example, 'workspace.topo'), { readContracts: false });
    assert.deepEqual(check(reloaded).filter((d) => d.code === 'unresolved-reference'), []);
    assert.ok(reloaded.elements.has('shop.ordering.orders-api'));
  });

  it('refuses to edit imported (read-only) workspaces', () => {
    const r = applyEdits(m, [{ op: 'setProperty', element: 'payments.ledger', key: 'lifecycle', value: 'deprecated' }]);
    assert.equal(Object.keys(r.files).length, 0);
    assert.match(r.errors[0]!, /read-only/);
  });

  it('appends relationships and flow steps', () => {
    const r = applyEdits(m, [
      { op: 'addRelationship', source: 'shop.notifications', target: 'shop.orders.orders-api', label: 'looks up orders' },
      { op: 'addRelationship', source: 'shop.notifications', target: 'customer', label: 'emails', async: true, flow: 'order-placed' },
    ]);
    assert.deepEqual(r.errors, []);
    assert.ok(r.files[shopFile]!.includes('  notifications -> orders.orders-api "looks up orders"\n'), 'inside the box that holds both, with short names');
    assert.ok(r.files[shopFile]!.includes('  shop.notifications ~> customer "emails"\n}'));
  });

  it('writes a connection at the top level when nothing holds both ends, or a file is named', () => {
    const top = applyEdits(m, [{ op: 'addRelationship', source: 'customer', target: 'shop.notifications', label: 'reads' }]);
    assert.deepEqual(top.errors, []);
    assert.ok(top.files[shopFile]!.includes('\ncustomer -> shop.notifications "reads"\n'));
    const named = applyEdits(m, [{ op: 'addRelationship', source: 'shop.notifications', target: 'shop.orders.orders-api', file: shopFile }]);
    assert.ok(named.files[shopFile]!.includes('\nshop.notifications -> shop.orders.orders-api\n'));
    const wide = applyEdits(m, [{ op: 'addRelationship', source: 'shop.notifications', target: 'payments.ledger' }]);
    assert.ok(wide.files[shopFile]!.includes('\nshop.notifications -> payments.ledger\n'), 'nothing holds both, so it is written in full at the top');
  });
});
