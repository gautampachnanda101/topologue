import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dataModel, entities, eventCatalogue } from '../graph.js';
import { exportModel } from '../index.js';
import { boxHeight } from '../scene.js';
import { load } from './fixture.js';

const openapi = `openapi: 3.1.0
components:
  schemas:
    Money:
      required: [amount]
      properties:
        amount: { type: number, format: decimal }
    Order:
      required: [id]
      properties:
        id: { type: string, format: uuid }
        total: { $ref: '#/components/schemas/Money' }
        other: { $ref: '#/components/schemas/Missing' }
    Empty: {}
`;
const events = `asyncapi: 3.0.0
channels:
  created:
    address: order.created
    messages:
      Created: { payload: { properties: { orderId: { type: string, format: uuid } }, required: [orderId] } }
  shipped:
    address: order.shipped
    messages:
      Shipped: { payload: { properties: { orderId: { type: string }, parcels: { type: array, items: { type: string } } } } }
operations:
  publishCreated: { action: send, channel: { $ref: '#/channels/created' } }
  publishShipped: { action: send, channel: { $ref: '#/channels/shipped' } }
  again: { action: send, channel: { $ref: '#/channels/created' } }
`;
const listens = `asyncapi: 3.0.0
channels:
  created:
    address: order.created
    messages:
      Created: { payload: { properties: { orderId: { type: string } } } }
operations:
  onCreated: { action: receive, channel: { $ref: '#/channels/created' } }
`;
const source = `system shop {
  container orders {
    provides api orders-api {
      openapi "./orders.yaml"
    }
    provides events order-events {
      asyncapi "./events.yaml"
    }
  }
  container mailer
  container audit
  container billing {
    provides events billing-events {
      asyncapi "./listens.yaml"
    }
  }
}
shop.mailer ~> shop.orders.order-events "all of them"
shop.audit ~> shop.orders.order-events."Shipped" "only shipped"
shop.audit -> shop.orders.order-events "sync is not consuming"
shop.orders ~> shop.orders.order-events "its own"
`;
const files = { '/w/orders.yaml': openapi, '/w/events.yaml': events, '/w/listens.yaml': listens };

describe('schemas that come from OpenAPI and AsyncAPI files', () => {
  const model = load(source, files);

  it('are entities named after their contract, with references joined inside the contract only', () => {
    const found = entities(model, []);
    assert.deepEqual(found.map((e) => e.name), ['orders-api.Money', 'orders-api.Order']);
    const order = found.find((e) => e.title === 'Order')!;
    assert.equal(order.source, 'openapi · orders-api');
    assert.deepEqual(order.fields.map((f) => [f.name, f.type, f.required, f.ref]), [
      ['id', 'uuid', true, undefined], ['total', 'Money', false, 'orders_api_Money'], ['other', 'Missing', false, undefined],
    ]);
  });

  it('are boxes in the data model, labelled with the schema name and the contract it is from', () => {
    const data = dataModel(model)!;
    assert.deepEqual(data.nodes.map((n) => [n.label, n.technology]), [['Money', 'openapi · orders-api'], ['Order', 'openapi · orders-api']]);
    assert.deepEqual(data.edges.map((e) => e.label), ['total']);
    assert.equal(data.nodes[1].path, 'shop.orders.orders-api');
  });

  it('flow into the DBML, ER and class exports', () => {
    assert.match(exportModel(model, 'dbml').files['schema.dbml'], /Table orders_api_Order/);
    assert.match(exportModel(model, 'mermaid').files['er.mmd'] ?? JSON.stringify(exportModel(model, 'mermaid').files), /orders_api_Order/);
  });

  it('say so when there are none anywhere', () => {
    const notes: { message: string }[] = [];
    entities(load('system s {\n  container a\n}\n'), notes as never);
    assert.match(notes[0].message, /no schemas in contract files/);
  });
});

describe('long field lists', () => {
  it('stop after fourteen lines and count the rest, and the box grows to fit', () => {
    const fields = Array.from({ length: 20 }, (_, i) => `  f${i}: string${i === 0 ? ' required' : ''}`).join('\n');
    const data = dataModel(load(`schema Big {\n${fields}\n}\n`))!;
    const [box] = data.nodes;
    assert.equal(box.rows!.length, 15);
    assert.equal(box.rows![14], '… and 6 more');
    assert.match(box.rows![0], /^  f0: string \*$/);
    assert.equal(boxHeight(box), 80 + 16 * 15);
    assert.equal(boxHeight({}), 72);
  });
});

describe('the event catalogue', () => {
  const catalogue = eventCatalogue(load(source, files))!;
  const label = (id: string) => catalogue.nodes.find((n) => n.id === id)!.label;
  const links = catalogue.edges.map((e) => `${label(e.from)} ${e.label} ${label(e.to)}`);

  it('has a box for each event, with its channel and payload fields', () => {
    const created = catalogue.nodes.find((n) => n.label === 'Created')!;
    assert.equal(created.technology, 'order.created');
    assert.equal(created.kind, 'events');
    assert.deepEqual(created.rows, ['  orderId: uuid *']);
    assert.equal(catalogue.nodes.find((n) => n.label === 'Shipped')!.description, 'orderId: string, parcels: string[]');
    assert.equal(catalogue.nodes.filter((n) => n.label === 'Created').length, 1, 'the same event in two contracts is one box');
  });

  it('joins the publisher, and everyone with an asynchronous relationship, to each event', () => {
    assert.deepEqual([...links].sort(), [
      'Created consumes billing', 'Created consumes mailer', 'Shipped consumes audit', 'Shipped consumes mailer',
      'orders publishes Created', 'orders publishes Shipped',
    ]);
  });

  it('leaves out a relationship from the publisher itself, a synchronous one and one for another event', () => {
    assert.ok(!links.includes('Created consumes orders'));
    assert.ok(!links.includes('Created consumes audit'), 'the audit relationship names only Shipped');
    assert.equal(links.filter((l) => l === 'Shipped consumes audit').length, 1);
  });

  it('shows a contract that receives an event as a consumer', () => {
    assert.ok(links.includes('Created consumes billing'));
  });

  it('is drawn for a contract with no container around it, and is absent without events', () => {
    const bare = eventCatalogue(load('provides events e {\n  asyncapi "./events.yaml"\n}\n', files))!;
    assert.deepEqual(bare.edges.map((e) => e.label), ['publishes', 'publishes']);
    assert.equal(eventCatalogue(load('system s {\n  container a\n}\n')), undefined);
  });

  it('is in the web page and the Notion export, next to the data model', () => {
    const model = load(source, files);
    assert.match(exportModel(model, 'html').files['architecture.html'], /Event catalogue/);
    assert.ok('event-catalogue.svg' in exportModel(model, 'svg').files);
    assert.ok(!('event-catalogue.svg' in exportModel(model, 'svg', { view: 'nope' }).files));
  });
});
