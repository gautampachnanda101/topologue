import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources, loadWorkspace } from '@topologue/core';
import { BOM_FORMATS, exportModel, importBom } from '../index.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const example = (name: string, file: string) => readFileSync(join(repo, 'examples', name, file), 'utf8');
const model = (name: string) => loadWorkspace(join(repo, 'examples', name));
const only = (name: string, format: (typeof BOM_FORMATS)[number]) => { const r = exportModel(model(name), format); return { ...r, text: Object.values(r.files)[0]!, file: Object.keys(r.files)[0]! }; };

describe('writing a bill of materials from a workspace', () => {
  it('writes one file for each format, named for the system', () => {
    assert.deepEqual(BOM_FORMATS, ['cyclonedx', 'spdx', 'cyclonedx-xml']);
    assert.equal(only('software-bill', 'cyclonedx').file, 'orders-service.cdx.json');
    assert.equal(only('software-bill', 'spdx').file, 'orders-service.spdx.json');
    assert.equal(only('software-bill', 'cyclonedx-xml').file, 'orders-service.cdx.xml');
  });

  it('writes the same bytes every time, with no clock in it', () => {
    for (const f of BOM_FORMATS) assert.equal(only('software-bill', f).text, only('software-bill', f).text);
    const json = JSON.parse(only('software-bill', 'cyclonedx').text);
    assert.match(json.serialNumber, /^urn:uuid:[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-a[0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.equal(json.metadata.timestamp, undefined);
  });

  it('writes what a bill read in gives back as the same bill: JSON, XML, software and cryptographic', () => {
    const original = importBom(example('software-bill', 'sbom.cdx.json'), { owner: 'supply-chain' }).topo;
    assert.equal(importBom(only('software-bill', 'cyclonedx').text, { owner: 'supply-chain' }).topo, original);
    assert.equal(importBom(only('software-bill', 'cyclonedx-xml').text, { owner: 'supply-chain' }).topo, original);
    const crypto = importBom(example('crypto-bill', 'cbom.cdx.json'), { owner: 'security' }).topo;
    assert.equal(importBom(only('crypto-bill', 'cyclonedx').text, { owner: 'security' }).topo, crypto);
    assert.equal(importBom(only('crypto-bill', 'cyclonedx-xml').text, { owner: 'security' }).topo, crypto);
  });

  it('writes SPDX with packages, licences, dependencies and the vulnerabilities as advisory links', () => {
    const doc = JSON.parse(only('software-bill', 'spdx').text);
    assert.equal(doc.spdxVersion, 'SPDX-2.3');
    assert.equal(doc.creationInfo.created, '1970-01-01T00:00:00Z');
    assert.match(doc.documentNamespace, /^https:\/\/spdx\.org\/spdxdocs\/orders-service-[0-9a-f-]{36}$/);
    assert.equal(doc.packages.length, 12);
    assert.deepEqual(doc.relationships[0], { spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: 'SPDXRef-orders-service' });
    const cookie = doc.packages.find((p: { name: string }) => p.name === 'cookie');
    assert.equal(cookie.licenseConcluded, 'MIT');
    assert.deepEqual(cookie.externalRefs.map((r: { referenceType: string }) => r.referenceType), ['purl', 'advisory']);
    assert.match(cookie.externalRefs[1].comment, /CVE-2024-47764, severity low/);
    assert.equal(importBom(JSON.stringify(doc)).imported, 11);
  });

  it('says that SPDX cannot hold cryptographic assets, and does not say it for a software bill', () => {
    const r = only('crypto-bill', 'spdx');
    assert.deepEqual(r.notes.map((n) => n.level), ['dropped']);
    assert.match(r.notes[0]!.message, /so 8 cryptographic parts were written as plain packages/);
    assert.deepEqual(only('software-bill', 'spdx').notes, []);
  });

  it('writes no files, and says why, when no system holds parts', () => {
    const none = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n  version 1\n}\nsystem s "S" {\n}\n' }, '/w/workspace.topo');
    const r = exportModel(none, 'cyclonedx');
    assert.deepEqual(r.files, {});
    assert.match(r.notes[0]!.message, /no system holds parts/);
  });
});

const hand = loadSources({ '/w/workspace.topo': `workspace w "W" {
  version 1
}
system shop "Shop 1.2" {
  tags [bill-of-materials]
  library a "alpha 1.0" {
    tags [library]
    technology "org.acme"
    x-version "1.0"
    x-licence "MIT, Custom Licence, GPL-2.0-only OR MIT"
    x-purl "pkg:npm/alpha@1.0"
    x-hash "SHA-256:abc:def"
    x-vulnerabilities "CVE-1 (high), CVE-2 (low)"
  }
  library b "beta" {
    x-licence "Apache-2.0"
    x-hash "nocolon"
    tags [direct]
  }
  container c "chip 9" {
    tags [hardware, firmware-x]
  }
  container d "plain"
  container e "svc 2.0" {
    tags [operating-system]
    x-version "2.0"
  }
  component f "comp"
  container g "AES" {
    tags [algorithm, quantum-vulnerable]
    technology "primitive ae, mode gcm, 128 bit security, not quantum safe"
  }
  container h "Cert" {
    tags [certificate]
    technology "certificate, expires 2030-01-02"
  }
  container i "Key" {
    tags [related-crypto-material]
    technology "secret-key, 256 bit"
  }
  container j "TLS" {
    tags [protocol]
    technology "protocol tls 1.3"
  }
  container k "Bare protocol" {
    tags [protocol]
    technology "x"
  }
  container l "Bare algorithm" {
    tags [algorithm]
  }
  container m "Bare certificate" {
    tags [certificate]
  }
  container n "Bare key" {
    tags [related-crypto-material]
  }
}
shop.a -> shop.b "needs"
shop.g -> shop.g "itself"
shop.h -> shop.g "signed with" type=uses
shop.i -> shop.g "made for" type=uses
shop.j -> shop.g "uses" type=uses
shop.j -> shop.h "uses" type=uses
shop -> shop.a "contains" type=depends-on
shop.c -> shop.d "feeds" type=depends-on
` }, '/w/workspace.topo');

describe('writing a bill from a workspace written by hand', () => {
  const bare = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n  version 1\n}\nsystem plain {\n  tags [bill-of-materials]\n  library lib {\n    x-vulnerabilities "CVE-3 (low)"\n  }\n  container algo {\n    tags [algorithm]\n  }\n}\n' }, '/w/workspace.topo');

  it('names the system and its parts by id when they have no title, and writes a vulnerability that has no address', () => {
    const doc = JSON.parse(exportModel(bare, 'cyclonedx').files['plain.cdx.json']!);
    assert.equal(doc.metadata.component.name, 'plain');
    assert.deepEqual(doc.components.map((c: { name: string }) => c.name), ['lib', 'algo']);
    const spdxRefs = JSON.parse(exportModel(bare, 'spdx').files['plain.spdx.json']!).packages.find((p: { name: string }) => p.name === 'lib').externalRefs;
    assert.deepEqual(spdxRefs.map((r: { referenceType: string }) => r.referenceType), ['advisory']);
  });

  const cdx = JSON.parse(exportModel(hand, 'cyclonedx').files['shop.cdx.json']!);
  const comp = (ref: string) => cdx.components.find((c: { 'bom-ref': string }) => c['bom-ref'] === ref);

  it('splits a name and version from the title, the version property or a trailing version', () => {
    assert.deepEqual(cdx.metadata.component, { type: 'application', 'bom-ref': 'shop', name: 'Shop', version: '1.2' });
    assert.deepEqual([comp('a').name, comp('a').version], ['alpha', '1.0']);
    assert.deepEqual([comp('b').name, comp('b').version], ['beta', undefined]);
    assert.deepEqual([comp('e').name, comp('e').version], ['svc', '2.0']);
  });

  it('chooses a component type from the tags and the kind', () => {
    assert.deepEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g'].map((r) => comp(r).type), ['library', 'library', 'device', 'container', 'operating-system', 'container', 'cryptographic-asset']);
  });

  it('writes licences as ids, names or expressions, and the hash, address and vulnerabilities', () => {
    assert.deepEqual(comp('a').licenses, [{ license: { id: 'MIT' } }, { license: { name: 'Custom Licence' } }, { expression: 'GPL-2.0-only OR MIT' }]);
    assert.deepEqual(comp('a').hashes, [{ alg: 'SHA-256', content: 'abc:def' }]);
    assert.equal(comp('b').hashes, undefined, 'a hash with no algorithm is not written');
    assert.equal(comp('a').purl, 'pkg:npm/alpha@1.0');
    assert.equal(comp('a').group, 'org.acme');
    assert.deepEqual(cdx.vulnerabilities.map((v: { id: string; ratings: unknown }) => [v.id, v.ratings]), [['CVE-1', [{ severity: 'high' }]], ['CVE-2', [{ severity: 'low' }]]]);
  });

  it('writes cryptographic properties from the technology text, and what a part uses as references', () => {
    assert.deepEqual(comp('g').cryptoProperties.algorithmProperties, { primitive: 'ae', mode: 'gcm', classicalSecurityLevel: 128, nistQuantumSecurityLevel: 0 });
    assert.deepEqual(comp('h').cryptoProperties.certificateProperties, { notValidAfter: '2030-01-02T00:00:00Z', signatureAlgorithmRef: 'g' });
    assert.deepEqual(comp('i').cryptoProperties.relatedCryptoMaterialProperties, { type: 'secret-key', algorithmRef: 'g', size: 256 });
    assert.deepEqual(comp('j').cryptoProperties.protocolProperties, { type: 'tls', version: '1.3', cryptoRefArray: ['g', 'h'] });
    assert.deepEqual(comp('k').cryptoProperties.protocolProperties, {});
    assert.deepEqual(comp('l').cryptoProperties.algorithmProperties, {});
    assert.deepEqual(comp('m').cryptoProperties.certificateProperties, {});
    assert.deepEqual(comp('n').cryptoProperties.relatedCryptoMaterialProperties, {});
  });

  it('writes dependencies from arrows between parts, and the direct ones from the system', () => {
    const deps = Object.fromEntries(cdx.dependencies.map((d: { ref: string; dependsOn: string[] }) => [d.ref, d.dependsOn]));
    assert.deepEqual(deps.shop, ['b', 'a']);
    assert.deepEqual(deps.a, ['b']);
    assert.deepEqual(deps.c, ['d']);
    assert.deepEqual(deps.g, [], 'an arrow from a part to itself is not a dependency');
    assert.deepEqual(deps.h, [], 'a part with nothing it depends on is still listed');
  });

  it('writes SPDX licences as ids, expressions or extracted licence references, and NOASSERTION for none', () => {
    const r = exportModel(hand, 'spdx');
    const doc = JSON.parse(r.files['shop.spdx.json']!);
    const alpha = doc.packages.find((p: { name: string }) => p.name === 'alpha');
    assert.equal(alpha.licenseConcluded, 'MIT AND LicenseRef-custom-licence AND GPL-2.0-only OR MIT');
    assert.deepEqual(doc.hasExtractedLicensingInfos.map((x: { licenseId: string }) => x.licenseId), ['LicenseRef-custom-licence']);
    assert.equal(doc.packages.find((p: { name: string }) => p.name === 'plain').licenseConcluded, 'NOASSERTION');
    assert.match(r.notes[0]!.message, /so 8 cryptographic parts were/);
  });

  it('says "part was" for a single cryptographic part, and reuses an extracted licence', () => {
    const one = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n  version 1\n}\nsystem s "S" {\n  tags [bill-of-materials]\n  library x "x" {\n    x-licence "Odd one"\n  }\n  library y "y" {\n    x-licence "Odd one"\n  }\n  container k "K" {\n    tags [algorithm]\n  }\n}\n' }, '/w/workspace.topo');
    const r = exportModel(one, 'spdx');
    assert.match(r.notes[0]!.message, /so 1 cryptographic part was written/);
    assert.equal(JSON.parse(r.files['s.spdx.json']!).hasExtractedLicensingInfos.length, 1);
  });

  it('writes licence expressions, hashes and cryptographic properties in XML', () => {
    const text = exportModel(hand, 'cyclonedx-xml').files['shop.cdx.xml']!;
    assert.match(text, /<expression>GPL-2\.0-only OR MIT<\/expression>/);
    assert.match(text, /<license><name>Custom Licence<\/name><\/license>/);
    assert.match(text, /<hash alg="SHA-256">abc:def<\/hash>/);
    assert.match(text, /<cryptoRefArray><cryptoRef>g<\/cryptoRef><cryptoRef>h<\/cryptoRef><\/cryptoRefArray>/);
    assert.match(text, /<nistQuantumSecurityLevel>0<\/nistQuantumSecurityLevel>/);
  });

  it('writes XML that escapes what the model says', () => {
    const evil = loadSources({ '/w/workspace.topo': 'workspace w "W" {\n  version 1\n}\nsystem s "S" {\n  tags [bill-of-materials]\n  library x "a<b>&\\"c" {\n    x-licence "L<1> & \\"q\\""\n    x-hash "SHA<1>:ff"\n  }\n}\n' }, '/w/workspace.topo');
    const text = exportModel(evil, 'cyclonedx-xml').files['s.cdx.xml']!;
    assert.match(text, /<name>a&lt;b&gt;&amp;&quot;c<\/name>/);
    assert.match(text, /alg="SHA&lt;1&gt;"/);
    assert.doesNotMatch(text, /<b>/);
  });
});
