import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backstageName, fromBackstage, toBackstage } from '../index.js';
import { all, load } from './fixture.js';

const catalog = `
kind: Group
metadata: {name: acme, title: Acme}
spec: {type: organization}
---
kind: Group
metadata: {name: corp}
spec: {type: enterprise}
---
kind: Group
metadata: {name: sales}
spec: {type: department, parent: group:default/acme}
---
kind: Group
metadata: {name: team.a}
spec: {type: squad, parent: sales, profile: {displayName: Team A}}
---
kind: Group
metadata: {name: other}
spec: {type: guild}
---
kind: Group
metadata: {name: sub}
spec: {parent: other}
---
kind: Domain
metadata: {name: lonely}
spec: {}
---
kind: System
metadata: {name: shop, title: Shop, description: The shop}
spec: {owner: group:team.a}
---
kind: System
metadata: {name: bank, tags: [external]}
spec: {owner: nobody}
---
kind: Component
metadata: {name: web, title: Web}
spec: {type: website, system: shop, owner: other, lifecycle: production, consumesApis: [orders, missing], dependsOn: [resource:db, resource:default/jobs, lib, component:ghost]}
---
kind: Component
metadata: {name: lib}
spec: {type: library, system: shop, owner: team.a}
---
kind: Component
metadata: {name: svc}
spec: {type: service, system: shop, providesApis: [orders, feed, grpc]}
---
kind: Component
metadata: {name: part, title: Part}
spec: {system: shop, subcomponentOf: svc}
---
kind: Component
metadata: {name: stray}
spec: {}
---
kind: Resource
metadata: {name: db, title: DB}
spec: {type: database, system: shop}
---
kind: Resource
metadata: {name: jobs}
spec: {type: queue, system: shop}
---
kind: API
metadata: {name: orders, title: Orders}
spec: {type: openapi, definition: {$text: ./o.yaml}}
---
kind: API
metadata: {name: feed}
spec: {type: asyncapi, definition: {$asyncapi: ./f.yaml}}
---
kind: API
metadata: {name: grpc}
spec: {type: grpc, definition: "syntax = 'proto3';"}
---
kind: API
metadata: {name: loose}
spec: {system: shop}
---
kind: User
metadata: {name: u}
spec: {}
---
kind: Widget
metadata: {name: w}
spec: {}
---
just: noise
`;

describe('Backstage import', () => {
  const { topo, notes } = fromBackstage([catalog]);

  it('produces a workspace that loads without errors', () => {
    const model = load(topo, { '/w/o.yaml': 'paths: {}\n', '/w/f.yaml': 'channels: {}\n' });
    assert.deepEqual(model.diagnostics.filter((d) => d.severity === 'error'), [], topo);
    for (const path of ['shop.web', 'shop.lib', 'shop.svc.part', 'shop.db', 'shop.jobs', 'shop.svc.orders', 'shop.svc.feed', 'shop.loose', 'bank', 'acme.sales.team-a']) {
      assert.ok(model.elements.has(path), `${path}\n${topo}`);
    }
  });

  it('keeps relationships and reports what it dropped or guessed', () => {
    assert.match(topo, /shop\.web -> shop\.svc\.orders/);
    assert.match(topo, /shop\.web -> shop\.jobs/);
    assert.match(topo, /shop\.web -> shop\.lib/);
    const items = notes.map((n) => n.item).join('\n');
    for (const item of ['consumesApi missing', 'dependsOn component:ghost', 'component:stray', 'api:grpc', 'system:bank', 'domain:lonely', 'Widget']) assert.ok(items.includes(item), `${item} in ${items}`);
  });

  it('handles an empty catalog', () => {
    assert.match(fromBackstage(['']).topo, /^\/\/ Imported/);
  });
});

describe('Backstage export', () => {
  it('shortens long names without making them clash', () => {
    const a = backstageName('x'.repeat(70) + 'a'), b = backstageName('x'.repeat(70) + 'b');
    assert.equal(a.length, 63);
    assert.notEqual(a, b);
  });

  it('writes entities for a workspace that uses everything', () => {
    const yaml = toBackstage(all(), { namespace: 'ns', includeImported: true }).files['catalog-info.yaml']!;
    assert.match(yaml, /namespace: ns/);
    assert.match(yaml, /kind: API/);
    assert.match(yaml, /providesApis:/);
  });

  it('covers ownerless, untitled and contract-less elements', () => {
    const source = 'enterprise e {\n  org o {\n    domain d "D" {\n      pod p "P" {\n        lead "@l"\n        channel "#c"\n      }\n      role r\n    }\n  }\n}\nsystem s {\n  lifecycle experimental\n  container c {\n    provides events ev\n    component k\n  }\n  website w\n  library l\n  datastore d\n  queue q\n}\nexternal x\ns.c -> s.d\ns.w -> x\ns.w -> s.c.ev\ns.w -> missing\ncontainer loose\n';
    const { files, notes } = toBackstage(load(source));
    assert.match(files['catalog-info.yaml']!, /owner: group:unowned/);
    assert.ok(notes.length);
  });
});

describe('Backstage edge cases', () => {
  it('keeps a component owner that differs from its system', () => {
    const { topo } = fromBackstage([`kind: Group\nmetadata: {name: a}\nspec: {type: team}\n---\nkind: Group\nmetadata: {name: b}\nspec: {type: team}\n---\nkind: System\nmetadata: {name: s}\nspec: {owner: a}\n---\nkind: Component\nmetadata: {name: c}\nspec: {system: s, owner: b}\n---\nkind: Component\nmetadata: {name: k}\nspec: {system: s, subcomponentOf: c}\n`]);
    assert.match(topo, /container c \{\n {4}owner b\n {4}component k\n/);
  });

  it('exports odd ownership, relationships and contracts', () => {
    const model = load('team t\nsystem s {\n  owner t\n  lifecycle retired\n  container c {\n    provides api a {\n      openapi "./o.yaml"\n    }\n    provides events e\n  }\n}\ncontainer loose {\n  provides api orphan\n}\nprovides api toplevel\nschema X\ns.c -> X\ns.c -> s.c.a\nloose -> s.c.a\ns -> s.c\nperson p\ns.c -> p\n', { '/w/o.yaml': 'paths: {}\n' });
    model.relationships.push({ ...model.relationships[0]!, target: '' });
    model.elements.get('s')!.children.push('gone');
    const yaml = toBackstage(model).files['catalog-info.yaml']!;
    assert.match(yaml, /lifecycle: retired/);
    assert.match(yaml, /name: loose/);
    assert.match(yaml, /name: toplevel/);
  });
});
