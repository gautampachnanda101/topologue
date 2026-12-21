import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { apiCatalogue, apiReference, decisionLog, eventCatalogue, layerView, levels, ruleCatalogue, teamTopology } from '../graph.js';
import { exportModel } from '../index.js';
import { accent, nesting } from '../scene.js';
import { load } from './fixture.js';

const openapi = `openapi: 3.1.0
info: { title: Orders, version: 2.0.0 }
paths:
  /orders:
    get:
      operationId: listOrders
      summary: List the orders of the signed-in customer, newest first
      responses:
        "200":
          description: OK
          content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Order' } } } }
    post:
      requestBody: { content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } } }
      responses:
        "201": { description: Created, content: { application/json: { schema: { $ref: '#/components/schemas/Order' } } } }
        "422": {}
    parameters: []
  /health:
    get: {}
components:
  schemas:
    Order: { properties: { id: { type: string } } }
`;
const many = `openapi: 3.0.0
paths:
${Array.from({ length: 16 }, (_, i) => `  /p${i}: { get: { responses: { "200": { description: ok } } } }`).join('\n')}
`;
const events = `asyncapi: 3.0.0
channels:
  created: { address: order.created, messages: { Created: { payload: { properties: { orderId: { type: string } } } } } }
operations:
  publishCreated: { action: send, channel: { $ref: '#/channels/created' } }
`;
const source = `system shop {
  container orders {
    provides api orders-api { openapi "./orders.yaml" }
    provides api admin-api { openapi "./many.yaml" }
    provides events order-events { asyncapi "./events.yaml" }
  }
  container web
  datastore orders-db "Orders DB"
  container big { provides api big-api { openapi "./many.yaml" } }
  container lonely
  datastore audit-db
  container reader
}
shop.orders -> shop.orders-db "stores"
shop.web -> shop.orders.orders-api."POST /orders" "places an order"
shop.reader -> shop.orders.orders-api "reads"
shop.reader -> shop.orders.admin-api
shop.reader ~> shop.orders.order-events "reads"
rule orders-have-owner "Orders need an owner" {
  require element when kind == container where owner exists
  severity warning
}
rule no-web-to-db "The web never calls a database" {
  deny relationship where target.kind == datastore
  severity error
}
rule bare {
  deny element where kind == nothing
  severity info
}
rule fine "Always fine" {
  deny element where kind == nothing
  severity info
}
`;
const files = { '/w/orders.yaml': openapi, '/w/many.yaml': many, '/w/events.yaml': events };

describe('the API reference, as Swagger UI lists it', () => {
  const model = load(source, files);

  it('reads each operation with its summary, what it takes and what it answers', () => {
    const ops = model.elements.get('shop.orders.orders-api')!.contract!.operations;
    assert.deepEqual(ops.map((o) => `${o.method} ${o.path}`), ['GET /orders', 'POST /orders', 'GET /health']);
    assert.equal(ops[0]!.operationId, 'listOrders');
    assert.equal(ops[0]!.summary, 'List the orders of the signed-in customer, newest first');
    assert.deepEqual(ops[0]!.responses, [{ status: '200', description: 'OK', schema: 'Order', type: 'application/json' }]);
    assert.equal(ops[1]!.request, 'Order');
    assert.deepEqual(ops[1]!.responses, [{ status: '201', description: 'Created', schema: 'Order', type: 'application/json' }, { status: '422' }]);
    assert.deepEqual(ops[2], { method: 'GET', path: '/health', tags: [], deprecated: false, parameters: [], responses: [] });
  });

  it('draws a box per operation, coloured by method, inside a boundary for the API', () => {
    const g = apiReference(model)!;
    const post = g.nodes.find((n) => n.label === 'POST /orders')!;
    assert.equal(post.kind, 'post');
    assert.equal(post.chain![0]!.label, 'Orders', 'named after the title in the file');
    assert.deepEqual(post.rows, ['in: Order', '201 Created > Order', '422']);
    const list = g.nodes.find((n) => n.label === 'GET /orders')!;
    assert.deepEqual(list.rows, ['List the orders of the', 'signed-in customer, newest', 'first', '200 OK > Order']);
    assert.notEqual(accent('get'), accent('post'));
    assert.notEqual(accent('delete'), accent('put'));
    assert.equal(nesting(g), 0);
  });

  it('is a view of its own in the page and in SVG, and not when there is no operation', () => {
    assert.ok(exportModel(model, 'svg').files['api-reference.svg']!.includes('POST /orders'));
    assert.equal(apiReference(load('system s { container c }')), undefined);
    assert.equal(exportModel(load('system s { container c }'), 'svg').files['api-reference.svg'], undefined);
  });
});

describe('the API catalogue', () => {
  const model = load(source, files);
  const g = apiCatalogue(model)!;
  const name = (id: string) => g.nodes.find((n) => n.id === id)!.label;
  const edges = g.edges.map((e) => `${name(e.from)} > ${name(e.to)}: ${e.label}`);

  it('joins callers to the API, the API to the container that serves it, and that to its datastore', () => {
    assert.ok(edges.includes('web > Orders: POST /orders'));
    assert.ok(edges.includes('Orders > orders: served by'));
    assert.ok(edges.some((e) => e.endsWith(': stores in')));
    assert.ok(edges.includes('reader > Orders: reads'));
    assert.ok(edges.includes('reader > admin-api: calls'), 'a call with no member or label says calls');
    assert.equal(edges.filter((e) => e.endsWith(': stores in')).length, 1, 'two APIs of one container share its datastore');
  });

  it('lists the operations in the box and counts the ones it cannot fit', () => {
    const api = g.nodes.find((n) => n.label === 'Orders')!;
    assert.deepEqual(api.rows, ['GET /orders > 200', 'POST /orders > 201,422', 'GET /health']);
    assert.equal(api.technology, '3 operations · v2.0.0');
    const big = g.nodes.find((n) => n.label === 'big-api')!;
    assert.equal(big.rows!.length, 15);
    assert.equal(big.rows![14], '… and 2 more');
    assert.equal(big.technology, '16 operations');
    const one = apiCatalogue(load('system s { container c { provides api a { openapi "./one.yaml" } } }', { '/w/one.yaml': 'paths: { /x: { get: {} } }' }))!;
    assert.equal(one.nodes[0]!.technology, '1 operation');
    assert.equal(apiCatalogue(load('system s { container c }')), undefined);
    const solo = apiCatalogue(load('api solo { openapi "./one.yaml" }', { '/w/one.yaml': 'paths: { /x: { get: {} } }' }))!;
    assert.deepEqual([solo.nodes.map((n) => n.label), solo.edges], [['solo'], []], 'an API with no container has nothing to be served by');
  });

  it('lets a selection follow the connectors all the way', () => {
    const api2 = g.nodes.find((n) => n.label === 'Orders')!;
    assert.deepEqual(api2.sections, [{ title: 'Operations (choose one to open it)', lines: ['GET /orders — List the orders of the signed-in customer, newest first', 'POST /orders', 'GET /health'], targets: ['shop.orders.orders-api|GET /orders', 'shop.orders.orders-api|POST /orders', 'shop.orders.orders-api|GET /health'] }]);
    assert.equal(g.lineage, true);
    assert.match(exportModel(model, 'html').files['architecture.html']!, /data-lineage="1"/);
  });
});

describe('where an event comes from', () => {
  it('joins the datastore behind the publisher to it, and the publisher to the event and to those who read it', () => {
    const g = eventCatalogue(load(source, files))!;
    const name = (id: string) => g.nodes.find((n) => n.id === id)!.label;
    const edges = g.edges.map((e) => `${name(e.from)} > ${name(e.to)}: ${e.label}`);
    assert.ok(edges.includes('Orders DB > orders: data from'));
    assert.ok(edges.includes('orders > Created: publishes'));
    assert.ok(edges.includes('Created > reader: consumes'));
    assert.equal(g.lineage, true);
  });
});

describe('the rules, drawn', () => {
  const model = load(source, files);
  const g = ruleCatalogue(model)!;

  it('shows each rule with what it says and how many things break it', () => {
    const rule = g.nodes.find((n) => n.label === 'orders-have-owner')!;
    assert.equal(rule.kind, 'rule');
    assert.equal(rule.technology, 'warning · require element');
    assert.deepEqual(rule.rows!.slice(0, 2), ['Orders need an owner', '']);
    assert.ok(rule.rows!.some((r) => r.startsWith('when kind')));
    assert.match(rule.rows![rule.rows!.length - 1]!, /breaking it$/);
    assert.equal(g.nodes.find((n) => n.label === 'fine')!.rows!.at(-1), 'nothing breaks it');
    assert.equal(g.nodes.find((n) => n.label === 'no-web-to-db')!.technology, 'error · deny link');
  });

  it('joins a rule to each element that breaks it, once', () => {
    const name = (id: string) => g.nodes.find((n) => n.id === id)!.label;
    const broken = g.edges.map((e) => `${name(e.from)} > ${name(e.to)}`);
    assert.ok(broken.includes('no-web-to-db > orders'), broken.join(', '));
    assert.ok(broken.includes('no-web-to-db > Orders DB'));
    assert.equal(new Set(broken).size, broken.length);
  });

  it('is left out when there are no rules, and appears in exports when there are', () => {
    assert.equal(ruleCatalogue(load('system s { container c }')), undefined);
    assert.ok(exportModel(model, 'svg').files['rule-catalogue.svg']!.includes('no-web-to-db'));
  });
});

describe('the team topology, drawn', () => {
  const source = `
enterprise e "E" {
  org o "O" {
    team stream "Stream team" { tags [stream-aligned] }
    team plat "Platform team" { tags [platform] }
    team coach "Coaches" { tags [enabling] }
    team odd "Untyped team"
  }
}
system shop "Shop" { owner e.o.stream container web }
system infra "Infra" { owner e.o.plat }
system bare { owner e.o.plat }
system lone "Nobody's" { }
e.o.stream -> e.o.plat "x-as-a-service"
e.o.coach -> e.o.stream "facilitating"
e.o.stream -> e.o.odd "collaboration"
e.o.coach -> e.o.plat
shop.web -> infra "deploys on"
`;
  const model = load(source);
  const g = teamTopology(model)!;

  it('draws a box for each team, saying what kind of team it is and what it owns', () => {
    assert.deepEqual(g.nodes.map((n) => n.label), ['Stream team', 'Coaches', 'Platform team', 'Untyped team']);
    const by = (label: string) => g.nodes.find((n) => n.label === label)!;
    assert.equal(by('Stream team').technology, 'stream-aligned');
    assert.equal(by('Platform team').technology, 'platform');
    assert.equal(by('Coaches').technology, 'enabling');
    assert.equal(by('Untyped team').technology, 'team');
    assert.deepEqual(by('Stream team').rows, ['Owns', 'Shop']);
    assert.deepEqual(by('Platform team').rows, ['Owns', 'Infra', 'bare']);
    assert.equal(by('Coaches').rows, undefined);
  });

  it('colours each kind of team and lists stream-aligned teams first and platform teams last', () => {
    const by = (label: string) => g.nodes.find((n) => n.label === label)!;
    assert.deepEqual(['Stream team', 'Coaches', 'Platform team'].map((l) => by(l).tint), ['#fff1b0', '#e4d8f5', '#cfe3f7']);
    assert.equal(by('Untyped team').tint, undefined);
  });

  it('draws collaboration heavy, facilitating dotted and x-as-a-service plain', () => {
    assert.deepEqual(g.edges.map((e) => e.style), [undefined, 'dotted', 'heavy', undefined]);
  });

  it('shows the colours and line styles in the svg, png and pdf', () => {
    const svg = exportModel(model, 'svg').files['team-topology.svg']!;
    assert.match(svg, /<g class="node tinted"[^>]*><title>Stream team[^]*?<rect [^>]*style="fill:#fff1b0"/);
    assert.match(svg, /stroke-dasharray="2 5"/);
    assert.match(svg, /style="stroke-width:4"/);
    assert.doesNotMatch(exportModel(load('system s { container c }'), 'svg').files['s.svg'] ?? '', /tinted/);
    const pdf = Buffer.from(exportModel(model, 'pdf').binary!['architecture.pdf']!).toString('latin1');
    assert.match(pdf, /1.000 0.945 0.690 rg/);
    assert.match(pdf, /\[2 5\] 0 d/);
    assert.match(pdf, /4 w/);
    const png = exportModel(model, 'png').binary!['team-topology.png']!;
    assert.ok(png.length > 100);
  });

  it('joins teams by how they work together, and only teams', () => {
    const name = (id: string) => g.nodes.find((n) => n.id === id)!.label;
    const edges = g.edges.map((e) => `${name(e.from)} > ${name(e.to)}: ${e.label}`);
    assert.deepEqual(edges, ['Stream team > Platform team: x-as-a-service', 'Coaches > Stream team: facilitating', 'Stream team > Untyped team: collaboration', 'Coaches > Platform team: works with']);
  });

  it('is left out when there are no teams, and is one of the exported views when there are', () => {
    assert.equal(teamTopology(load('system s { container c }')), undefined);
    assert.ok(exportModel(model, 'svg').files['team-topology.svg']!.includes('Platform team'));
  });
});

describe('boundaries inside one another', () => {
  const model = load(`system s { container c
 container d }
deployment prod "Prod" {
  region r1 "North" {
    zone z1 "Zone A" {
      cluster k1 "Main" { run s.c }
    }
  }
  region r2 "South" {
    run s.c
    zone z2 "Zone B" { run s.d }
  }
}
`);

  it('give every level a clickable boundary of its own, with room around the boxes', () => {
    const svg = exportModel(model, 'svg').files['prod.svg']!;
    for (const path of ['prod.r1', 'prod.r1.z1', 'prod.r1.z1.k1', 'prod.r2', 'prod.r2.z2']) assert.match(svg, new RegExp(`class="boundary" data-path="${path.replace(/\./g, '\\.')}"`));
    const html = exportModel(model, 'html').files['architecture.html']!;
    assert.match(html, /<g class="boundary" data-path="prod\.r1\.z1" tabindex="0" role="button" aria-label="Zone A">/);
    const groups = [...svg.matchAll(/class="boundary" data-path="([^"]+)"><title>[^<]*<\/title><rect x="(-?[\d.]+)" y="(-?[\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)]
      .map((m) => ({ path: m[1]!, x: +m[2]!, y: +m[3]!, w: +m[4]!, h: +m[5]! }));
    const by = (p: string) => groups.find((g) => g.path === p)!;
    const inside = (a: typeof groups[number], b: typeof groups[number]) => a.x > b.x && a.y > b.y && a.x + a.w < b.x + b.w && a.y + a.h < b.y + b.h;
    assert.ok(inside(by('prod.r1.z1'), by('prod.r1')) && inside(by('prod.r1.z1.k1'), by('prod.r1.z1')));
    assert.ok(groups.every((g) => g.x >= 0 && g.y >= 0), 'nothing is drawn off the left or top of the picture');
    const size = svg.match(/<svg[^>]* width="(\d+)" height="(\d+)"/)!;
    assert.ok(groups.every((g) => g.x + g.w <= +size[1]! && g.y + g.h <= +size[2]!), 'nothing is drawn off the right or bottom');
  });
});

describe('the decisions, drawn', () => {
  const adr = '---\nstatus: accepted\ndate: 2026-03-14\ndeciders: ["@alice", "@eve"]\n---\n# Use Kafka for order events\n\n## Context\nReplay.\n\n## Decision\nPublish order events to Kafka topics.\n\nMore.\n';
  const source = `system shop {
  container orders
  container web
}
decision "./adr/0004-kafka.md" { affects [shop.orders, shop.web] }
decision "./adr/0005-plain.md" { affects [shop.orders] }
decision "./adr/0006-missing.md"
decision "./adr/notes.md"
`;
  const model = load(source, { '/w/adr/0004-kafka.md': adr, '/w/adr/0005-plain.md': '# Plain\n' });

  it('reads who decided and what was decided', () => {
    const d = model.elements.get('adr-0004-kafka')!.decision!;
    assert.deepEqual(d.deciders, ['@alice', '@eve']);
    assert.equal(d.summary, 'Publish order events to Kafka topics.');
    assert.deepEqual(model.elements.get('adr-0005-plain')!.decision!.deciders, []);
    assert.equal(model.elements.get('adr-0005-plain')!.decision!.summary, undefined);
  });

  it('draws a box per decision, joined to what it affects, and says when the record is missing', () => {
    const g = decisionLog(model)!;
    const kafka = g.nodes.find((n) => n.label === 'ADR 0004')!;
    assert.equal(kafka.technology, 'accepted · 2026-03-14');
    assert.deepEqual(kafka.rows, ['Use Kafka for order events', '', 'Publish order events to', 'Kafka topics.', 'by @alice, @eve']);
    assert.equal(g.nodes.find((n) => n.label === 'ADR 0005')!.technology, '');
    assert.equal(g.nodes.find((n) => n.label === 'ADR 0006')!.technology, 'record not found');
    assert.ok(g.nodes.some((n) => n.label === 'adr-notes'), 'a record without a number keeps its name');
    const name = (id: string) => g.nodes.find((n) => n.id === id)!.label;
    const edges = g.edges.map((e) => `${name(e.from)} > ${name(e.to)}`);
    assert.deepEqual(edges, ['ADR 0004 > orders', 'ADR 0004 > web', 'ADR 0005 > orders']);
    assert.equal(g.lineage, true);
    assert.ok(exportModel(model, 'svg').files['decision-log.svg']!.includes('ADR 0004'));
    assert.equal(decisionLog(load('system s')), undefined);
    assert.equal(accent('decision') !== accent('post'), true);
  });
});

describe('what the panel on the right says about an operation', () => {
  const spec = `openapi: 3.0.0
paths:
  /pets/{id}:
    parameters:
      - { name: id, in: path, required: true, schema: { type: string, format: uuid } }
    put:
      operationId: updatePet
      summary: Update a pet
      description: Replaces the pet.
      tags: [pets, admin]
      deprecated: true
      parameters:
        - { $ref: '#/components/parameters/Trace' }
        - { name: dry, in: query, description: Do not save, schema: { type: boolean } }
        - { name: legacy, in: header, type: string }
        - {}
      requestBody:
        content:
          application/json: { schema: { $ref: '#/components/schemas/Pet' } }
      responses:
        "200": { description: Saved, content: { application/json: { schema: { $ref: '#/components/schemas/Pet' } } } }
        "404": { description: Gone, content: { application/json: { schema: { $ref: '#/components/schemas/Missing' } } } }
    get:
      responses:
        "200": { description: List, content: { application/json: { schema: { type: array, items: { $ref: '#/components/schemas/Pet' } } } } }
components:
  parameters:
    Trace: { name: X-Trace, in: header, schema: { type: string } }
  schemas:
    Pet:
      required: [name]
      properties:
        name: { type: string }
        tags: { type: array, items: { type: string } }
`;
  const model = load('system s { container c { provides api pets { openapi "./pets.yaml" } } }', { '/w/pets.yaml': spec });
  const [put, get] = model.elements.get('s.c.pets')!.contract!.operations;

  it('reads parameters from the path, the operation and shared definitions, with tags and the deprecated mark', () => {
    assert.deepEqual(put!.parameters.map((p) => [p.name, p.in, p.type, p.required, p.description]), [
      ['id', 'path', 'uuid', true, undefined], ['X-Trace', 'header', 'string', false, undefined], ['dry', 'query', 'boolean', false, 'Do not save'], ['legacy', 'header', 'string', false, undefined], ['', 'query', 'string', false, undefined],
    ]);
    assert.deepEqual([put!.tags, put!.deprecated, put!.description, put!.requestType], [['pets', 'admin'], true, 'Replaces the pet.', 'application/json']);
    assert.deepEqual([get!.tags, get!.deprecated, get!.parameters.length], [[], false, 1]);
    assert.equal(put!.responses[0]!.type, 'application/json');
  });

  it('lists summary, parameters, request body, responses and the schemas they use', () => {
    const node = apiReference(model)!.nodes.find((n) => n.label === 'PUT /pets/{id}')!;
    const by = Object.fromEntries(node.sections!.map((s) => [s.title, s.lines]));
    assert.deepEqual(by.Summary, ['Update a pet', 'Replaces the pet.']);
    assert.deepEqual(by.Operation, ['operationId: updatePet', 'tags: pets, admin', 'deprecated']);
    assert.deepEqual(by.Parameters, ['id (path) uuid *', 'X-Trace (header) string', 'dry (query) boolean: Do not save', 'legacy (header) string', '(query) string']);
    assert.deepEqual(by['Request body'], ['application/json Pet', 'name: string *', 'tags: string[]']);
    assert.deepEqual(by.Responses, ['200 Saved (application/json Pet)', '404 Gone (application/json Missing)']);
    assert.deepEqual(by['Response schema Pet'], ['name: string *', 'tags: string[]']);
    assert.deepEqual(by['Go deeper: schemas in the data model'], ['Pet'], 'only schemas that have a box in the data model');
    const deeper = node.sections!.find((x) => x.title.startsWith('Go deeper'))!, up = node.sections!.find((x) => x.title.startsWith('Go up'))!;
    assert.deepEqual([deeper.targets, up.lines, up.targets], [['s.c.pets|Pet'], ['pets'], ['s.c.pets|pets']]);
    const plain = apiReference(model)!.nodes.find((n) => n.label === 'GET /pets/{id}')!;
    assert.deepEqual(plain.sections!.map((s) => s.title), ['Parameters', 'Responses', 'Response schema Pet', 'Go deeper: schemas in the data model', 'Go up: the API']);
  });

  it('is carried into the page for the panel to show, and not into plain pictures', () => {
    const page = exportModel(model, 'html').files['architecture.html']!;
    assert.match(page, /data-sections="[^"]*Summary/);
    assert.doesNotMatch(exportModel(model, 'svg').files['api-reference.svg']!, /data-sections/);
  });
});

describe('a long row of views', () => {
  it('sits on a row of its own, scrolls, and sets the catalogues apart after the diagrams', () => {
    const page = exportModel(load(source, files), 'html').files['architecture.html']!;
    const tabs = [...page.matchAll(/<button role="tab" id="tab(\d+)"([^>]*)>([^<]*)<\/button>/g)].map((m) => ({ title: m[3]!, attrs: m[2]! }));
    const catalogues = tabs.filter((t) => t.attrs.includes('class="catalogue'));
    assert.ok(catalogues.length >= 4, 'API catalogue, API reference, event catalogue and rules');
    assert.equal(tabs.filter((t) => t.attrs.includes('first-catalogue')).length, 1);
    assert.equal(tabs.findIndex((t) => t.attrs.includes('first-catalogue')), tabs.length - catalogues.length, 'the catalogues come last, together');
    assert.match(page, /header>\[role=tablist\]\{[^}]*flex:1 0 100%[^}]*overflow-x:auto/);
  });
});

describe('the architecture layers view', () => {
  const source = `workspace w "W" {
}
system shop "Shop" {
  layer experience
  container web "Web"
  container api "Api" {
    layer "Public API"
  }
}
system core "Core" {
  layer data
  container db "Database"
}
system loose "Loose"
shop.web -> shop.api "calls"
shop.web -> shop.api "calls again"
shop.api -> core.db "reads"
shop.api ~> core.db "listens"
shop.web -> shop.web "itself"
shop.web -> loose "not drawn"
flow f "A flow" {
  shop.web -> core.db "steps"
}
`;
  it('draws a band for each layer, top to bottom, with a box for each element that names one', () => {
    const g = layerView(load(source))!;
    assert.equal(g.name, 'layers');
    assert.equal(g.layered, true);
    assert.equal(g.lineage, true);
    assert.deepEqual(g.nodes.map((n) => [n.label, n.chain![0]!.label, n.chain![0]!.path]), [
      ['Shop', 'Experience', 'layers.00'], ['Api', 'Public API', 'layers.01'], ['Core', 'Data', 'layers.02'],
    ]);
  });

  it('joins the box that holds each end of a connector, once, and leaves flows and loops out', () => {
    const g = layerView(load(source))!;
    const names = new Map(g.nodes.map((n) => [n.id, n.label]));
    assert.deepEqual(g.edges.map((e) => `${names.get(e.from)} ${e.async ? '~>' : '->'} ${names.get(e.to)}: ${e.label}`), [
      'Shop -> Api: calls', 'Api -> Core: reads', 'Api ~> Core: listens',
    ]);
  });

  it('is drawn in every picture format, one band for each layer', () => {
    const files = exportModel(load(source), 'svg').files;
    const svg = files['layers.svg']!;
    for (const band of ['Experience', 'Public API', 'Data']) assert.match(svg, new RegExp(`>${band}<`));
    assert.ok(svg.indexOf('>Experience<') < svg.indexOf('>Public API<') && svg.indexOf('>Public API<') < svg.indexOf('>Data<'), 'top to bottom');
    assert.ok(exportModel(load(source), 'html').files['architecture.html']!.includes('Architecture layers'));
  });

  it('puts many boxes in a layer side by side, five to a row', () => {
    const many = `workspace w "W" {\n}\n${Array.from({ length: 7 }, (_, i) => `system t${i} {\n  layer top\n}\n`).join('')}system u {\n  layer bottom\n}\n`;
    const svg = exportModel(load(many), 'svg').files['layers.svg']!;
    const xs = [...svg.matchAll(/<g class="node[^>]*>.*?<rect x="([\d.]+)" y="([\d.]+)"/g)].map((m) => [+m[1]!, +m[2]!]);
    assert.equal(new Set(xs.map((p) => p[0])).size, 5, 'five columns');
  });

  it('needs at least two layers', () => {
    assert.equal(layerView(load('system s {\n  layer only\n}\n')), undefined);
    assert.equal(layerView(load('system s')), undefined);
  });
});

describe('going up and down the levels', () => {
  const model = load(`workspace w "W" {
}
person pat "Pat"
system shop "Shop" {
  container web "Web" {
    component page "Page"
  }
  container api "Api"
}
deployment live "Live" {
  node n "Node" {
    run shop.web
  }
}
`);
  const names = (sections: ReturnType<typeof levels>) => (sections ?? []).map((x) => [x.title, x.lines, x.targets]);

  it('offers the things inside a box, and the thing it is part of, as targets that name the element and its box', () => {
    assert.deepEqual(names(levels(model, model.elements.get('shop'))), [['Go down (choose one to open it)', ['Web', 'Api'], ['shop.web|Web', 'shop.api|Api']]]);
    assert.deepEqual(names(levels(model, model.elements.get('shop.web'))), [
      ['Go up (choose it to open it)', ['Shop'], ['shop|Shop']], ['Go down (choose one to open it)', ['Page'], ['shop.web.page|Page']],
    ]);
    assert.deepEqual(names(levels(model, model.elements.get('shop.web.page'))), [['Go up (choose it to open it)', ['Web'], ['shop.web|Web']]]);
  });

  it('offers nothing for a box with nothing above or inside it, or for something that is not a box', () => {
    assert.equal(levels(model, model.elements.get('pat')), undefined);
    assert.equal(levels(model, undefined), undefined);
    assert.equal(levels(model, model.elements.get('live')), undefined, 'a deployment is not a software box');
  });

  it('is written into each box of the interactive page, and a choice that is drawn nowhere says so', () => {
    const html = exportModel(model, 'html').files['architecture.html']!;
    assert.match(html, /data-sections="[^"]*Go down/);
    assert.match(html, /function findBox\(target\)/);
    assert.match(html, /not drawn in any view/);
  });
});
