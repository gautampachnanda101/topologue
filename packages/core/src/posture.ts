/** What the model says about security and about where software runs: facts the model already holds, read together. */
import type { Element, Model } from './model.js';

/** Protocols that encrypt what they carry. A connection between zones over any other protocol is a finding. */
export const ENCRYPTED_PROTOCOLS: readonly string[] = ['https', 'tls', 'mtls', 'ssh', 'sftp', 'amqps', 'grpcs', 'wss', 'ldaps', 'ssl'];

/** Protocols that always send what they carry in the clear. A connection between zones over one of them is an error. */
export const PLAINTEXT_PROTOCOLS: readonly string[] = ['http', 'ftp', 'telnet', 'ws', 'ldap', 'smtp', 'imap', 'pop3'];

/** Protocols that are often run over TLS without saying so. Between zones they are a warning that asks the author to say `tls` or `mtls`. */
export const MAYBE_CLEAR_PROTOCOLS: readonly string[] = ['tcp', 'udp', 'amqp', 'mqtt', 'grpc', 'kafka', 'redis', 'memcached', 'jdbc', 'smb', 'nfs'];

/** Tags that mark an element as holding something worth guarding. */
export const SENSITIVE_TAGS: readonly string[] = ['pci', 'pii', 'secret'];

/** Tags that say whether an algorithm holds up against a quantum computer. `quantum-vulnerable` is a finding. */
export const QUANTUM_TAGS: readonly string[] = ['quantum-safe', 'quantum-vulnerable'];

/** The name of the zone that holds people and outside systems. */
export const OUTSIDE = 'Outside';

/** The protocol as written, split into its name and version: `tls 1.3` is tls and 1.3, `https` is https. */
export function protocolOf(text: string): { family: string; version?: string } {
  const m = /^([a-z]*)[\s/_-]*v?(\d+(?:\.\d+)?)?/.exec(text.toLowerCase())!;
  return { family: m[1]!, version: m[2] };
}

/** True for SSL of any version and for TLS before 1.2, which should not carry anything today. */
export const outOfDate = (text: string): boolean => {
  const { family, version } = protocolOf(text);
  return family === 'ssl' || ((family === 'tls' || family === 'mtls') && version !== undefined && Number(version) < 1.2);
};

export interface SecurityLink {
  source: string;
  target: string;
  label?: string;
  protocol?: string;
  /** The version in the protocol, such as 1.3 in `tls 1.3`. */
  version?: string;
  /** True for SSL, or TLS before 1.2. */
  outOfDate: boolean;
  /** What the connection carries, such as `pci` or `restricted`. */
  data: string[];
  criticality?: string;
  async: boolean;
  /** The zone of each end. */
  from: string;
  to: string;
  crosses: boolean;
  /** True for a protocol that encrypts, false for one that never does, and undefined when none is stated or it is not one we can judge. */
  encrypted?: boolean;
  /** True for a protocol that is often run over TLS without saying so, such as grpc or kafka. */
  mayBeClear: boolean;
}

export interface SecurityFinding {
  severity: 'error' | 'warning';
  message: string;
  /** The elements the finding is about. */
  paths: string[];
}

export interface Security {
  /** Element path to zone name, for every element at the end of a connection. */
  zones: Map<string, string>;
  links: SecurityLink[];
  findings: SecurityFinding[];
  /** Steps from the outside to each element that can be reached from it. */
  reach: Map<string, number>;
}

const words = (v: unknown): string[] => [v].flat(Infinity).filter((x) => x !== undefined && x !== '').map((x) => String(x).toLowerCase());

/** The zone of an element: the system it sits in, or Outside for a person or an outside system. */
export function zoneOf(model: Model, path: string): string {
  let at: Element = model.elements.get(path)!;
  while (at.parent && model.elements.has(at.parent)) at = model.elements.get(at.parent)!;
  return at.kind === 'person' || at.kind === 'external' ? OUTSIDE : at.title ?? at.id;
}

const name = (model: Model, path: string) => model.elements.get(path)!.title ?? model.elements.get(path)!.id;

/**
 * Who can reach what, over what, and carrying which data. It is undefined when there is nothing to say: no connection carries
 * data, no part is marked sensitive or quantum safe or not, and nothing is wrong. A workspace that only names protocols
 * gets no tab until a protocol is wrong.
 */
export function securityPosture(model: Model): Security | undefined {
  const rels = model.relationships.filter((r) => !r.flow && model.elements.has(r.source) && model.elements.has(r.target));
  const zones = new Map<string, string>();
  const links: SecurityLink[] = rels.map((r) => {
    const from = zoneOf(model, r.source), to = zoneOf(model, r.target);
    zones.set(r.source, from);
    zones.set(r.target, to);
    const protocol = r.properties.protocol === undefined ? undefined : words(r.properties.protocol)[0];
    const parsed = protocol === undefined ? undefined : protocolOf(protocol);
    return {
      source: r.source, target: r.target, label: r.label, protocol, version: parsed?.version, outOfDate: protocol !== undefined && outOfDate(protocol), data: words(r.properties.data), criticality: words(r.properties.criticality)[0],
      async: r.async, from, to, crosses: from !== to, encrypted: parsed === undefined ? undefined : ENCRYPTED_PROTOCOLS.includes(parsed.family) ? true : PLAINTEXT_PROTOCOLS.includes(parsed.family) ? false : undefined,
      mayBeClear: parsed !== undefined && MAYBE_CLEAR_PROTOCOLS.includes(parsed.family),
    };
  });
  const reach = new Map<string, number>();
  const queue = [...zones].filter(([, z]) => z === OUTSIDE).map(([p]) => p);
  for (const p of queue) reach.set(p, 0);
  for (const p of queue) for (const l of links) if (l.source === p && !reach.has(l.target)) { reach.set(l.target, reach.get(p)! + 1); queue.push(l.target); }
  const findings: SecurityFinding[] = [];
  const said = new Set<string>();
  const add = (f: SecurityFinding) => { if (!said.has(f.message)) { said.add(f.message); findings.push(f); } };
  for (const l of links) {
    if (l.outOfDate) add({ severity: 'error', message: `${name(model, l.source)} → ${name(model, l.target)} uses ${l.protocol}, which is out of date. Use TLS 1.2 or later.`, paths: [l.source, l.target] });
    if (!l.crosses || l.encrypted) continue;
    const ends = `${name(model, l.source)} → ${name(model, l.target)}`, carries = l.data.length ? `, and carries ${l.data.join(' ')} data` : '';
    // A workspace that never mentions protocols would get a finding for every line, so a missing protocol is only said when data or a sensitive part is involved.
    const sensitive = [l.source, l.target].some((p) => model.elements.get(p)!.tags.some((t) => SENSITIVE_TAGS.includes(t)));
    if (l.protocol === undefined) { if (l.data.length || sensitive) add({ severity: l.data.length ? 'error' : 'warning', message: `${ends} crosses from ${l.from} to ${l.to} and states no protocol${carries}.`, paths: [l.source, l.target] }); }
    else if (l.mayBeClear) add({ severity: 'warning', message: `${ends} crosses from ${l.from} to ${l.to} over ${l.protocol}${l.data.length ? ` carrying ${l.data.join(' ')} data` : ''}, which does not encrypt unless it runs over TLS. Say tls or mtls if it does.`, paths: [l.source, l.target] });
    else if (l.encrypted === false) add({ severity: 'error', message: `${ends} crosses from ${l.from} to ${l.to} over ${l.protocol}, which does not encrypt${carries}.`, paths: [l.source, l.target] });
  }
  for (const [path, steps] of [...reach].sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]))) {
    const tags = model.elements.get(path)!.tags.filter((t) => SENSITIVE_TAGS.includes(t));
    if (steps > 0 && tags.length) add({ severity: 'warning', message: `${name(model, path)} (${tags.join(', ')}) can be reached from outside in ${steps} step${steps === 1 ? '' : 's'}.`, paths: [path] });
  }
  for (const e of [...model.elements.values()].filter((x) => x.tags.includes('quantum-vulnerable')).sort((a, b) => a.path.localeCompare(b.path))) {
    add({ severity: 'warning', message: `${e.title ?? e.id} is not quantum safe: a large enough quantum computer could break it.`, paths: [e.path] });
  }
  const marked = [...model.elements.values()].some((e) => e.tags.some((t) => SENSITIVE_TAGS.includes(t) || QUANTUM_TAGS.includes(t)));
  return marked || findings.length || links.some((l) => l.data.length) ? { zones, links, findings, reach } : undefined;
}

/** Kinds of element that are software a person deploys, so one with no placement is a gap in the picture of where things run. */
const SOFTWARE = new Set(['container', 'website', 'datastore', 'queue', 'library']);

export interface Infrastructure {
  /** Copies running of each placed element, all places together. */
  copies: Map<string, number>;
  /** Placed elements that run once, so nothing takes over if it fails. */
  once: string[];
  /** Software that no deployment places. */
  unplaced: string[];
}

/** Where software runs and what has no spare. It is undefined when the workspace has no placements. */
export function infrastructurePosture(model: Model): Infrastructure | undefined {
  if (!model.placements.length) return undefined;
  const copies = new Map<string, number>();
  for (const p of model.placements) copies.set(p.element, (copies.get(p.element) ?? 0) + (p.replicas ?? 1));
  const once = [...copies].filter(([, n]) => n < 2).map(([p]) => p).sort((a, b) => a.localeCompare(b));
  const unplaced = [...model.elements.values()].filter((e) => SOFTWARE.has(e.kind) && !e.readOnly && !copies.has(e.path)).map((e) => e.path).sort((a, b) => a.localeCompare(b));
  return { copies, once, unplaced };
}
