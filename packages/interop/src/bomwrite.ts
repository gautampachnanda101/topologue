/**
 * Writes the parts of a system as a bill of materials: CycloneDX JSON, SPDX JSON or CycloneDX XML. It is the other half of
 * `topo import`: a model that came from a bill writes the same parts, licences, vulnerabilities and cryptographic assets back.
 * A model drawn by hand writes what it says (names, versions, licences, dependencies) and nothing it does not.
 *
 * The output is deterministic: no clock is read, and the serial number and document namespace come from a hash of the content.
 * It states what the model says. It is not a scan of what was built, so it is a record of the design, not proof of what shipped.
 */
import { createHash } from 'node:crypto';
import { relationType, type Element, type Model } from '@topologue/core';
import { slug } from './bom.js';
import type { ExportResult, MappingNote } from './types.js';
import { escapeXml } from './xml.js';

export type BomFormat = 'cyclonedx' | 'spdx' | 'cyclonedx-xml';
export const BOM_FORMATS: readonly BomFormat[] = ['cyclonedx', 'spdx', 'cyclonedx-xml'];

type Json = Record<string, unknown>;

interface Part {
  ref: string;
  name: string;
  version?: string;
  type: string;
  group?: string;
  purl?: string;
  hash?: [string, string];
  licences: string[];
  vulns: { id: string; level: string }[];
  crypto?: Json;
  tags: string[];
}

interface Bill {
  id: string;
  name: string;
  version?: string;
  parts: Part[];
  /** Part ref to the parts it depends on. The described thing is `#root`. */
  needs: Map<string, string[]>;
}

const CDX_TYPES = new Set(['application', 'framework', 'library', 'container', 'platform', 'operating-system', 'device', 'device-driver', 'firmware', 'file', 'machine-learning-model', 'data', 'cryptographic-asset']);
const CRYPTO_ASSETS = ['algorithm', 'certificate', 'related-crypto-material', 'protocol'];

const prop = (e: Element, key: string): string | undefined => {
  const v = e.properties[key]?.[0];
  return typeof v === 'string' && v.trim() ? v.trim() : undefined;
};

/** The system that holds a bill: a system tagged `bill-of-materials`, or one that holds libraries. */
const roots = (model: Model): Element[] =>
  [...model.elements.values()].filter((e) => e.kind === 'system' && (e.tags.includes('bill-of-materials') || e.children.some((c) => model.elements.get(c)?.kind === 'library')));

const splitTitle = (title: string, version: string | undefined): { name: string; version?: string } => {
  if (version && title.endsWith(` ${version}`)) return { name: title.slice(0, -version.length - 1), version };
  const m = /^(.+) (\d[\w.+-]*)$/.exec(title);
  return version || !m ? { name: title, version } : { name: m[1]!, version: m[2] };
};

/** The cryptographic details the import wrote into a part's technology text, put back as CycloneDX cryptoProperties. */
function cryptoOf(asset: string, tech: string, tags: string[], refs: string[]): Json {
  const find = (re: RegExp) => re.exec(tech)?.[1];
  if (asset === 'algorithm') {
    const level = find(/(\d+) bit security/), quantum = find(/quantum level (\d+)/);
    return { assetType: 'algorithm', algorithmProperties: {
      ...(find(/primitive (\S+?)(?:,|$)/) ? { primitive: find(/primitive (\S+?)(?:,|$)/) } : {}),
      ...(find(/mode (\S+?)(?:,|$)/) ? { mode: find(/mode (\S+?)(?:,|$)/) } : {}),
      ...(level ? { classicalSecurityLevel: Number(level) } : {}),
      ...(quantum ? { nistQuantumSecurityLevel: Number(quantum) } : tags.includes('quantum-vulnerable') ? { nistQuantumSecurityLevel: 0 } : {}),
    } };
  }
  if (asset === 'certificate') {
    const expires = find(/expires (\d{4}-\d{2}-\d{2})/);
    return { assetType: 'certificate', certificateProperties: { ...(expires ? { notValidAfter: `${expires}T00:00:00Z` } : {}), ...(refs[0] ? { signatureAlgorithmRef: refs[0] } : {}) } };
  }
  if (asset === 'related-crypto-material') {
    const size = find(/(\d+) bit/), type = find(/^([a-z-]+)/);
    return { assetType: 'related-crypto-material', relatedCryptoMaterialProperties: { ...(type ? { type } : {}), ...(refs[0] ? { algorithmRef: refs[0] } : {}), ...(size ? { size: Number(size) } : {}) } };
  }
  const proto = /^protocol (\S+)(?: (\S+))?/.exec(tech);
  return { assetType: 'protocol', protocolProperties: { ...(proto?.[1] ? { type: proto[1] } : {}), ...(proto?.[2] ? { version: proto[2] } : {}), ...(refs.length ? { cryptoRefArray: refs } : {}) } };
}

function billOf(model: Model, root: Element): Bill {
  const within = (path: string) => path.startsWith(root.path + '.');
  const parts = [...model.elements.values()].filter((e) => within(e.path) && (e.kind === 'library' || e.kind === 'container' || e.kind === 'component'));
  const refOf = new Map(parts.map((p) => [p.path, p.path.slice(root.path.length + 1)]));
  const refs = new Map<string, string[]>(), needs = new Map<string, string[]>();
  const add = (m: Map<string, string[]>, k: string, v: string) => { const a = m.get(k) ?? []; if (!a.includes(v)) a.push(v); m.set(k, a); };
  const asset = (p: Element) => CRYPTO_ASSETS.find((a) => p.tags.includes(a));
  for (const r of model.relationships) {
    const from = refOf.get(r.source), to = refOf.get(r.target);
    if (r.flow || !from || !to || from === to) continue;
    const source = model.elements.get(r.source)!;
    if (asset(source) && relationType(r) === 'uses') add(refs, from, to);
    else add(needs, from, to);
  }
  for (const p of parts) if (p.tags.includes('direct')) add(needs, '#root', refOf.get(p.path)!);
  for (const r of model.relationships) if (r.source === root.path && refOf.has(r.target)) add(needs, '#root', refOf.get(r.target)!);
  const title = root.title ?? root.id;
  return {
    id: root.id, ...splitTitle(title, undefined), needs,
    parts: parts.map((p): Part => {
      const ref = refOf.get(p.path)!, kind = asset(p);
      // A cryptographic part's title may end in a number that is not a version (TLS 1.3), so only the other parts are split by guess.
      const { name, version } = kind ? { name: p.title ?? p.id, version: prop(p, 'x-version') } : splitTitle(p.title ?? p.id, prop(p, 'x-version'));
      const type = kind ? 'cryptographic-asset' : p.tags.includes('hardware') && !CDX_TYPES.has(p.tags[0]!) ? 'device' : CDX_TYPES.has(p.tags[0] ?? '') ? p.tags[0]! : p.kind === 'library' ? 'library' : 'container';
      const hash = prop(p, 'x-hash')?.split(/:(.*)/s);
      return {
        ref, name, version, type, purl: prop(p, 'x-purl'),
        group: kind ? undefined : p.technology,
        hash: hash && hash[1] ? [hash[0]!, hash[1]] : undefined,
        licences: (prop(p, 'x-licence') ?? '').split(', ').filter(Boolean),
        vulns: [...(prop(p, 'x-vulnerabilities') ?? '').matchAll(/([^,\s][^,(]*?) \(([^)]*)\)/g)].map((m) => ({ id: m[1]!, level: m[2]! })),
        crypto: kind ? cryptoOf(kind, p.technology ?? '', p.tags, refs.get(ref) ?? []) : undefined,
        tags: p.tags,
      };
    }),
  };
}

const hashed = (text: string): string => createHash('sha256').update(text).digest('hex');
const uuid = (text: string): string => { const h = hashed(text); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`; };
const SPDX_EXPRESSION = /^[A-Za-z0-9.+-]+(?: (?:AND|OR|WITH) [A-Za-z0-9.+-]+)*$/;

function cyclonedx(b: Bill): Json {
  const component = (p: Part): Json => ({
    type: p.type, 'bom-ref': p.ref, ...(p.group ? { group: p.group } : {}), name: p.name, ...(p.version ? { version: p.version } : {}),
    ...(p.hash ? { hashes: [{ alg: p.hash[0], content: p.hash[1] }] } : {}),
    ...(p.licences.length ? { licenses: p.licences.map((l) => (/ (AND|OR|WITH) /.test(l) ? { expression: l } : { license: SPDX_EXPRESSION.test(l) ? { id: l } : { name: l } })) } : {}),
    ...(p.purl ? { purl: p.purl } : {}), ...(p.crypto ? { cryptoProperties: p.crypto } : {}),
  });
  const dependencies = [['#root', b.needs.get('#root') ?? []] as const, ...b.parts.map((p) => [p.ref, b.needs.get(p.ref) ?? []] as const)];
  const vulnerabilities = new Map<string, { id: string; level: string; refs: string[] }>();
  for (const p of b.parts) for (const v of p.vulns) { const e = vulnerabilities.get(v.id) ?? { ...v, refs: [] }; e.refs.push(p.ref); vulnerabilities.set(v.id, e); }
  const body: Json = {
    bomFormat: 'CycloneDX', specVersion: '1.6', version: 1,
    metadata: { component: { type: 'application', 'bom-ref': b.id, name: b.name, ...(b.version ? { version: b.version } : {}) } },
    components: b.parts.map(component),
    dependencies: dependencies.map(([ref, dependsOn]) => ({ ref: ref === '#root' ? b.id : ref, dependsOn })),
    ...(vulnerabilities.size ? { vulnerabilities: [...vulnerabilities.values()].map((v) => ({ id: v.id, ratings: [{ severity: v.level }], affects: v.refs.map((ref) => ({ ref })) })) } : {}),
  };
  return { ...body, serialNumber: `urn:uuid:${uuid(JSON.stringify(body))}` };
}

const tag = (name: string, value: unknown, attrs = ''): string => (value === undefined ? '' : `<${name}${attrs}>${escapeXml(String(value))}</${name}>`);
/** An object as XML elements, in the order its keys were written. A list of references is a <cryptoRefArray> of <cryptoRef>. */
function elements(o: Json): string {
  return Object.entries(o).map(([k, v]) => (k === 'cryptoRefArray' ? `<cryptoRefArray>${(v as string[]).map((r) => tag('cryptoRef', r)).join('')}</cryptoRefArray>` : v && typeof v === 'object' ? `<${k}>${elements(v as Json)}</${k}>` : tag(k, v))).join('');
}

function cyclonedxXml(b: Bill): string {
  const doc = cyclonedx(b);
  const comp = (c: Json) => {
    const licences = (c.licenses as Json[] | undefined)?.map((l) => (l.expression ? tag('expression', l.expression) : `<license>${elements(l.license as Json)}</license>`)).join('');
    const hashes = (c.hashes as { alg: string; content: string }[] | undefined)?.map((h) => tag('hash', h.content, ` alg="${escapeXml(h.alg)}"`)).join('');
    return `<component type="${escapeXml(c.type as string)}" bom-ref="${escapeXml(c['bom-ref'] as string)}">${tag('group', c.group)}${tag('name', c.name)}${tag('version', c.version)}${hashes ? `<hashes>${hashes}</hashes>` : ''}${licences ? `<licenses>${licences}</licenses>` : ''}${tag('purl', c.purl)}${c.cryptoProperties ? `<cryptoProperties>${elements(c.cryptoProperties as Json)}</cryptoProperties>` : ''}</component>`;
  };
  const deps = (doc.dependencies as { ref: string; dependsOn: string[] }[]).map((d) => `<dependency ref="${escapeXml(d.ref)}">${d.dependsOn.map((r) => `<dependency ref="${escapeXml(r)}"/>`).join('')}</dependency>`).join('');
  const vulns = (doc.vulnerabilities as { id: string; ratings: { severity: string }[]; affects: { ref: string }[] }[] | undefined)?.map((v) => `<vulnerability>${tag('id', v.id)}<ratings><rating>${tag('severity', v.ratings[0]!.severity)}</rating></ratings><affects>${v.affects.map((a) => `<target>${tag('ref', a.ref)}</target>`).join('')}</affects></vulnerability>`).join('');
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<bom xmlns="http://cyclonedx.org/schema/bom/1.6" serialNumber="${doc.serialNumber}" version="1"><metadata>${comp((doc.metadata as { component: Json }).component)}</metadata><components>${(doc.components as Json[]).map((c) => comp(c)).join('')}</components><dependencies>${deps}</dependencies>${vulns ? `<vulnerabilities>${vulns}</vulnerabilities>` : ''}</bom>\n`;
  // One element to a line, so a person can read the file and a diff shows what changed. Text never holds a `<`, because it is escaped.
  return xml.replace(/(<\/(?:component|vulnerability|metadata|components|dependencies|vulnerabilities|dependency)>|<dependency ref="[^"]*"\/>|<bom [^>]*>)(?=<)/g, '$1\n');
}

function spdx(b: Bill, notes: MappingNote[]): Json {
  const id = (ref: string) => `SPDXRef-${ref.replace(/[^A-Za-z0-9.-]+/g, '-')}`;
  const extracted: Json[] = [];
  const licence = (l: string[]): string => {
    if (!l.length) return 'NOASSERTION';
    return l.map((x) => {
      if (SPDX_EXPRESSION.test(x)) return x;
      const ref = `LicenseRef-${slug(x)}`;
      if (!extracted.some((e) => e.licenseId === ref)) extracted.push({ licenseId: ref, extractedText: `The bill names this licence "${x}". The full text is not in the model.`, name: x });
      return ref;
    }).join(' AND ');
  };
  const pkg = (name: string, ref: string, version: string | undefined, licences: string[], extra: Json = {}): Json => ({
    name, SPDXID: id(ref), ...(version ? { versionInfo: version } : {}), downloadLocation: 'NOASSERTION', filesAnalyzed: false,
    licenseConcluded: licence(licences), licenseDeclared: licence(licences), copyrightText: 'NOASSERTION', ...extra,
  });
  const relationships = [{ spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: id(b.id) }];
  for (const [from, to] of [['#root', b.needs.get('#root') ?? []] as const, ...b.parts.map((p) => [p.ref, b.needs.get(p.ref) ?? []] as const)]) {
    for (const t of to) relationships.push({ spdxElementId: id(from === '#root' ? b.id : from), relationshipType: 'DEPENDS_ON', relatedSpdxElement: id(t) });
  }
  const crypto = b.parts.filter((p) => p.crypto).length;
  if (crypto) notes.push({ level: 'dropped', item: 'cryptographic assets', message: `SPDX 2.3 has no place for algorithms, keys, certificates or protocols, so ${crypto} cryptographic part${crypto === 1 ? ' was' : 's were'} written as plain packages without their properties; use cyclonedx for a cryptographic bill` });
  const body: Json = {
    spdxVersion: 'SPDX-2.3', dataLicense: 'CC0-1.0', SPDXID: 'SPDXRef-DOCUMENT', name: `${b.name} bill of materials`,
    creationInfo: { created: '1970-01-01T00:00:00Z', creators: ['Tool: topologue'] },
    packages: [pkg(b.name, b.id, b.version, []), ...b.parts.map((p) => pkg(p.name, p.ref, p.version, p.licences, {
      ...(p.purl || p.vulns.length ? { externalRefs: [
        ...(p.purl ? [{ referenceCategory: 'PACKAGE-MANAGER', referenceType: 'purl', referenceLocator: p.purl }] : []),
        ...p.vulns.map((v) => ({ referenceCategory: 'SECURITY', referenceType: 'advisory', referenceLocator: `https://nvd.nist.gov/vuln/detail/${encodeURIComponent(v.id)}`, comment: `${v.id}, severity ${v.level}` })),
      ] } : {}),
    }))],
    relationships, ...(extracted.length ? { hasExtractedLicensingInfos: extracted } : {}),
  };
  return { ...body, documentNamespace: `https://spdx.org/spdxdocs/${slug(b.id)}-${uuid(JSON.stringify(body))}` };
}

/** Writes a bill of materials for each system that holds parts. A workspace with none gives no files and a note that says so. */
export function toBom(model: Model, format: BomFormat): ExportResult {
  const notes: MappingNote[] = [], files: Record<string, string> = {};
  const found = roots(model);
  if (!found.length) notes.push({ level: 'info', item: format, message: 'no system holds parts (a library element, or the tag bill-of-materials), so there is no bill to write' });
  for (const root of found) {
    const bill = billOf(model, root), name = `${root.path.replace(/\./g, '-')}`;
    if (format === 'cyclonedx') files[`${name}.cdx.json`] = JSON.stringify(cyclonedx(bill), null, 2) + '\n';
    else if (format === 'spdx') files[`${name}.spdx.json`] = JSON.stringify(spdx(bill, notes), null, 2) + '\n';
    else files[`${name}.cdx.xml`] = cyclonedxXml(bill);
  }
  return { files, notes };
}
