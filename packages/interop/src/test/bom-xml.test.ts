import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { importBom } from '../index.js';
import { cyclonedxFromXml } from '../bomxml.js';

const xml = `<?xml version="1.0"?>
<bom xmlns="http://cyclonedx.org/schema/bom/1.6" version="1">
  <metadata><component type="application" bom-ref="app"><name>Orders</name><version>2.0</version></component></metadata>
  <components>
    <component type="library" bom-ref="a"><supplier><name>Acme</name></supplier><group>org.acme</group><name>alpha</name><version>1.0</version>
      <hashes><hash alg="SHA-256">abc123</hash></hashes>
      <licenses><license><id>MIT</id></license><license><name>Custom</name></license><expression>MIT OR ISC</expression></licenses><purl>pkg:npm/alpha@1.0</purl></component>
    <component type="device" bom-ref="d"><manufacturer><name>Chipco</name></manufacturer><name>sensor</name></component>
    <component type="cryptographic-asset" bom-ref="alg"><name>AES</name><cryptoProperties><assetType>algorithm</assetType>
      <algorithmProperties><primitive>ae</primitive><classicalSecurityLevel>256</classicalSecurityLevel><nistQuantumSecurityLevel>1</nistQuantumSecurityLevel></algorithmProperties></cryptoProperties></component>
    <component type="cryptographic-asset" bom-ref="tls"><name>TLS 1.3</name><cryptoProperties><assetType>protocol</assetType>
      <protocolProperties><type>tls</type><version>1.3</version><cryptoRefArray><cryptoRef>alg</cryptoRef></cryptoRefArray></protocolProperties></cryptoProperties></component>
  </components>
  <dependencies><dependency ref="app"><dependency ref="a"/><dependency ref="d"/></dependency><dependency ref="a"/></dependencies>
  <vulnerabilities><vulnerability><id>CVE-1</id><ratings><rating><severity>high</severity></rating></ratings><affects><target><ref>a</ref></target></affects></vulnerability></vulnerabilities>
</bom>`;

describe('reading CycloneDX in its XML form', () => {
  const done = importBom(xml);

  it('reads the same parts, licences, dependencies and vulnerabilities as the JSON form would', () => {
    assert.equal(done.format, 'CycloneDX 1.6');
    assert.equal(done.components, 4);
    assert.match(done.topo, /^system orders "Orders 2\.0"/m);
    assert.match(done.topo, /x-licence "MIT, Custom, MIT OR ISC"/);
    assert.match(done.topo, /x-purl "pkg:npm\/alpha@1\.0"/);
    assert.match(done.topo, /x-vulnerabilities "CVE-1 \(high\)"/);
    assert.match(done.topo, /^orders\.tls-1-3 -> /m);
    assert.match(done.topo, /tags \[library, licence-mit, licence-custom, licence-mit-or-isc, vulnerable, severity-high, cve-1, direct\]/);
    assert.match(done.topo, /technology "primitive ae, 256 bit security, quantum level 1"/);
    assert.match(done.topo, /^orders\.tls-1-3 -> orders\.aes "uses" type=uses$/m);
  });

  it('reads a hardware part: the manufacturer, a hash and the device tags', () => {
    assert.match(done.topo, /shape iot\n {4}technology "Chipco"\n {4}tags \[device, hardware, direct\]/);
    const hw = importBom('<bom><metadata><component type="device" bom-ref="x"><name>board</name></component></metadata><components><component type="firmware" bom-ref="f"><name>fw</name><version>1</version><hashes><hash alg="SHA-1">ff</hash></hashes></component></components></bom>');
    assert.match(hw.topo, /^\/\/ Imported from a CycloneDX hardware bill of materials/);
    assert.match(hw.topo, /x-hash "SHA-1:ff"/);
    assert.match(hw.format, /^CycloneDX$/, 'no version in the namespace');
  });

  it('turns the XML into the object the JSON form gives', () => {
    const doc = cyclonedxFromXml('<bom><components><component type="library"><name>n</name></component></components></bom>');
    assert.equal(doc.bomFormat, 'CycloneDX');
    assert.deepEqual(doc.dependencies, []);
    assert.deepEqual(doc.vulnerabilities, []);
    assert.deepEqual((doc.metadata as { component?: unknown }).component, undefined);
  });

  it('reads a bill that has no components, ratings or affected parts', () => {
    const doc = cyclonedxFromXml('<bom><vulnerabilities><vulnerability><id>X</id></vulnerability></vulnerabilities></bom>');
    assert.deepEqual(doc.components, []);
    assert.deepEqual(doc.vulnerabilities, [{ id: 'X', ratings: [], affects: [] }]);
  });

  it('says what is wrong with XML that is not a CycloneDX bill', () => {
    assert.throws(() => importBom('<project/>'), /not a CycloneDX bill: its first element is <project>/);
    assert.throws(() => importBom('<bom><a></bom>'), /closes <bom> where <a> is open/);
    assert.throws(() => importBom('<!DOCTYPE bom [<!ENTITY x SYSTEM "file:///etc/passwd">]><bom>&x;</bom>'), /DOCTYPE/);
  });
});
