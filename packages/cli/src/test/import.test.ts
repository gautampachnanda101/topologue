import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { check, loadSources, loadWorkspace } from '@topologue/core';
import { exportModel, importBom } from '@topologue/interop';
import { run } from '../index.js';

process.env.TOPO_HOME = '/nonexistent/topo-home';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const examples = join(repo, 'examples');
const topo = (...argv: string[]) => {
  let out = '', err = '';
  const code = run(argv, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
const inTemp = (test: (dir: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-import-'));
  try { test(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const bill = join(examples, 'software-bill/sbom.cdx.json');

describe('topo import', () => {
  it('prints the workspace, so it can be piped, and says what to do next on the other stream', () => {
    const r = topo('import', bill, '--owner', 'supply-chain');
    assert.equal(r.code, 0, r.err);
    assert.match(r.out, /^\/\/ Imported from a CycloneDX 1\.6 software bill of materials/);
    assert.match(r.err, /Next: save this as workspace\.topo/);
  });

  it('writes workspace.topo into a folder it makes, and says how many parts it read', () => {
    inTemp((dir) => {
      const out = join(dir, 'new', 'folder');
      const r = topo('import', bill, '--out', out, '--system', 'orders', '--depth', '1');
      assert.equal(r.code, 0, r.err);
      assert.equal(r.out.trim(), join(out, 'workspace.topo'));
      assert.match(r.err, /^dropped: parts: 5 of 11 parts are more than 1 step from orders-service/m);
      assert.match(r.err, /Imported 6 of 11 parts from CycloneDX 1\.6\. Next: topo check /);
      assert.match(readFileSync(join(out, 'workspace.topo'), 'utf8'), /^system orders "orders-service 3\.2\.0"/m);
      assert.equal(topo('check', out).code, 0);
    });
  });

  it('will not replace a workspace unless told to', () => {
    inTemp((dir) => {
      assert.equal(topo('import', bill, '--out', dir).code, 0);
      const again = topo('import', bill, '--out', dir);
      assert.equal(again.code, 1);
      assert.match(again.err, /already exists; choose another folder, or add --force/);
      assert.equal(topo('import', bill, '--out', dir, '--force').code, 0);
    });
  });

  it('says what is wrong, and does not write, when it cannot read the file', () => {
    inTemp((dir) => {
      const none = topo('import');
      assert.equal(none.code, 1);
      assert.match(none.err, /import needs a file/);
      assert.match(topo('import', join(dir, 'missing.json')).err, /cannot read .*missing\.json/);
      assert.match(topo('import', bill, 'extra').err, /unexpected argument 'extra'/);
      writeFileSync(join(dir, 'x.xml'), '<project/>');
      const xml = topo('import', join(dir, 'x.xml'), '--out', join(dir, 'o'));
      assert.equal(xml.code, 1);
      assert.match(xml.err, /x\.xml: the XML is not a CycloneDX bill: its first element is <project>/);
      assert.equal(existsSync(join(dir, 'o')), false);
      assert.match(topo('import', bill, '--depth', 'many').err, /depth must be a whole number/);
      assert.match(topo('import', bill, '--owner', 'a b').err, /owner must be the path/);
    });
  });

  it('is in the overview and has a help page of its own', () => {
    assert.match(topo('--help').out, /^ {2}import {5}turn a software or cryptographic bill/m);
    const page = topo('help', 'import');
    assert.equal(page.code, 0);
    assert.match(page.out, /CycloneDX as JSON or XML/);
    assert.match(page.out, /--depth/);
    assert.match(topo('import', '--help').out, /topo import <bill>/);
  });
});

describe('topo import and export of bills, from the command line', () => {
  it('imports a CycloneDX file in XML form', () => inTemp((dir) => {
    const r = topo('import', join(examples, 'software-bill/sbom.cdx.xml'), '--out', join(dir, 'w'));
    assert.equal(r.code, 0, r.err);
    assert.match(readFileSync(join(dir, 'w/workspace.topo'), 'utf8'), /^system orders-service "orders-service 3\.2\.0"/m);
    assert.equal(topo('check', join(dir, 'w')).code, 0);
  }));

  it('writes a bill with topo export, in each form, and says what to do with it', () => inTemp((dir) => {
    const r = topo('export', join(examples, 'software-bill'), '--format', 'cyclonedx,spdx,cyclonedx-xml', '--out', dir);
    assert.equal(r.code, 0, r.err);
    for (const f of ['cyclonedx/orders-service.cdx.json', 'spdx/orders-service.spdx.json', 'cyclonedx-xml/orders-service.cdx.xml']) assert.ok(existsSync(join(dir, f)), f);
    const written = readFileSync(join(dir, 'cyclonedx-xml/orders-service.cdx.xml'), 'utf8');
    assert.equal(written, readFileSync(join(examples, 'software-bill/sbom.cdx.xml'), 'utf8'), 'the example file is what topo export writes');
    const one = topo('export', join(examples, 'software-bill'), '--format', 'cyclonedx', '--out', join(dir, 'one'));
    assert.match(one.err, /Give the \.cdx\.json files to a scanner/);
  }));

  it('says there is no bill to write when no system holds parts', () => {
    const r = topo('export', join(examples, 'starter'), '--format', 'cyclonedx');
    assert.notEqual(r.code, 0);
    assert.match(r.err, /nothing to export|no system holds parts/);
  });
});

describe('the bill-of-materials examples', () => {
  const same = (folder: string, file: string, owner: string) => {
    const imported = importBom(readFileSync(join(examples, folder, file), 'utf8'), { owner }).topo;
    assert.ok(readFileSync(join(examples, folder, 'workspace.topo'), 'utf8').startsWith(imported), `${folder}/workspace.topo starts with what topo import writes for ${file}`);
  };

  it('software-bill starts with exactly what topo import writes for its bill, and the rest is rules and a view', () => {
    same('software-bill', 'sbom.cdx.json', 'supply-chain');
  });

  it('crypto-bill starts with exactly what topo import writes for its bill, and the rest is a rule and a view', () => {
    same('crypto-bill', 'cbom.cdx.json', 'security');
  });

  it('hardware-bill starts with exactly what topo import writes for its bill, and the rest is rules and a view', () => {
    same('hardware-bill', 'hbom.cdx.json', 'firmware-team');
  });

  it('the XML form of the software bill reads as the same workspace as the JSON form', () => {
    const xml = importBom(readFileSync(join(examples, 'software-bill/sbom.cdx.xml'), 'utf8'), { owner: 'supply-chain' });
    assert.equal(xml.topo, importBom(readFileSync(bill, 'utf8'), { owner: 'supply-chain' }).topo);
  });

  it('the SPDX form of the software bill imports, and reads the same parts as the CycloneDX form where they overlap', () => {
    const spdx = importBom(readFileSync(join(examples, 'software-bill/sbom.spdx.json'), 'utf8'));
    assert.equal(spdx.format, 'SPDX 2.3');
    assert.deepEqual(spdx.notes.map((n) => n.item), ['GENERATED_FROM']);
    const cdx = importBom(readFileSync(bill, 'utf8')).topo;
    for (const part of ['express 4.19.2', 'body-parser 1.20.2', 'pg 8.11.5', 'libphonenumber 1.0.0']) assert.ok(spdx.topo.includes(`"${part}"`) && cdx.includes(`"${part}"`), part);
  });

  it('a rule on the imported tags fires when a part breaks it', () => {
    const software = readFileSync(join(examples, 'software-bill/workspace.topo'), 'utf8')
      .replace('tags [library, licence-mit, direct]', 'tags [library, licence-gpl-3-0-only, direct]')
      .replace('severity-high', 'severity-critical');
    const found = check(loadSources({ '/w/workspace.topo': software }, '/w/workspace.topo')).map((d) => d.message);
    assert.ok(found.some((m) => m.startsWith('No part may use a strong copyleft licence: ')), found.join('\n'));
    assert.ok(found.some((m) => m.startsWith('No part may have a critical vulnerability: ')), found.join('\n'));
    const crypto = readFileSync(join(examples, 'crypto-bill/workspace.topo'), 'utf8').replace('tags [protocol, tls-1-3, direct]', 'tags [protocol, tls-1-3, weak-crypto, direct]');
    assert.ok(check(loadSources({ '/w/workspace.topo': crypto }, '/w/workspace.topo')).some((d) => d.message.startsWith('No weak algorithm or protocol may be in use: ')));
  });

  it('platform-runtime shows what the docs say: unprotected crossings, old TLS, what runs once and what is not placed', () => {
    const model = loadWorkspace(join(examples, 'platform-runtime'));
    assert.deepEqual(check(model), []);
    const files = exportModel(model, 'svg').files;
    const security = files['security-map.svg']!;
    assert.match(security, /Order worker \u2192 Card processor crosses from Shop backend to Outside over http, which does not encrypt, and carries pci data\./);
    assert.match(security, /Shop API \u2192 Session cache uses tls 1\.0, which is out of date\. Use TLS 1\.2 or later\./);
    assert.match(security, /Orders database \(pci\) can be reached from outside in 4 steps\./);
    const infrastructure = files['infrastructure-map.svg']!;
    assert.match(infrastructure, /Runs once: no spare/);
    assert.match(infrastructure, /Not placed anywhere \(2\)/);
  });

  it('crypto-bill shows TLS 1.3 and what stands against a quantum computer', () => {
    const security = exportModel(loadWorkspace(join(examples, 'crypto-bill')), 'svg').files['security-map.svg']!;
    assert.match(security, /Quantum safe/);
    assert.match(security, /Not quantum safe/);
    assert.match(security, /RSA-3072 is not quantum safe/);
    assert.match(security, /protocol tls 1\.3/);
  });
});
