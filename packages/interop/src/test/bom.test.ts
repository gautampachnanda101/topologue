import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { check, loadSources } from '@topologue/core';
import { importBom, slug } from '../index.js';

const read = (topo: string) => loadSources({ '/w/workspace.topo': topo }, '/w/workspace.topo');
const problems = (topo: string) => check(read(topo)).map((d) => `${d.severity} ${d.message}`);

const sbom = {
  bomFormat: 'CycloneDX', specVersion: '1.6',
  metadata: { component: { 'bom-ref': 'app', type: 'application', name: 'Orders App', version: '2.0' } },
  components: [
    { 'bom-ref': 'a', type: 'library', name: 'alpha', version: '1.0', group: 'org.example', purl: 'pkg:npm/alpha@1.0', licenses: [{ license: { id: 'MIT' } }, { license: { name: 'Custom Licence' } }, { expression: 'MIT OR Apache-2.0' }, { license: {} }] },
    { 'bom-ref': 'b', type: 'framework', name: 'beta', supplier: { name: 'Beta Inc' } },
    { type: 'file', name: 'gamma', purl: 'pkg:generic/gamma' },
    { type: 'operating-system', name: 'delta' },
    { type: 'library', name: 'alpha', version: '1.0' },
    { 'bom-ref': 'x', type: 'library' },
    { 'bom-ref': 'far', type: 'library', name: '7zip', version: '9' },
    { name: 'epsilon' },
  ],
  dependencies: [
    { ref: 'app', dependsOn: ['a', 'pkg:generic/gamma', 'missing'] },
    { ref: 'a', dependsOn: ['b'] },
    { ref: 'b', dependsOn: ['far', 'b'] },
    { dependsOn: ['a'] },
  ],
  vulnerabilities: [
    { id: 'CVE-1', ratings: [{ severity: 'high' }], affects: [{ ref: 'b' }, {}] },
    { id: 'CVE-2', affects: [{ ref: 'b' }] },
    { ratings: [{}], affects: [{ ref: 'a' }] },
  ],
};
const bom = (extra: object = {}) => JSON.stringify({ ...sbom, ...extra });

describe('reading a CycloneDX software bill of materials', () => {
  const done = importBom(bom());

  it('names the format and counts the parts it read and kept', () => {
    assert.equal(done.format, 'CycloneDX 1.6');
    assert.equal(done.components, 7, 'a part with no name is skipped');
    assert.equal(done.imported, 7);
    assert.deepEqual(done.notes, []);
  });

  it('writes a workspace that loads with only the missing-owner warning', () => {
    assert.deepEqual(problems(done.topo), ["warning system 'orders-app' has no owner (add 'owner <pod>')"]);
  });

  it('writes a system for what the bill describes and one element for each part', () => {
    assert.match(done.topo, /^\/\/ Imported from a CycloneDX 1\.6 software bill of materials by topo import\. Parts: 7\.$/m);
    assert.match(done.topo, /^workspace orders-app-bom "Orders App bill of materials" \{$/m);
    assert.match(done.topo, /^system orders-app "Orders App 2\.0" "Parts and dependencies from a CycloneDX 1\.6 software bill of materials" \{$/m);
    assert.match(done.topo, /^ {2}library alpha-1-0 "alpha 1\.0" \{$/m);
    assert.match(done.topo, /^ {2}library beta "beta" \{$/m);
    assert.match(done.topo, /^ {2}container delta "delta" \{$/m);
    assert.match(done.topo, /^ {2}library alpha-1-0-2 "alpha 1\.0" \{$/m, 'two parts with the same name get different ids');
    assert.match(done.topo, /^ {2}library c-7zip-9 "7zip 9" \{$/m, 'an id starts with a letter');
  });

  it('turns licences, vulnerabilities, versions and addresses into tags and properties', () => {
    assert.match(done.topo, /tags \[library, licence-mit, licence-custom-licence, licence-mit-or-apache-2-0, vulnerable, severity-unknown, unknown, direct\]/);
    assert.match(done.topo, /x-licence "MIT, Custom Licence, MIT OR Apache-2\.0"/);
    assert.match(done.topo, /x-purl "pkg:npm\/alpha@1\.0"/);
    assert.match(done.topo, /x-version "1\.0"/);
    assert.match(done.topo, /technology "org\.example"/);
    assert.match(done.topo, /technology "Beta Inc"/);
    assert.match(done.topo, /tags \[framework, vulnerable, severity-high, severity-unknown, cve-1, cve-2\]/);
    assert.match(done.topo, /x-vulnerabilities "CVE-1 \(high\), CVE-2 \(unknown\)"/);
    assert.match(done.topo, /vulnerable, severity-unknown, unknown, direct\]/, 'a vulnerability with no id and no rating still marks the part');
  });

  it('writes a typed connection for each dependency and marks what the described thing uses directly', () => {
    assert.match(done.topo, /^orders-app\.alpha-1-0 -> orders-app\.beta "depends on" type=depends-on$/m);
    assert.match(done.topo, /^orders-app\.beta -> orders-app\.c-7zip-9 "depends on" type=depends-on$/m);
    assert.equal(done.topo.match(/->/g)!.length, 2, 'nothing from the root, to a part that is not there, or to itself');
    assert.match(done.topo, /^ {2}library gamma "gamma" \{\n {4}tags \[file, direct\]/m);
  });

  it('follows only as many steps as asked, and says what it left out', () => {
    const one = importBom(bom(), { depth: 1 });
    assert.equal(one.imported, 2);
    assert.deepEqual(one.notes, [{ level: 'dropped', item: 'parts', message: '5 of 7 parts are more than 1 step from Orders App, so they were left out' }]);
    assert.equal(importBom(bom(), { depth: 2 }).notes[0]!.message, '4 of 7 parts are more than 2 steps from Orders App, so they were left out');
    assert.equal(importBom(bom(), { depth: 9 }).notes[0]!.message, '3 of 7 parts are more than 9 steps from Orders App, so they were left out');
  });

  it('keeps every part, reached or not, when no depth is asked for', () => {
    assert.equal(importBom(bom()).imported, 7);
  });

  it('keeps every part when the file does not say what the described thing depends on', () => {
    const flat = importBom(bom({ dependencies: [] }), { depth: 1 });
    assert.equal(flat.imported, 7);
    assert.equal(flat.notes[0]!.item, 'depth');
    assert.equal(importBom(bom({ dependencies: [] })).notes.length, 0);
    assert.equal(importBom(bom({ dependencies: [{ ref: 'a', dependsOn: ['b'] }] }), { depth: 1 }).imported, 7);
  });

  it('uses the system id and owner it is given', () => {
    const o = importBom(bom(), { system: 'shop', owner: 'platform.team' });
    assert.match(o.topo, /^system shop "Orders App 2\.0"/m);
    assert.match(o.topo, /^ {2}owner platform\.team$/m);
    assert.match(o.topo, /^workspace shop-bom /m);
  });

  it('falls back to a name for a bill with no described thing', () => {
    const bare = importBom(JSON.stringify({ bomFormat: 'CycloneDX', components: [{ type: 'library', name: 'only', licenses: 'x', vulnerabilities: 3 }], vulnerabilities: 'x', dependencies: 'x' }));
    assert.match(bare.topo, /^system bill-of-materials "bill-of-materials" "Parts and dependencies from a CycloneDX software bill of materials"/m);
    assert.equal(bare.imported, 1);
  });

  it('never lets a name from the file break out of its string, and gives a part a safe id', () => {
    const hostile = importBom(JSON.stringify({ bomFormat: 'CycloneDX', metadata: { component: { name: 'x" {\n} system evil "' } }, components: [{ 'bom-ref': 'h', type: 'library', name: 'a"b\n}\nsystem evil "Evil" {', licenses: [{ license: { id: 'MIT"]\nx' } }] }] }));
    assert.deepEqual(problems(hostile.topo), ["warning system 'x-system-evil' has no owner (add 'owner <pod>')"]);
    const m = read(hostile.topo);
    assert.equal([...m.elements.values()].filter((e) => e.kind === 'system').length, 1);
    assert.equal([...m.elements.values()].filter((e) => e.kind === 'library').length, 1);
  });
});

describe('reading a CycloneDX cryptographic bill of materials', () => {
  const cbom = {
    bomFormat: 'CycloneDX', specVersion: '1.6',
    metadata: { component: { 'bom-ref': 'gw', type: 'application', name: 'gateway' } },
    components: [
      { 'bom-ref': 'aes', type: 'cryptographic-asset', name: 'AES-256-GCM', cryptoProperties: { assetType: 'algorithm', algorithmProperties: { primitive: 'ae', mode: 'gcm', classicalSecurityLevel: 256 } } },
      { 'bom-ref': 'md5', type: 'cryptographic-asset', name: 'MD5', cryptoProperties: { assetType: 'algorithm', algorithmProperties: { primitive: 'hash', classicalSecurityLevel: 64 } } },
      { 'bom-ref': 'sha1', type: 'cryptographic-asset', name: 'SHA-1', cryptoProperties: { assetType: 'algorithm', algorithmProperties: {} } },
      { 'bom-ref': 'small', type: 'cryptographic-asset', name: 'Homemade', cryptoProperties: { assetType: 'algorithm', algorithmProperties: { classicalSecurityLevel: 80 } } },
      { 'bom-ref': 'unknown', type: 'cryptographic-asset', name: 'Mystery', cryptoProperties: { assetType: 'algorithm' } },
      { 'bom-ref': 'cert', type: 'cryptographic-asset', name: 'gw.example.com', cryptoProperties: { assetType: 'certificate', certificateProperties: { notValidAfter: '2027-01-31T00:00:00Z', signatureAlgorithmRef: 'aes' } } },
      { 'bom-ref': 'cert2', type: 'cryptographic-asset', name: 'bare cert', cryptoProperties: { assetType: 'certificate' } },
      { 'bom-ref': 'key', type: 'cryptographic-asset', name: 'Data key', cryptoProperties: { assetType: 'related-crypto-material', relatedCryptoMaterialProperties: { type: 'secret-key', size: 256, algorithmRef: 'aes' } } },
      { 'bom-ref': 'key2', type: 'cryptographic-asset', name: 'Other key', cryptoProperties: { assetType: 'related-crypto-material' } },
      { 'bom-ref': 'tls', type: 'cryptographic-asset', name: 'TLS 1.3', cryptoProperties: { assetType: 'protocol', protocolProperties: { type: 'tls', version: '1.3', cryptoRefArray: ['aes', 'cert', 'nope', 4] } } },
      { 'bom-ref': 'tls2', type: 'cryptographic-asset', name: 'bare proto', cryptoProperties: { assetType: 'protocol' } },
    ],
    dependencies: [{ ref: 'gw', dependsOn: ['tls'] }],
  };
  const done = importBom(JSON.stringify(cbom));

  it('writes a cryptographic bill, with a shape and a description for each kind of asset', () => {
    assert.match(done.topo, /cryptographic bill of materials/);
    assert.match(done.topo, /technology "primitive ae, 256 bit security, mode gcm"/);
    assert.match(done.topo, /container gw-example-com "gw\.example\.com" \{\n {4}shape certificate\n {4}technology "certificate, expires 2027-01-31"/);
    assert.match(done.topo, /shape key\n {4}technology "secret-key, 256 bit"/);
    assert.match(done.topo, /shape key\n {4}technology "key"\n/);
    assert.match(done.topo, /technology "certificate"\n/);
    assert.match(done.topo, /technology "protocol tls 1\.3"/);
    assert.match(done.topo, /technology "protocol"\n/);
    assert.match(done.topo, /container mystery "Mystery" \{\n {4}shape lock\n {4}tags \[algorithm\]/);
  });

  it('tags a weak algorithm by name or by strength so a rule can deny it', () => {
    const weak = [...done.topo.matchAll(/container (\S+) .*\{\n(?: {4}.*\n)*? {4}tags \[([^\]]*)\]/g)].filter((m) => m[2]!.includes('weak-crypto')).map((m) => m[1]);
    assert.deepEqual(weak, ['md5', 'sha-1', 'homemade']);
  });

  it('writes what each part uses, once, and keeps what the described thing reaches only by use', () => {
    assert.equal(done.imported, 11, 'every part, when no depth is asked for');
    const near = importBom(JSON.stringify(cbom), { depth: 1 });
    assert.equal(near.imported, 3, 'the described thing reaches tls, and tls uses aes and cert, and cert uses aes');
    assert.match(near.topo, /^gateway\.tls-1-3 -> gateway\.aes-256-gcm "uses" type=uses$/m);
    assert.match(near.topo, /^gateway\.gw-example-com -> gateway\.aes-256-gcm "uses" type=uses$/m);
    assert.match(near.topo, /^gateway\.tls-1-3 -> gateway\.gw-example-com "uses" type=uses$/m);
    assert.equal(near.topo.match(/->/g)!.length, 3);
  });

  it('says how each algorithm stands against a quantum computer, when the bill says', () => {
    const q = (level: unknown) => importBom(JSON.stringify({ bomFormat: 'CycloneDX', components: [{ type: 'cryptographic-asset', name: 'Alg', cryptoProperties: { assetType: 'algorithm', algorithmProperties: { nistQuantumSecurityLevel: level } } }] })).topo;
    assert.match(q(3), /technology "quantum level 3"\n {4}tags \[algorithm, quantum-safe\]/);
    assert.match(q(0), /technology "not quantum safe"\n {4}tags \[algorithm, quantum-vulnerable\]/);
    assert.match(q('x'), /container alg "Alg" \{\n {4}shape lock\n {4}tags \[algorithm\]/, 'a bill that does not say is not guessed at');
  });

  it('writes the version of a protocol as a tag and tags SSL and old TLS as weak', () => {
    const p = (type: unknown, version: unknown) => importBom(JSON.stringify({ bomFormat: 'CycloneDX', components: [{ type: 'cryptographic-asset', name: 'P', cryptoProperties: { assetType: 'protocol', protocolProperties: { type, version } } }] })).topo;
    assert.match(p('tls', '1.3'), /tags \[protocol, tls-1-3\]/);
    assert.match(p('tls', '1.0'), /tags \[protocol, tls-1-0, weak-crypto\]/);
    assert.match(p('ssl', '3.0'), /tags \[protocol, ssl-3-0, weak-crypto\]/);
    assert.match(p('ipsec', undefined), /tags \[protocol, ipsec\]/);
    assert.match(p(undefined, '1.3'), /tags \[protocol\]/);
  });

  it('checks as a workspace, and a rule on the weak tag fires', () => {
    const all = importBom(JSON.stringify({ ...cbom, dependencies: [] }), { owner: 'sec' });
    const rule = `team sec "Sec"\nrule no-weak "No weak algorithm" {\n  deny element where tags contains weak-crypto\n  severity error\n}\n`;
    assert.deepEqual(problems(all.topo + rule).sort(), [
      'error No weak algorithm: gateway.homemade', 'error No weak algorithm: gateway.md5', 'error No weak algorithm: gateway.sha-1',
    ]);
  });
});

describe('reading an SPDX software bill of materials', () => {
  const spdx = {
    spdxVersion: 'SPDX-2.3', name: 'Doc',
    documentDescribes: ['SPDXRef-app'],
    packages: [
      { SPDXID: 'SPDXRef-app', name: 'app', versionInfo: '1.0' },
      { SPDXID: 'SPDXRef-a', name: 'a', versionInfo: '2', licenseConcluded: 'NOASSERTION', licenseDeclared: 'Apache-2.0', supplier: 'Organization: Acme', externalRefs: [{ referenceType: 'purl', referenceLocator: 'pkg:npm/a@2' }, { referenceType: 'cpe23Type', referenceLocator: 'x' }] },
      { SPDXID: 'SPDXRef-b', name: 'b', licenseConcluded: 'NONE', externalRefs: [{ referenceType: 'purl' }] },
      { SPDXID: 'SPDXRef-c', name: 'c', licenseConcluded: 'MIT' },
      { name: 'no id' },
    ],
    relationships: [
      { spdxElementId: 'SPDXRef-app', relationshipType: 'DEPENDS_ON', relatedSpdxElement: 'SPDXRef-a' },
      { spdxElementId: 'SPDXRef-b', relationshipType: 'DEPENDENCY_OF', relatedSpdxElement: 'SPDXRef-a' },
      { spdxElementId: 'SPDXRef-c', relationshipType: 'DEV_DEPENDENCY_OF', relatedSpdxElement: 'SPDXRef-app' },
      { spdxElementId: 'SPDXRef-DOCUMENT', relationshipType: 'DESCRIBES', relatedSpdxElement: 'SPDXRef-app' },
      { spdxElementId: 'SPDXRef-a', relationshipType: 'GENERATED_FROM', relatedSpdxElement: 'SPDXRef-b' },
      { spdxElementId: 'SPDXRef-a', relationshipType: 'AMENDS', relatedSpdxElement: 'SPDXRef-b' },
      { spdxElementId: 'SPDXRef-a', relationshipType: 'GENERATED_FROM', relatedSpdxElement: 'SPDXRef-c' },
      { spdxElementId: 'SPDXRef-a' },
    ],
  };
  const done = importBom(JSON.stringify(spdx));

  it('reads packages, licences, addresses and suppliers', () => {
    assert.equal(done.format, 'SPDX 2.3');
    assert.equal(done.imported, 3);
    assert.match(done.topo, /system app "app 1\.0" "Parts and dependencies from a SPDX 2\.3 software bill of materials"/);
    assert.match(done.topo, /library a-2 "a 2" \{\n {4}technology "Acme"\n {4}tags \[library, licence-apache-2-0, direct\]\n {4}x-licence "Apache-2\.0"\n {4}x-purl "pkg:npm\/a@2"\n {4}x-version "2"/);
    assert.match(done.topo, /library b "b" \{\n {4}tags \[library\]\n/);
  });

  it('reads dependencies in both directions, and says which kinds of relationship it left out', () => {
    assert.match(done.topo, /^app\.a-2 -> app\.b "depends on" type=depends-on$/m, 'b DEPENDENCY_OF a means a depends on b');
    assert.equal(done.topo.match(/->/g)!.length, 1);
    assert.deepEqual(done.notes.map((n) => n.item), ['AMENDS', 'GENERATED_FROM']);
    assert.match(done.notes[0]!.message, /not connections between parts/);
    assert.equal(problems(done.topo).length, 1);
  });

  it('finds what the bill describes from a DESCRIBES relationship, or else the first package', () => {
    const viaRel = importBom(JSON.stringify({ ...spdx, documentDescribes: undefined }));
    assert.match(viaRel.topo, /^system app /m);
    const first = importBom(JSON.stringify({ spdxVersion: 'SPDX-2.2', packages: [{ SPDXID: 'SPDXRef-1', name: 'one' }, { SPDXID: 'SPDXRef-2', name: 'two' }], relationships: [] }));
    assert.match(first.topo, /^system one /m);
    assert.equal(first.imported, 1);
    assert.equal(importBom(JSON.stringify({ spdxVersion: '', name: 'No version', packages: [{ SPDXID: 'SPDXRef-1', name: 'one' }] })).format, 'SPDX');
    const none = importBom(JSON.stringify({ spdxVersion: 'SPDX-2.3', name: 'Named doc' }));
    assert.match(none.topo, /^system named-doc /m);
    assert.equal(importBom(JSON.stringify({ spdxVersion: 'SPDX-2.3', packages: [{ SPDXID: 'SPDXRef-1', name: 'one' }], documentDescribes: ['SPDXRef-gone'] })).topo.includes('system one'), false);
    assert.match(importBom(JSON.stringify({ spdxVersion: 'SPDX-2.3' })).topo, /^system bill-of-materials /m);
  });
});

describe('refusing what it cannot read', () => {
  it('says what is wrong with the file', () => {
    assert.throws(() => importBom('<bom/>'), /not JSON.*XML is not supported/);
    assert.throws(() => importBom('[1]'), /neither CycloneDX JSON.*nor SPDX JSON/);
    assert.throws(() => importBom('{"bomFormat":"Other"}'), /neither CycloneDX/);
    assert.throws(() => importBom(bom(), { depth: 0 }), /depth must be a whole number of 1 or more/);
    assert.throws(() => importBom(bom(), { depth: 1.5 }), /depth must be a whole number/);
    assert.throws(() => importBom(bom(), { system: '1bad' }), /system id must start with a letter/);
    assert.throws(() => importBom(bom(), { owner: 'a b' }), /owner must be the path of a pod or team/);
  });
});

describe('ids', () => {
  it('are lower case with hyphens, start with a letter and are never empty', () => {
    assert.equal(slug('Hello World_1.2'), 'hello-world-1-2');
    assert.equal(slug('9 lives'), 'c-9-lives');
    assert.equal(slug('***'), 'c-part');
  });
});
