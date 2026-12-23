/**
 * Reads a bill of materials and writes it as Topo text: the parts become elements, the dependencies become typed connections,
 * and licences, known vulnerabilities and weak cryptography become tags a rule can check. It reads CycloneDX in JSON or XML
 * (software, hardware and cryptographic bills) and SPDX JSON. The file is untrusted: every name goes through `quote`, every id is rebuilt.
 */
import { outOfDate, quote } from '@topologue/core';
import { cyclonedxFromXml } from './bomxml.js';
import type { MappingNote } from './types.js';

export interface BomOptions {
  /** The id of the system that holds the parts. Default: the name of what the bill describes. */
  system?: string;
  /** How many steps from the described thing to follow. Default: all of them. */
  depth?: number;
  /** An existing pod or team that owns the system. Without it the check warns that the system has no owner. */
  owner?: string;
}

export interface BomImport {
  /** `CycloneDX` or `SPDX`, with the version the file gave. */
  format: string;
  /** The text of a workspace.topo. */
  topo: string;
  components: number;
  imported: number;
  notes: MappingNote[];
}

interface Part {
  ref: string;
  name: string;
  version?: string;
  kind: 'library' | 'container';
  shape?: string;
  technology?: string;
  tags: string[];
  props: [string, string][];
}

interface Bom {
  format: string;
  title: string;
  root: { ref: string; name: string; version?: string };
  parts: Part[];
  /** Part ref to the refs it depends on, and to the refs it merely uses. */
  needs: Map<string, string[]>;
  uses: Map<string, string[]>;
  noGraph: boolean;
}

const text = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : typeof v === 'number' ? String(v) : undefined);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

/** A name as an id: lower case, letters, digits and hyphens, starting with a letter. */
export const slug = (s: string): string => {
  const out = s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return /^[a-z]/.test(out) ? out : `c-${out || 'part'}`;
};

/** CycloneDX component types that are physical or firmware parts, for a hardware bill of materials. */
const HARDWARE = new Set(['device', 'device-driver', 'firmware', 'platform']);

const WEAK = /^(md2|md4|md5|sha-?1|des|3des|tdes|rc2|rc4|blowfish|ripemd-?128)\b/i;

const push = (m: Map<string, string[]>, k: string, v: string) => { const a = m.get(k) ?? []; if (!a.includes(v)) a.push(v); m.set(k, a); };

function licenceTags(licences: string[]): string[] {
  return licences.map((l) => `licence-${slug(l)}`);
}

function cyclonedx(doc: Record<string, unknown>): Bom {
  const meta = obj(doc.metadata), top = obj(meta.component);
  const root = { ref: text(top['bom-ref']) ?? '#root', name: text(top.name) ?? 'bill-of-materials', version: text(top.version) };
  const severity = new Map<string, { id: string; level: string }[]>();
  for (const v of list(doc.vulnerabilities).map(obj)) {
    const id = text(v.id) ?? 'unknown', level = text(obj(list(v.ratings)[0]).severity) ?? 'unknown';
    for (const a of list(v.affects).map(obj)) if (text(a.ref)) { const k = text(a.ref)!; severity.set(k, [...(severity.get(k) ?? []), { id, level }]); }
  }
  const parts: Part[] = [], uses = new Map<string, string[]>();
  for (const c of list(doc.components).map(obj)) {
    const ref = text(c['bom-ref']) ?? text(c.purl) ?? text(c.name);
    if (!ref || !text(c.name)) continue;
    const crypto = obj(c.cryptoProperties), asset = text(crypto.assetType), type = text(c.type) ?? 'library';
    const tags: string[] = [asset ?? type], props: [string, string][] = [];
    const licences = list(c.licenses).map(obj).map((l) => text(obj(l.license).id) ?? text(obj(l.license).name) ?? text(l.expression)).filter((x): x is string => !!x);
    tags.push(...licenceTags(licences));
    if (licences.length) props.push(['x-licence', licences.join(', ')]);
    if (text(c.purl)) props.push(['x-purl', text(c.purl)!]);
    if (text(c.version)) props.push(['x-version', text(c.version)!]);
    const found = severity.get(ref) ?? [];
    if (found.length) {
      tags.push('vulnerable', ...found.map((f) => `severity-${slug(f.level)}`), ...found.map((f) => slug(f.id)));
      props.push(['x-vulnerabilities', found.map((f) => `${f.id} (${f.level})`).join(', ')]);
    }
    let technology = text(c.group) ?? text(obj(c.supplier).name) ?? text(obj(c.manufacturer).name), shape: string | undefined;
    if (HARDWARE.has(type)) {
      shape = 'iot';
      tags.push('hardware');
      const hash = obj(list(c.hashes)[0]);
      if (text(hash.alg) && text(hash.content)) props.push(['x-hash', `${text(hash.alg)}:${text(hash.content)}`]);
    }
    if (asset) {
      const alg = obj(crypto.algorithmProperties), cert = obj(crypto.certificateProperties), mat = obj(crypto.relatedCryptoMaterialProperties), proto = obj(crypto.protocolProperties);
      shape = asset === 'certificate' ? 'certificate' : asset === 'related-crypto-material' ? 'key' : 'lock';
      if (asset === 'algorithm') {
        const level = typeof alg.classicalSecurityLevel === 'number' ? alg.classicalSecurityLevel : undefined;
        const quantum = typeof alg.nistQuantumSecurityLevel === 'number' ? alg.nistQuantumSecurityLevel : undefined;
        technology = [text(alg.primitive) && `primitive ${text(alg.primitive)}`, level !== undefined && `${level} bit security`, text(alg.mode) && `mode ${text(alg.mode)}`, quantum !== undefined && (quantum >= 1 ? `quantum level ${quantum}` : 'not quantum safe')].filter(Boolean).join(', ');
        if (quantum !== undefined) tags.push(quantum >= 1 ? 'quantum-safe' : 'quantum-vulnerable');
        if (WEAK.test(text(c.name)!) || (level !== undefined && level < 112)) tags.push('weak-crypto');
      } else if (asset === 'certificate') {
        technology = ['certificate', text(cert.notValidAfter) && `expires ${text(cert.notValidAfter)!.slice(0, 10)}`].filter(Boolean).join(', ');
        if (text(cert.signatureAlgorithmRef)) push(uses, ref, text(cert.signatureAlgorithmRef)!);
      } else if (asset === 'related-crypto-material') {
        technology = [text(mat.type) ?? 'key', typeof mat.size === 'number' && `${mat.size} bit`].filter(Boolean).join(', ');
        if (text(mat.algorithmRef)) push(uses, ref, text(mat.algorithmRef)!);
      } else if (asset === 'protocol') {
        technology = ['protocol', text(proto.type), text(proto.version)].filter(Boolean).join(' ');
        if (text(proto.type)) tags.push([text(proto.type), text(proto.version)].filter(Boolean).join('-'));
        if (outOfDate([text(proto.type), text(proto.version)].filter(Boolean).join(' '))) tags.push('weak-crypto');
        for (const r of list(proto.cryptoRefArray)) if (text(r)) push(uses, ref, text(r)!);
      }
    }
    parts.push({ ref, name: text(c.name)!, version: text(c.version), kind: type === 'library' || type === 'framework' || type === 'file' ? 'library' : 'container', shape, technology, tags, props });
  }
  const needs = new Map<string, string[]>();
  const graph = list(doc.dependencies).map(obj);
  for (const d of graph) if (text(d.ref)) for (const t of list(d.dependsOn)) if (text(t)) push(needs, text(d.ref)!, text(t)!);
  return { format: `CycloneDX ${text(doc.specVersion) ?? ''}`.trim(), title: root.name, root, parts, needs, uses, noGraph: !graph.length };
}

const FORWARD = new Set(['DEPENDS_ON', 'CONTAINS', 'STATIC_LINK', 'DYNAMIC_LINK']);
const BACKWARD = new Set(['DEPENDENCY_OF', 'CONTAINED_BY', 'DEV_DEPENDENCY_OF', 'BUILD_DEPENDENCY_OF', 'RUNTIME_DEPENDENCY_OF', 'OPTIONAL_DEPENDENCY_OF']);

function spdx(doc: Record<string, unknown>, notes: MappingNote[]): Bom {
  const packages = list(doc.packages).map(obj).filter((p) => text(p.SPDXID) && text(p.name));
  const rels = list(doc.relationships).map(obj);
  const described = text(list(doc.documentDescribes)[0]) ?? text(rels.find((r) => text(r.relationshipType) === 'DESCRIBES' && text(r.spdxElementId) === 'SPDXRef-DOCUMENT')?.relatedSpdxElement) ?? text(packages[0]?.SPDXID) ?? '#root';
  const top = packages.find((p) => p.SPDXID === described);
  const root = { ref: described, name: text(top?.name) ?? text(doc.name) ?? 'bill-of-materials', version: text(top?.versionInfo) };
  const parts: Part[] = packages.filter((p) => p.SPDXID !== described).map((p) => {
    const licence = [text(p.licenseConcluded), text(p.licenseDeclared)].find((l) => l && l !== 'NOASSERTION' && l !== 'NONE');
    const purl = list(p.externalRefs).map(obj).find((r) => text(r.referenceType) === 'purl');
    const props: [string, string][] = [];
    if (licence) props.push(['x-licence', licence]);
    if (purl && text(purl.referenceLocator)) props.push(['x-purl', text(purl.referenceLocator)!]);
    if (text(p.versionInfo)) props.push(['x-version', text(p.versionInfo)!]);
    return { ref: text(p.SPDXID)!, name: text(p.name)!, version: text(p.versionInfo), kind: 'library' as const, technology: text(p.supplier)?.replace(/^(Organization|Person): /, ''), tags: ['library', ...(licence ? licenceTags([licence]) : [])], props };
  });
  const needs = new Map<string, string[]>(), ignored = new Set<string>();
  for (const r of rels) {
    const kind = text(r.relationshipType) ?? '', a = text(r.spdxElementId), b = text(r.relatedSpdxElement);
    if (!a || !b || a === 'SPDXRef-DOCUMENT' || b === 'SPDXRef-DOCUMENT') continue;
    if (FORWARD.has(kind)) push(needs, a, b);
    else if (BACKWARD.has(kind)) push(needs, b, a);
    else ignored.add(kind);
  }
  for (const kind of [...ignored].sort((a, b) => a.localeCompare(b))) notes.push({ level: 'dropped', item: kind, message: 'relationships of this type are not connections between parts, so they were left out' });
  return { format: `SPDX ${text(doc.spdxVersion)?.replace(/^SPDX-/, '') ?? ''}`.trim(), title: root.name, root, parts, needs, uses: new Map(), noGraph: !rels.length };
}

/** Reads a bill of materials from JSON text and writes the workspace.topo that describes it. Throws an Error that says what is wrong with the file. */
export function importBom(source: string, options: BomOptions = {}): BomImport {
  let doc: Record<string, unknown>;
  if (source.trimStart().startsWith('<')) doc = cyclonedxFromXml(source);
  else try { doc = obj(JSON.parse(source)); } catch { throw new Error('the file is neither JSON nor XML. topo import reads CycloneDX as JSON or XML and SPDX as JSON'); }
  const notes: MappingNote[] = [];
  const bom = doc.bomFormat === 'CycloneDX' ? cyclonedx(doc) : typeof doc.spdxVersion === 'string' ? spdx(doc, notes) : undefined;
  if (!bom) throw new Error('the file is neither CycloneDX JSON (it needs "bomFormat": "CycloneDX") nor SPDX JSON (it needs "spdxVersion")');
  if (options.depth !== undefined && !(Number.isInteger(options.depth) && options.depth >= 1)) throw new Error('depth must be a whole number of 1 or more');
  if (options.system !== undefined && !/^[A-Za-z][A-Za-z0-9_-]*$/.test(options.system)) throw new Error('the system id must start with a letter and use only letters, digits, - and _');
  if (options.owner !== undefined && !/^[A-Za-z][A-Za-z0-9_.-]*$/.test(options.owner)) throw new Error('the owner must be the path of a pod or team, such as platform-team');

  // Which parts to keep: every part, or with a depth, the ones within that many steps of what the bill describes.
  const known = new Map(bom.parts.map((p) => [p.ref, p]));
  const keep = new Set<string>();
  if (options.depth === undefined || bom.noGraph || !bom.needs.has(bom.root.ref)) {
    for (const p of bom.parts) keep.add(p.ref);
    if (options.depth !== undefined) notes.push({ level: 'info', item: 'depth', message: 'the file does not say what the described thing depends on, so every part was kept' });
  } else {
    let edge = [bom.root.ref];
    for (let step = 0; edge.length && step < options.depth; step++) {
      const next: string[] = [];
      for (const ref of edge) for (const t of bom.needs.get(ref) ?? []) if (known.has(t) && !keep.has(t)) { keep.add(t); next.push(t); }
      edge = next;
    }
  }
  // Parts that the crypto graph reaches only through `uses` are kept too, so a certificate keeps the algorithm that signs it.
  for (let grew = true; grew;) {
    grew = false;
    for (const [from, to] of bom.uses) if (keep.has(from)) for (const t of to) if (known.has(t) && !keep.has(t)) { keep.add(t); grew = true; }
  }
  const parts = bom.parts.filter((p) => keep.has(p.ref));
  if (parts.length < bom.parts.length) notes.push({ level: 'dropped', item: 'parts', message: `${bom.parts.length - parts.length} of ${bom.parts.length} parts are more than ${options.depth} step${options.depth === 1 ? '' : 's'} from ${bom.root.name}, so they were left out` });

  const ids = new Map<string, string>(), taken = new Set<string>();
  for (const p of parts) {
    const base = slug(p.version ? `${p.name} ${p.version}` : p.name);
    let id = base;
    for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
    taken.add(id);
    ids.set(p.ref, id);
  }
  const system = options.system ?? slug(bom.root.name);
  const direct = new Set(bom.needs.get(bom.root.ref) ?? []);
  const crypto = bom.uses.size > 0 || parts.some((p) => p.tags.includes('algorithm') || p.tags.includes('certificate') || p.tags.includes('protocol'));
  const what = crypto ? 'cryptographic' : parts.some((p) => p.tags.includes('hardware')) ? 'hardware' : 'software';
  const out = [
    `// Imported from a ${bom.format} ${what} bill of materials by topo import. Parts: ${parts.length}.`,
    `workspace ${system}-bom ${quote(`${bom.root.name} bill of materials`)} {`, '  version 1', '}', '',
    `system ${system} ${quote(bom.root.version ? `${bom.root.name} ${bom.root.version}` : bom.root.name)} ${quote(`Parts and dependencies from a ${bom.format} ${what} bill of materials`)} {`,
    ...(options.owner ? [`  owner ${options.owner}`] : []), '  tags [bill-of-materials]', '',
  ];
  for (const p of parts) {
    out.push(`  ${p.kind} ${ids.get(p.ref)} ${quote(p.version ? `${p.name} ${p.version}` : p.name)} {`);
    if (p.shape) out.push(`    shape ${p.shape}`);
    if (p.technology) out.push(`    technology ${quote(p.technology)}`);
    const tags = [...new Set([...p.tags.map(slug), ...(direct.has(p.ref) ? ['direct'] : [])])];
    out.push(`    tags [${tags.join(', ')}]`);
    for (const [k, v] of p.props) out.push(`    ${k} ${quote(v)}`);
    out.push('  }');
  }
  out.push('}', '');
  const drawn = new Set<string>();
  const edge = (m: Map<string, string[]>, label: string, type: string) => {
    for (const p of parts) for (const t of m.get(p.ref) ?? []) if (keep.has(t) && known.has(t) && t !== p.ref && !drawn.has(`${p.ref}|${t}`) && drawn.add(`${p.ref}|${t}`)) out.push(`${system}.${ids.get(p.ref)} -> ${system}.${ids.get(t)} ${quote(label)} type=${type}`);
  };
  edge(bom.needs, 'depends on', 'depends-on');
  edge(bom.uses, 'uses', 'uses');
  return { format: bom.format, topo: out.join('\n') + '\n', components: bom.parts.length, imported: parts.length, notes };
}
