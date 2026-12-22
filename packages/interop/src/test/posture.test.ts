import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { exportModel } from '../index.js';
import { infrastructureMap, securityMap } from '../graph.js';
import { load } from './fixture.js';

const secure = `workspace w "W" {
}
person user "User"
external bank "Bank"
system shop "Shop" {
  container web "Web" {
    tags [pci]
  }
  container api "API"
  container worker "Worker"
}
system audit "Audit" {
  container log "Log" {
    tags [pii]
  }
}
user -> shop.web "browses" protocol=https
shop.web -> shop.api "calls" protocol=https data=restricted criticality=high
shop.api -> shop.api "loops" protocol=tls
shop.api -> shop.worker "hands over"
shop.api -> bank "charges" protocol=http data=pci criticality=high
shop.api -> audit.log "reports"
shop.api -> audit.log "reports"
user -> shop "visits" protocol=https
`;

describe('the security picture', () => {
  const g = securityMap(load(secure))!;
  const node = (label: string) => g.nodes.find((n) => n.label === label)!;
  const edge = (from: string, to: string) => g.edges.find((e) => e.from === node(from).id && e.to === node(to).id)!;

  it('has one boundary for each system and none for people, outside systems or a system drawn as one box', () => {
    assert.equal(node('Web').group, 'Shop');
    assert.deepEqual(node('Web').chain!.map((c) => c.label), ['Shop']);
    assert.equal(node('User').chain, undefined);
    assert.equal(node('Bank').chain, undefined);
    assert.equal(node('Shop').chain, undefined);
  });

  it('says protocol and what is carried on each connector, and warns where a boundary is crossed unprotected', () => {
    assert.equal(edge('Web', 'API').label, 'https · restricted');
    assert.equal(edge('Web', 'API').style, 'heavy');
    assert.equal(edge('API', 'Bank').label, '\u26a0 http · pci');
    assert.equal(edge('API', 'Bank').style, 'heavy');
    assert.equal(edge('API', 'Bank').tone, 'bad');
    assert.equal(edge('API', 'Log').label, '\u26a0 no protocol');
    assert.equal(edge('API', 'Log').tone, 'warn');
    assert.equal(edge('User', 'Web').tone, undefined);
  });

  it('draws a repeated connection once', () => {
    assert.equal(g.edges.filter((e) => e.to === node('Log').id).length, 1);
    assert.equal(edge('API', 'API').label, 'tls');
    assert.equal(edge('API', 'Worker').label, '', 'a small picture draws a line with nothing to say about security, without a label');
  });

  it('draws a line with no protocol and no data as long as the picture is small, and a data line without a protocol', () => {
    const plain = securityMap(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A" {\n    tags [pci]\n  }\n  container b "B"\n}\ns.a -> s.b\n'))!;
    assert.equal(plain.edges.length, 1);
    assert.equal(plain.edges[0]!.label, '');
    const dataOnly = securityMap(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n  container b "B"\n}\ns.a -> s.b "x" data=pci\n'))!;
    assert.equal(dataOnly.edges[0]!.label, 'pci');
  });

  it('leaves out the lines that say nothing about security once there are more than ten', () => {
    const many = Array.from({ length: 12 }, (_, i) => `  container c${i} "C${i}"`).join('\n');
    const lines = Array.from({ length: 11 }, (_, i) => `s.c${i} -> s.c${i + 1}`).join('\n');
    const text = `workspace w "W" {\n}\nsystem s "S" {\n  tags [pci]\n${many}\n}\n${lines}\ns.c0 -> s.c5 protocol=tls\n`;
    const big = securityMap(load(text))!;
    assert.deepEqual(big.edges.map((e) => e.label), ['tls']);
    assert.deepEqual(big.nodes.map((n) => n.label).sort(), ['C0', 'C5']);
  });

  it('marks what holds sensitive data, and lists the findings on the box and in a box of their own', () => {
    assert.deepEqual(node('Web').rows, ['Holds: pci']);
    assert.equal(node('API').rows, undefined);
    assert.equal(node('API').sections![0]!.lines.length, 2, 'a finding is said once, however many times the connection is written');
    const bank = node('Bank');
    assert.deepEqual(bank.sections![0]!.title, 'Security findings');
    assert.match(bank.sections![0]!.lines[0]!, /crosses from Shop to Outside over http/);
    const findings = g.nodes.find((n) => n.path === '#security-findings')!;
    assert.match(findings.label, /^Findings \(\d+\)$/);
    assert.ok(findings.rows!.length > 0);
    assert.equal(g.edges.filter((e) => e.from === findings.id).length, 0);
  });

  it('is drawn without a findings box when there is nothing to find', () => {
    const clean = securityMap(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n  container b "B"\n}\ns.a -> s.b "x" protocol=tls data=pci\n'))!;
    assert.equal(clean.nodes.some((n) => n.path === '#security-findings'), false);
  });

  it('is not drawn for a workspace that says nothing about security', () => {
    assert.equal(securityMap(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n  container b "B"\n}\ns.a -> s.b "x"\n')), undefined);
  });

  it('is an svg tab in every drawn format, with a colour and the words for a finding', () => {
    const files = exportModel(load(secure), 'svg').files;
    const svg = files['security-map.svg']!;
    assert.match(svg, /stroke:#a8271d/);
    assert.match(svg, /stroke:#b36b00/);
    assert.match(svg, /style="stroke-width:4"/);
    assert.match(svg, /style="stroke-width:4;stroke:#a8271d"/);
    assert.match(svg, /\u26a0 http · pci/);
    assert.ok(exportModel(load(secure), 'html').files['architecture.html']!.includes('Security: who can reach what'));
  });
});

describe('the security picture of cryptography', () => {
  const g = securityMap(load(`workspace w "W" {
}
system s "S" {
  container tls "TLS 1.3" {
    technology "protocol tls 1.3 with a long description"
    tags [tls-1-3]
  }
  container rsa "RSA" {
    tags [quantum-vulnerable]
  }
  container kem "KEM" {
    tags [quantum-safe]
  }
  container plain "Plain"
}
s.tls -> s.kem "negotiates" protocol="tls 1.0"
`))!;
  const node = (label: string) => g.nodes.find((n) => n.label === label)!;

  it('says on each box whether it holds up against a quantum computer, and draws one that nothing connects to', () => {
    assert.deepEqual(node('RSA').rows, ['Not quantum safe']);
    assert.deepEqual(node('KEM').rows, ['Quantum safe']);
    assert.equal(g.nodes.some((n) => n.label === 'Plain'), false);
  });

  it('writes a long technology, such as a protocol and its version, in full inside the box, and says an old TLS in the connector', () => {
    assert.deepEqual(node('TLS 1.3').rows, ['protocol tls 1.3 with a', 'long description']);
    assert.equal(g.edges.find((e) => e.label === 'tls 1.0')!.tone, undefined, 'out of date is a finding in the box, not a crossing');
    assert.match(node('TLS 1.3').sections![0]!.lines[0]!, /uses tls 1\.0, which is out of date/);
    assert.match(g.nodes.find((n) => n.path === '#security-findings')!.label, /^Findings \(2\)$/);
  });
});

const run = `workspace w "W" {
}
system s "S" {
  container api "API"
  container once "Once"
  container a1 "A1"
  container a2 "A2"
  container a3 "A3"
  container a4 "A4"
  container a5 "A5"
  container a6 "A6"
  container a7 "A7"
  container a8 "A8"
  container a9 "A9"
  container a10 "A10"
  container a11 "A11"
  container a12 "A12"
  container a13 "A13"
}
deployment prod "Prod" {
  node a "A" {
    run s.api replicas=3
    run s.once
  }
}
`;

describe('the infrastructure picture', () => {
  it('marks what runs once, and gathers the software no deployment places in one box that lists it', () => {
    const g = infrastructureMap(load(run))!;
    assert.equal(g.name, 'infrastructure-map');
    assert.equal(g.nodes.find((n) => n.label === 'Once')!.rows!.at(-1), 'Runs once: no spare');
    assert.equal(g.nodes.find((n) => n.label === 'API')!.rows, undefined);
    const gap = g.nodes.find((n) => n.path === '#unplaced')!;
    assert.equal(gap.label, 'Not placed anywhere (13)');
    assert.equal(gap.rows!.length, 13);
    assert.equal(gap.rows!.at(-1), '\u2026 and 1 more');
    assert.deepEqual(g.edges, []);
  });

  it('has no gap box when everything is placed, and is not drawn when nothing is placed', () => {
    const placed = infrastructureMap(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n}\ndeployment d "D" {\n  node n "N" {\n    run s.a replicas=2\n  }\n}\n'))!;
    assert.equal(placed.nodes.some((n) => n.path === '#unplaced'), false);
    assert.equal(infrastructureMap(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n}\n')), undefined);
  });

  it('is a tab of the page and a file of every drawn format', () => {
    assert.ok(exportModel(load(run), 'svg').files['infrastructure-map.svg']!.includes('Not placed anywhere (13)'));
  });
});
