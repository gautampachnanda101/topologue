/**
 * CycloneDX in its XML form, turned into the same plain object the JSON form reads as, so the import has one path.
 * Only the parts a bill needs are read: the described thing, components, licences, cryptographic properties, the dependency
 * graph and the vulnerabilities. The XML reader refuses a DOCTYPE and custom entities (see xml.ts).
 */
import { parseXml, type XNode } from './xml.js';

const NUMERIC = new Set(['classicalSecurityLevel', 'nistQuantumSecurityLevel', 'size']);
const kid = (n: XNode, name: string): XNode | undefined => n.kids.find((k) => k.name === name);
const val = (n: XNode, name: string): string | undefined => kid(n, name)?.text || undefined;

/** An element as a plain value: text for a leaf, an object for the rest. A cryptoRefArray is a list of references. */
function plain(n: XNode): unknown {
  if (n.name === 'cryptoRefArray') return n.kids.map((k) => k.text);
  if (!n.kids.length && !Object.keys(n.attrs).length) return NUMERIC.has(n.name) && /^\d+$/.test(n.text) ? Number(n.text) : n.text;
  const out: Record<string, unknown> = { ...n.attrs };
  for (const k of n.kids) out[k.name] = plain(k);
  return out;
}

function component(c: XNode): Record<string, unknown> {
  const out: Record<string, unknown> = { type: c.attrs.type, 'bom-ref': c.attrs['bom-ref'] };
  for (const k of ['name', 'version', 'group', 'purl']) out[k] = val(c, k);
  for (const k of ['supplier', 'manufacturer']) { const n = kid(c, k); if (n) out[k] = { name: val(n, 'name') }; }
  const hashes = kid(c, 'hashes');
  if (hashes) out.hashes = hashes.kids.map((h) => ({ alg: h.attrs.alg, content: h.text }));
  const licences = kid(c, 'licenses');
  if (licences) out.licenses = licences.kids.map((l) => (l.name === 'expression' ? { expression: l.text } : { license: { id: val(l, 'id'), name: val(l, 'name') } }));
  const crypto = kid(c, 'cryptoProperties');
  if (crypto) out.cryptoProperties = plain(crypto);
  return out;
}

/** The root element of a CycloneDX XML file, as the object the JSON form would give. Throws an Error that says what is wrong. */
export function cyclonedxFromXml(source: string): Record<string, unknown> {
  const root = parseXml(source);
  if (root.name !== 'bom') throw new Error(`the XML is not a CycloneDX bill: its first element is <${root.name}>, not <bom>`);
  const meta = kid(root, 'metadata'), top = meta && kid(meta, 'component');
  const vulnerabilities = (kid(root, 'vulnerabilities')?.kids ?? []).map((v) => ({
    id: val(v, 'id'),
    ratings: (kid(v, 'ratings')?.kids ?? []).map((r) => ({ severity: val(r, 'severity') })),
    affects: (kid(v, 'affects')?.kids ?? []).map((t) => ({ ref: val(t, 'ref') })),
  }));
  return {
    bomFormat: 'CycloneDX',
    specVersion: root.attrs.xmlns?.match(/bom\/(\d+\.\d+)/)?.[1],
    metadata: { component: top ? component(top) : undefined },
    components: (kid(root, 'components')?.kids ?? []).map(component),
    dependencies: (kid(root, 'dependencies')?.kids ?? []).map((d) => ({ ref: d.attrs.ref, dependsOn: d.kids.map((x) => x.attrs.ref) })),
    vulnerabilities,
  };
}
