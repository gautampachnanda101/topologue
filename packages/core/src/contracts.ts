import { parse as parseYaml } from 'yaml';
import type { FileSystem } from './fs.js';
import type { ContractEvent, ContractField, ContractInfo, ContractOperation, ContractSchema } from './model.js';

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});

/**
 * Reads an OpenAPI / AsyncAPI / JSON Schema file and lists its members, so relationships
 * and flows can target `orders-api."POST /orders"` and be checked against the real contract.
 */
export function loadContract(fs: FileSystem, format: ContractInfo['format'], path: string, resolvedPath: string): { info: ContractInfo; error?: string } {
  const info: ContractInfo = { format, path, resolvedPath, loaded: false, members: [], schemas: [], events: [], operations: [] };
  if (!fs.exists(resolvedPath)) return { info, error: `Contract file not found: ${path}` };
  let doc: Json;
  try {
    doc = obj(parseYaml(fs.readFile(resolvedPath)));
  } catch (e) {
    return { info, error: `Could not parse ${path}: ${(e as Error).message}` };
  }
  const members = new Set<string>();
  const infoBlock = obj(doc.info);
  if (typeof infoBlock.title === 'string') info.title = infoBlock.title;
  if (typeof infoBlock.version === 'string') info.version = infoBlock.version;
  if (format === 'openapi') {
    for (const [p, item] of Object.entries(obj(doc.paths))) {
      for (const [m, op] of Object.entries(obj(item))) {
        if (!METHODS.includes(m)) continue;
        members.add(`${m.toUpperCase()} ${p}`);
        const id = obj(op).operationId;
        if (typeof id === 'string') members.add(id);
      }
    }
    for (const name of Object.keys(obj(obj(doc.components).schemas))) members.add(name);
    for (const name of Object.keys(obj(doc.definitions))) members.add(name); // OpenAPI 2.0
    for (const name of Object.keys(obj(doc.webhooks))) members.add(`webhook ${name}`);
  } else if (format === 'asyncapi') {
    for (const [key, ch] of Object.entries(obj(doc.channels))) {
      members.add(key);
      const address = obj(ch).address;
      if (typeof address === 'string') members.add(address);
      for (const m of Object.keys(obj(obj(ch).messages))) members.add(m);
    }
    for (const key of Object.keys(obj(doc.operations))) members.add(key);
    const comps = obj(doc.components);
    for (const name of Object.keys(obj(comps.messages))) members.add(name);
    for (const name of Object.keys(obj(comps.schemas))) members.add(name);
  } else {
    for (const name of Object.keys(obj(doc.$defs))) members.add(name);
    for (const name of Object.keys(obj(doc.definitions))) members.add(name);
    if (typeof doc.title === 'string') members.add(doc.title);
  }
  info.members = [...members].sort();
  const comps = obj(doc.components);
  const schemas = format === 'jsonschema' ? { ...obj(doc.definitions), ...obj(doc.$defs) } : { ...obj(doc.definitions), ...obj(comps.schemas) };
  info.schemas = Object.entries(schemas).map(([name, schema]): ContractSchema => ({ name, fields: fieldsOf(schema) }));
  if (format === 'asyncapi') info.events = eventsOf(doc);
  if (format === 'openapi') info.operations = operationsOf(doc);
  info.loaded = true;
  return { info };
}

/** The last part of a `$ref`, which names the schema it points at. */
const refName = (ref: unknown): string | undefined => (typeof ref === 'string' ? ref.split('/').pop() : undefined);

/** One field from a property schema: a reference, a list of something, or a plain type. */
function fieldOf(name: string, schema: unknown, required: boolean): ContractField {
  const s = obj(schema);
  const items = obj(s.items);
  const target = refName(s.$ref) ?? refName(items.$ref);
  const inner = s.type === 'array' ? items : s;
  const type = target ?? String(inner.format ?? inner.type ?? (inner.enum ? 'enum' : 'object'));
  return { name, type, array: s.type === 'array', required, ...(target ? { ref: target } : {}) };
}

/** The fields of an object schema. Parts joined with `allOf` are merged; a part that is a reference is listed as `extends`. */
function fieldsOf(schema: unknown): ContractField[] {
  const s = obj(schema);
  const parts = Array.isArray(s.allOf) ? s.allOf.map(obj) : [];
  const required = new Set([s.required, ...parts.map((p) => p.required)].flatMap((r) => (Array.isArray(r) ? r.map(String) : [])));
  const own = Object.entries({ ...Object.assign({}, ...parts.map((p) => obj(p.properties))), ...obj(s.properties) }).map(([name, p]) => fieldOf(name, p, required.has(name)));
  const extended = parts.flatMap((p) => (refName(p.$ref) ? [{ name: 'extends', type: refName(p.$ref)!, array: false, required: true, ref: refName(p.$ref) }] : []));
  return [...extended, ...own];
}

/** The schema a content map points at, such as a request body or a response. */
const schemaOf = (holder: unknown): string | undefined => {
  const s = obj(Object.values(obj(obj(holder).content))[0]).schema;
  return refName(obj(s).$ref) ?? refName(obj(obj(s).items).$ref);
};

/** The first content type of a request body or a response. */
const contentType = (holder: unknown): string | undefined => Object.keys(obj(obj(holder).content))[0];

/** Every operation with what it takes and what it answers. */
function operationsOf(doc: Json): ContractOperation[] {
  const shared = obj(obj(doc.components).parameters);
  const parameter = (p: unknown): ContractOperation['parameters'][number] => {
    const q = obj(obj(p).$ref ? shared[refName(obj(p).$ref)!] : p), schema = obj(q.schema);
    return {
      name: String(q.name ?? ''), in: String(q.in ?? 'query'), type: String(schema.format ?? schema.type ?? q.type ?? 'string'), required: q.required === true,
      ...(typeof q.description === 'string' ? { description: q.description } : {}),
    };
  };
  return Object.entries(obj(doc.paths)).flatMap(([path, item]) =>
    Object.entries(obj(item)).filter(([m]) => METHODS.includes(m)).map(([method, op]): ContractOperation => {
      const o = obj(op);
      const params = [...(Array.isArray(obj(item).parameters) ? (obj(item).parameters as unknown[]) : []), ...(Array.isArray(o.parameters) ? (o.parameters as unknown[]) : [])].map(parameter);
      return {
        method: method.toUpperCase(), path, tags: Array.isArray(o.tags) ? o.tags.map(String) : [], deprecated: o.deprecated === true, parameters: params,
        ...(typeof o.description === 'string' ? { description: o.description } : {}),
        ...(contentType(o.requestBody) ? { requestType: contentType(o.requestBody) } : {}),
        ...(typeof o.operationId === 'string' ? { operationId: o.operationId } : {}),
        ...(typeof o.summary === 'string' ? { summary: o.summary } : {}),
        ...(schemaOf(o.requestBody) ? { request: schemaOf(o.requestBody) } : {}),
        responses: Object.entries(obj(o.responses)).map(([status, r]) => ({ status, ...(typeof obj(r).description === 'string' ? { description: obj(r).description as string } : {}), ...(schemaOf(r) ? { schema: schemaOf(r) } : {}), ...(contentType(r) ? { type: contentType(r) } : {}) })),
      };
    }));
}

/** Every message on every channel, with the direction an operation gives it. AsyncAPI 3 uses `operations`; 2.x uses `publish` and `subscribe`. */
function eventsOf(doc: Json): ContractEvent[] {
  const channels = obj(doc.channels);
  const comps = obj(obj(doc.components).messages);
  const events: ContractEvent[] = [];
  const messages = (channel: Json) => Object.entries(obj(channel.messages)).map(([name, m]) => ({ name, message: obj(m).$ref ? obj(comps[refName(obj(m).$ref)!]) : obj(m) }));
  const add = (channelKey: string, action: ContractEvent['action'], list: { name: string; message: Json }[]) => {
    const address = obj(channels[channelKey]).address;
    for (const { name, message } of list) {
      events.push({ channel: typeof address === 'string' ? address : channelKey, message: String(message.name ?? name), action, payload: fieldsOf(obj(message.payload).$ref ? obj(obj(obj(doc.components).schemas)[refName(obj(message.payload).$ref)!]) : message.payload) });
    }
  };
  for (const op of Object.values(obj(doc.operations))) {
    const o = obj(op), key = refName(obj(o.channel).$ref);
    if (key && channels[key] && (o.action === 'send' || o.action === 'receive')) add(key, o.action, messages(obj(channels[key])));
  }
  // In 2.x, `publish` describes what others send to the channel, so the application receives it.
  for (const [key, ch] of Object.entries(channels)) {
    for (const [verb, action] of [['publish', 'receive'], ['subscribe', 'send']] as const) {
      const message = obj(obj(obj(ch)[verb]).message);
      if (Object.keys(message).length) add(key, action, [{ name: String(message.name ?? key), message: message.$ref ? obj(comps[refName(message.$ref)!]) : message }]);
    }
  }
  return events;
}
