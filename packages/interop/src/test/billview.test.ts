import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources, loadWorkspace } from '@topologue/core';
import { exportModel } from '../index.js';
import { CRYPTO_TINTS, FAMILY_TINTS, HARDWARE_TINTS, billOfMaterials, licenceFamily } from '../billview.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const draw = (name: string) => billOfMaterials(loadWorkspace(join(repo, 'examples', name)))!;
const node = (d: NonNullable<ReturnType<typeof billOfMaterials>>, label: string) => d.nodes.find((n) => n.label === label)!;

describe('the bill of materials picture', () => {
  it('gives each kind of bill its own colours and its own icon, so that they do not look alike', () => {
    const software = draw('software-bill'), crypto = draw('crypto-bill'), hardware = draw('hardware-bill');
    assert.equal(node(software, 'express 4.19.2').tint, FAMILY_TINTS.permissive);
    assert.equal(node(software, 'express 4.19.2').shape, 'sdk');
    // A library inside a hardware bill is software, and is drawn as software.
    const devices = hardware.nodes.filter((n) => n.group && n.label !== 'lwIP 2.1.3');
    assert.ok(devices.every((n) => Object.values(HARDWARE_TINTS).includes(n.tint!)), 'a device is blue or violet');
    assert.ok(devices.every((n) => n.shape === 'iot'));
    assert.equal(node(hardware, 'lwIP 2.1.3').shape, 'sdk');
    assert.equal(node(crypto, 'RSA-3072').shape, 'lock');
    assert.equal(node(crypto, 'pay.example.com').shape, 'certificate');
    const tints = (d: typeof software) => new Set(d.nodes.filter((n) => n.group && n.label !== 'lwIP 2.1.3').map((n) => n.tint));
    for (const [a, b] of [[software, hardware], [software, crypto], [hardware, crypto]] as const) assert.deepEqual([...tints(a)].filter((t) => tints(b).has(t) && t !== '#e4e8ee' && t !== '#e4e4e4'), [], 'no colour is shared between two kinds of bill');
  });

  it('wraps a row that is wider than the box, so that it is not cut off', () => {
    for (const name of ['software-bill', 'crypto-bill', 'hardware-bill']) {
      for (const n of draw(name).nodes) for (const row of n.rows ?? []) assert.ok(row.length <= 28 || !row.includes(' '), `${n.label}: ${row}`);
    }
  });

  it('sorts licences into the families that decide the colour', () => {
    const family = (l: string) => licenceFamily(l);
    assert.deepEqual(['MIT', 'Apache-2.0', 'BSD-3-Clause', 'ISC'].map(family), Array(4).fill('permissive'));
    assert.deepEqual(['LGPL-2.1-only', 'MPL-2.0', 'EPL-2.0'].map(family), Array(3).fill('weak copyleft'));
    assert.deepEqual(['GPL-3.0-only', 'AGPL-3.0-or-later', 'SSPL-1.0'].map(family), Array(3).fill('strong copyleft'));
    assert.deepEqual(['Custom Licence', ''].map(family), ['not stated', 'not stated']);
  });

  it('groups the parts of a software bill by licence and colours them by family', () => {
    const d = draw('software-bill');
    assert.equal(d.name, 'bill-of-materials');
    assert.deepEqual([...new Set(d.nodes.filter((n) => n.chain).map((n) => n.group))].sort(), ['Apache-2.0', 'ISC', 'MIT']);
    assert.equal(node(d, 'express 4.19.2').tint, FAMILY_TINTS.permissive);
    assert.notEqual(new Set(d.nodes.filter((n) => n.chain).map((n) => n.chain![0]!.path)).size, 1, 'each licence is its own boundary');
  });

  it('says which parts are vulnerable and marks the connectors that lead to them by how bad it is', () => {
    const d = draw('software-bill');
    assert.deepEqual(node(d, 'path-to-regexp 0.1.7').rows, ['Licence: MIT', 'Vulnerable CVE-2024-45296', '(high)']);
    const tone = (label: string) => d.edges.find((e) => e.to === node(d, label).id)!.tone;
    assert.equal(tone('path-to-regexp 0.1.7'), 'bad');
    assert.equal(tone('cookie 0.6.0'), 'warn');
    assert.equal(tone('body-parser 1.20.2'), undefined);
  });

  it('draws what ships the system outside it, joined to the system', () => {
    const d = draw('software-bill');
    const shipper = node(d, 'Checkout platform');
    assert.deepEqual(shipper.rows, ['Ships this bill']);
    const edge = d.edges.find((e) => e.from === shipper.id)!;
    assert.equal(edge.label, 'ships');
    assert.equal(d.nodes.find((n) => n.id === edge.to)!.label, 'orders-service 3.2.0');
  });

  it('colours a cryptographic bill by how it stands against weak algorithms and quantum computers', () => {
    const d = draw('crypto-bill');
    assert.equal(node(d, 'AES-256-GCM').tint, CRYPTO_TINTS.safe);
    assert.equal(node(d, 'RSA-3072').tint, CRYPTO_TINTS['quantum vulnerable']);
    assert.equal(node(d, 'TLS 1.3').tint, CRYPTO_TINTS.unknown);
    assert.deepEqual([...new Set(d.nodes.map((n) => n.group))].sort(), ['algorithm', 'certificate', 'protocol', 'related crypto material']);
  });

  it('is drawn in every picture format, and is not there when no system holds parts', () => {
    const m = loadWorkspace(join(repo, 'examples', 'software-bill'));
    for (const f of ['svg', 'png', 'pdf', 'html'] as const) assert.ok(exportModel(m, f), f);
    assert.ok(exportModel(m, 'svg').files['bill-of-materials.svg']);
    assert.equal(billOfMaterials(loadWorkspace(join(repo, 'examples', 'starter'))), undefined);
  });
});

describe('the bill of materials picture for a workspace written by hand', () => {
  const m = loadSources({ '/w/workspace.topo': `workspace w "W" {
  version 1
}
system s "S" {
  tags [bill-of-materials]
  library a "a" {
    x-licence "GPL-3.0-only"
    x-vulnerabilities "CVE-9 (weird)"
  }
  library b "b"
  library untitled
  container c "weak" {
    tags [algorithm, weak-crypto]
    technology "primitive hash"
  }
  container d "bare" {
    tags [algorithm]
  }
  container e "safe" {
    tags [algorithm, quantum-safe]
  }
}
external vendor "Vendor"
external untitled-shipper
person ann "Ann"
vendor -> s.a "supplies"
ann -> s "reviews"
s.a -> s.b
s.b -> s.a type=depends-on
untitled-shipper -> s.b
s.b -> s.b
s.a -> vendor
` }, '/w/workspace.topo');
  const d = billOfMaterials(m)!;

  it('colours by family, and says a vulnerability that has no known severity', () => {
    assert.equal(node(d, 'a').tint, FAMILY_TINTS['strong copyleft']);
    assert.equal(node(d, 'b').tint, FAMILY_TINTS['not stated']);
    assert.equal(node(d, 'b').group, 'No licence stated');
    assert.deepEqual(node(d, 'a').rows, ['Licence: GPL-3.0-only', 'Vulnerable CVE-9 (weird)']);
    assert.equal(d.edges.find((e) => e.label === 'uses' && e.to === node(d, 'b').id)!.tone, undefined);
  });

  it('flags weak cryptography and draws other assets without a verdict', () => {
    assert.equal(node(d, 'weak').tint, CRYPTO_TINTS.weak);
    assert.deepEqual(node(d, 'weak').rows, ['primitive hash', 'Weak or out of date']);
    assert.equal(node(d, 'bare').tint, CRYPTO_TINTS.unknown);
    assert.equal(node(d, 'safe').tint, CRYPTO_TINTS.safe);
  });

  it('draws what supplies a part and what reviews the system, each once', () => {
    assert.equal(d.edges.filter((e) => e.label === 'supplies').length, 1);
    assert.equal(d.edges.filter((e) => e.label === 'reviews').length, 1);
    assert.equal(d.edges.find((e) => e.label === 'supplies')!.to, node(d, 'a').id);
    assert.equal(d.nodes.filter((n) => n.label === 'S').length, 1);
  });

  it('names a part or a shipper by its id when it has no title, and gives a connector with no label the word for its type', () => {
    assert.ok(d.nodes.some((n) => n.label === 'untitled'));
    assert.ok(d.nodes.some((n) => n.label === 'untitled-shipper' && n.rows![0] === 'Ships this bill'));
    assert.equal(d.edges.find((e) => e.from === node(d, 'b').id && e.to === node(d, 'a').id)!.label, 'depends on');
    assert.equal(d.edges.find((e) => e.from === node(d, 'untitled-shipper').id)!.label, 'ships');
  });

  it('keeps a connector that leaves the bill out of the parts', () => {
    assert.equal(d.edges.filter((e) => e.from === node(d, 'a').id && e.label === 'uses').length, 1, 'only the one to part b');
  });
});
