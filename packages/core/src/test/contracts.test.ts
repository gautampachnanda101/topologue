import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { loadContract, memoryFileSystem } from '../index.js';

const read = (format: 'openapi' | 'asyncapi' | 'jsonschema', body: string) =>
  loadContract(memoryFileSystem({ '/c': body }), format, './c', '/c').info;

describe('schemas in contract files', () => {
  const info = read('openapi', `
components:
  schemas:
    Money:
      required: [amount]
      properties:
        amount: { type: number, format: decimal }
        note: { enum: [a, b] }
        extra: {}
    Line:
      properties:
        sku: { type: string }
        price: { $ref: '#/components/schemas/Money' }
        tags: { type: array, items: { type: string } }
        prices: { type: array, items: { $ref: '#/components/schemas/Money' } }
        stamps: { type: array, items: { type: string, format: date-time } }
    Order:
      allOf:
        - $ref: '#/components/schemas/Line'
        - required: [id]
          properties:
            id: { type: string, format: uuid }
        - required: not-a-list
      properties:
        status: { type: string }
    Empty: {}
definitions:
  Legacy:
    properties:
      id: { type: integer }
`);
  const fields = (name: string) => info.schemas.find((s) => s.name === name)!.fields;

  it('lists every schema, including old-style definitions', () => {
    assert.deepEqual(info.schemas.map((s) => s.name), ['Legacy', 'Money', 'Line', 'Order', 'Empty']);
    assert.deepEqual(fields('Legacy'), [{ name: 'id', type: 'integer', array: false, required: false }]);
    assert.deepEqual(fields('Empty'), []);
  });

  it('reads types, formats, enums and which fields are required', () => {
    assert.deepEqual(fields('Money'), [
      { name: 'amount', type: 'decimal', array: false, required: true },
      { name: 'note', type: 'enum', array: false, required: false },
      { name: 'extra', type: 'object', array: false, required: false },
    ]);
  });

  it('reads references and lists, and the format of a list item', () => {
    assert.deepEqual(fields('Line'), [
      { name: 'sku', type: 'string', array: false, required: false },
      { name: 'price', type: 'Money', array: false, required: false, ref: 'Money' },
      { name: 'tags', type: 'string', array: true, required: false },
      { name: 'prices', type: 'Money', array: true, required: false, ref: 'Money' },
      { name: 'stamps', type: 'date-time', array: true, required: false },
    ]);
  });

  it('merges allOf parts, and lists a referenced part as what the schema extends', () => {
    assert.deepEqual(fields('Order'), [
      { name: 'extends', type: 'Line', array: false, required: true, ref: 'Line' },
      { name: 'id', type: 'uuid', array: false, required: true },
      { name: 'status', type: 'string', array: false, required: false },
    ]);
  });

  it('reads JSON Schema definitions and AsyncAPI component schemas, and nothing from a file with none', () => {
    assert.deepEqual(read('jsonschema', '$defs: { A: { properties: { x: { type: string } } } }\ndefinitions: { B: {} }\n').schemas.map((s) => s.name), ['B', 'A']);
    assert.deepEqual(read('asyncapi', 'components: { schemas: { P: { properties: { x: { type: string } } } } }\n').schemas.map((s) => s.name), ['P']);
    assert.deepEqual(read('openapi', 'paths: {}\n').schemas, []);
    assert.deepEqual(read('openapi', 'paths: {}\n').events, []);
  });
});

describe('events in AsyncAPI files', () => {
  it('reads AsyncAPI 3 operations: direction, channel address, payload by reference or inline, messages by reference', () => {
    const { events } = read('asyncapi', `
asyncapi: 3.0.0
channels:
  created:
    address: order.created
    messages:
      Created:
        payload: { $ref: '#/components/schemas/CreatedPayload' }
  shipped:
    messages:
      Shipped:
        name: OrderShipped
        payload: { properties: { id: { type: string } }, required: [id] }
      Shared: { $ref: '#/components/messages/Shared' }
  idle:
    address: 42
operations:
  publish: { action: send, channel: { $ref: '#/channels/created' } }
  consume: { action: receive, channel: { $ref: '#/channels/shipped' } }
  ghost: { action: send, channel: { $ref: '#/channels/nowhere' } }
  odd: { action: sideways, channel: { $ref: '#/channels/created' } }
  nameless: { action: send }
components:
  schemas:
    CreatedPayload: { properties: { orderId: { type: string, format: uuid } } }
  messages:
    Shared: { name: SharedName, payload: { properties: { n: { type: integer } } } }
`);
    assert.deepEqual(events.map((e) => [e.channel, e.message, e.action, e.payload.map((f) => f.name)]), [
      ['order.created', 'Created', 'send', ['orderId']],
      ['shipped', 'OrderShipped', 'receive', ['id']],
      ['shipped', 'SharedName', 'receive', ['n']],
    ]);
    assert.equal(events[1].payload[0].required, true);
  });

  it('reads AsyncAPI 2: what others publish is received, what is subscribed to is sent', () => {
    const { events } = read('asyncapi', `
asyncapi: 2.6.0
channels:
  user/signed-up:
    publish:
      message:
        name: SignedUp
        payload: { properties: { id: { type: string } } }
    subscribe:
      message: { $ref: '#/components/messages/Welcome' }
  quiet: {}
  unnamed:
    subscribe:
      message: { payload: { properties: { x: { type: string } } } }
components:
  messages:
    Welcome: { name: Welcome, payload: { properties: { email: { type: string } } } }
`);
    assert.deepEqual(events.map((e) => [e.channel, e.message, e.action]), [
      ['user/signed-up', 'SignedUp', 'receive'],
      ['user/signed-up', 'Welcome', 'send'],
      ['unnamed', 'unnamed', 'send'],
    ]);
  });

  it('keeps no events for an OpenAPI or JSON Schema file', () => {
    assert.deepEqual(read('openapi', 'channels: { c: { publish: { message: { name: M } } } }\n').events, []);
  });
});
