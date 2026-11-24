import { parse as parseYaml } from 'yaml';
import type { FileSystem } from './fs.js';
import type { ContractInfo } from './model.js';

const METHODS = ['get', 'put', 'post', 'delete', 'options', 'head', 'patch', 'trace'];

type Json = Record<string, unknown>;
const obj = (v: unknown): Json => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Json) : {});

/**
 * Reads an OpenAPI / AsyncAPI / JSON Schema file and lists its members, so relationships
 * and flows can target `orders-api."POST /orders"` and be checked against the real contract.
 */
export function loadContract(fs: FileSystem, format: ContractInfo['format'], path: string, resolvedPath: string): { info: ContractInfo; error?: string } {
  const info: ContractInfo = { format, path, resolvedPath, loaded: false, members: [] };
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
  info.loaded = true;
  return { info };
}
