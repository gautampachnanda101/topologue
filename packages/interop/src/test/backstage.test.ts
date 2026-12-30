import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backstageName, fromBackstage, toBackstage } from '../index.js';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadWorkspace } from '@topologue/core';
import { parseAllDocuments } from 'yaml';
import { all, load } from './fixture.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
type Entity = { kind: string; metadata: { name: string; namespace?: string }; spec?: Record<string, unknown> };
const entitiesOf = (example: string, options: { includeImported?: boolean } = {}): Entity[] =>
  parseAllDocuments(toBackstage(loadWorkspace(join(repo, 'examples', example)), options).files['catalog-info.yaml']!).map((d) => d.toJS() as Entity);
const ref = (e: Entity) => `${e.kind.toLowerCase()}:${e.metadata.namespace ?? 'default'}/${e.metadata.name}`;
const KIND_OF: Record<string, string> = { system: 'system', domain: 'domain', consumesApis: 'api', providesApis: 'api', owner: 'group', parent: 'group', children: 'group' };
/** Every reference an entity makes, as kind:default/name. */
const refsOf = (e: Entity): string[] => {
  const spec = e.spec ?? {};
  const one = (field: string, value: unknown): string[] => {
    if (typeof value !== 'string') return [];
    if (value.includes(':')) return [value.includes('/') ? value : value.replace(':', ':default/')];
    return [`${KIND_OF[field] ?? 'component'}:default/${value}`];
  };
  const many = (field: string) => ((spec[field] as unknown[] | undefined) ?? []).flatMap((v) => one(field, v));
  return ['owner', 'system', 'domain', 'parent', 'subcomponentOf'].flatMap((f) => one(f, spec[f])).concat(['children', 'consumesApis', 'providesApis', 'dependsOn'].flatMap(many));
};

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

describe('the references in an exported catalog', () => {
  it('all point at an entity in the same file, in a workspace that imports nothing', () => {
    for (const example of ['team-ownership', 'element-kinds', 'acme-payments']) {
      const entities = entitiesOf(example);
      const known = new Set(entities.map(ref));
      const dangling = entities.flatMap((e) => refsOf(e).filter((r) => !known.has(r)).map((r) => `${ref(e)} -> ${r}`));
      assert.deepEqual(dangling, [], example);
    }
  });

  it('name an imported thing as its own workspace does, so registering both workspaces resolves them', () => {
    const own = new Set(entitiesOf('acme-payments').map(ref));
    const retail = entitiesOf('acme-retail');
    const known = new Set([...own, ...retail.map(ref)]);
    const dangling = retail.flatMap((e) => refsOf(e).filter((r) => !known.has(r)).map((r) => `${ref(e)} -> ${r}`));
    assert.deepEqual(dangling, []);
  });
});

describe('the workspace uuid in the Backstage export', () => {
  const withWorkspace = (header: string) => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-uuid-'));
    try {
      writeFileSync(join(dir, 'workspace.topo'), `${header}\nteam core "Core"\nsystem shop "Shop" { owner core }\n`);
      return parseAllDocuments(toBackstage(loadWorkspace(dir)).files['catalog-info.yaml']!).map((d) => d.toJS() as { metadata: { annotations: Record<string, string> } });
    } finally { rmSync(dir, { recursive: true, force: true }); }
  };

  it('puts topologue.dev/workspace on every entity when the workspace has a uuid, so a plugin finds the export however the folder moves', () => {
    const entities = withWorkspace('workspace shop "Shop" {\n  uuid "3F2B8C1E-5D4A-4E6B-9C7D-1A2B3C4D5E6F"\n}');
    assert.ok(entities.length > 0);
    for (const e of entities) assert.equal(e.metadata.annotations['topologue.dev/workspace'], '3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f');
  });

  it('leaves it out when the workspace has none', () => {
    for (const e of withWorkspace('workspace shop "Shop"')) assert.equal('topologue.dev/workspace' in e.metadata.annotations, false);
  });
});
