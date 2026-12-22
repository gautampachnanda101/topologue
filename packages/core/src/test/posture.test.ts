import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ENCRYPTED_PROTOCOLS, MAYBE_CLEAR_PROTOCOLS, PLAINTEXT_PROTOCOLS, infrastructurePosture, loadSources, OUTSIDE, outOfDate, protocolOf, QUANTUM_TAGS, securityPosture, zoneOf } from '../index.js';

const load = (text: string) => loadSources({ '/w/workspace.topo': text }, '/w/workspace.topo');

const secure = `workspace w "W" {
}
person user "User"
external bank "Bank"
system shop "Shop" {
  tags [pci]
  container web "Web"
  container api "API" {
    tags [pci, secret]
  }
  datastore db "DB" {
    tags [pii]
  }
}
system audit "Audit" {
  container log "Log"
}
user -> shop.web "browses" protocol=https
shop.web -> shop.api "calls"
shop.api -> shop.db "stores" protocol=tls data=pci criticality=high
shop.api -> bank "charges" protocol=http data=[pci, restricted]
shop.api -> audit.log "reports" protocol=HTTP
audit.log -> shop.api "replies"
flow f "A flow" {
  shop.web -> shop.api "step"
}
`;

describe('security posture', () => {
  it('says nothing when the workspace states no protocol, no data and no sensitive tag', () => {
    assert.equal(securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n  container b "B"\n}\ns.a -> s.b "x"\n')), undefined);
  });

  it('is drawn for a workspace with only a sensitive tag', () => {
    const p = securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A" {\n    tags [pci]\n  }\n  container b "B"\n}\ns.a -> s.b "x"\n'))!;
    assert.equal(p.links.length, 1);
    assert.deepEqual(p.findings, []);
  });

  it('puts each element in the zone of its system, and people and outside systems in Outside', () => {
    const m = load(secure);
    assert.equal(zoneOf(m, 'user'), OUTSIDE);
    assert.equal(zoneOf(m, 'bank'), OUTSIDE);
    assert.equal(zoneOf(m, 'shop.api'), 'Shop');
    assert.equal(zoneOf(m, 'shop'), 'Shop');
  });

  it('reads protocol, data, criticality and the zone of each end, and leaves flow steps out', () => {
    const p = securityPosture(load(secure))!;
    assert.equal(p.links.length, 6);
    const db = p.links.find((l) => l.target === 'shop.db')!;
    assert.deepEqual([db.protocol, db.data, db.criticality, db.from, db.to, db.crosses, db.encrypted], ['tls', ['pci'], 'high', 'Shop', 'Shop', false, true]);
    const bank = p.links.find((l) => l.target === 'bank')!;
    assert.deepEqual([bank.protocol, bank.data, bank.encrypted, bank.crosses], ['http', ['pci', 'restricted'], false, true]);
    assert.equal(p.links.find((l) => l.target === 'shop.api' && l.source === 'audit.log')!.encrypted, undefined);
    assert.equal(p.links.find((l) => l.target === 'audit.log')!.protocol, 'http', 'a protocol is compared in lower case');
  });

  it('finds a crossing with no protocol, one over a protocol that does not encrypt, and sensitive things the outside can reach', () => {
    const f = securityPosture(load(secure))!.findings.map((x) => `${x.severity}: ${x.message}`);
    assert.deepEqual(f, [
      'error: API → Bank crosses from Shop to Outside over http, which does not encrypt, and carries pci restricted data.',
      'error: API → Log crosses from Shop to Audit over http, which does not encrypt.',
      'warning: Log → API crosses from Audit to Shop and states no protocol.',
      'warning: API (pci, secret) can be reached from outside in 2 steps.',
      'warning: DB (pii) can be reached from outside in 3 steps.',
    ]);
  });

  it('says nothing about a missing protocol on a crossing that carries no data and touches nothing sensitive', () => {
    assert.equal(securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n}\nsystem t "T" {\n  container b "B"\n  container c "C"\n}\ns.a -> t.b "x"\nt.b -> t.c "y" protocol=https\n')), undefined);
  });

  it('says a crossing with no protocol that carries data is an error, and says step when there is one', () => {
    const f = securityPosture(load('workspace w "W" {\n}\nperson p "P"\nsystem s "S" {\n  container a "A" {\n    tags [secret]\n  }\n}\np -> s.a "x" data=secret\n'))!.findings;
    assert.deepEqual(f.map((x) => `${x.severity}: ${x.message}`), ['error: P → A crosses from Outside to S and states no protocol, and carries secret data.', 'warning: A (secret) can be reached from outside in 1 step.']);
    assert.deepEqual(f[0]!.paths, ['p', 's.a']);
  });

  it('counts the steps from the outside', () => {
    const p = securityPosture(load(secure))!;
    assert.equal(p.reach.get('user'), 0);
    assert.equal(p.reach.get('shop.web'), 1);
    assert.equal(p.reach.get('shop.db'), 3);
  });

  it('reads the version of TLS, and says which are out of date', () => {
    assert.deepEqual(protocolOf('tls 1.3'), { family: 'tls', version: '1.3' });
    assert.deepEqual(protocolOf('TLS1.2'), { family: 'tls', version: '1.2' });
    assert.deepEqual(protocolOf('http/2'), { family: 'http', version: '2' });
    assert.deepEqual(protocolOf('mtls'), { family: 'mtls', version: undefined });
    assert.deepEqual(protocolOf('1.3'), { family: '', version: '1.3' });
    assert.deepEqual(['ssl', 'ssl 3.0', 'tls 1.0', 'tls 1.1', 'mtls v1.1'].map(outOfDate), [true, true, true, true, true]);
    assert.deepEqual(['tls 1.2', 'tls 1.3', 'tls', 'mtls', 'https', 'http 1.0', ''].map(outOfDate), [false, false, false, false, false, false, false]);
  });

  it('finds a connection over old TLS wherever it is, with the version in the link and an encrypted crossing left alone', () => {
    const p = securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n  container b "B"\n}\nsystem t "T" {\n  container c "C"\n}\ns.a -> s.b "x" protocol="tls 1.0"\ns.a -> t.c "y" protocol="tls 1.3"\ns.b -> t.c "z" protocol="tls 1.1"\n'))!;
    assert.deepEqual(p.links.map((l) => [l.protocol, l.version, l.outOfDate, l.encrypted]), [['tls 1.0', '1.0', true, true], ['tls 1.3', '1.3', false, true], ['tls 1.1', '1.1', true, true]]);
    assert.deepEqual(p.findings.map((f) => f.message), ['A → B uses tls 1.0, which is out of date. Use TLS 1.2 or later.', 'B → C uses tls 1.1, which is out of date. Use TLS 1.2 or later.']);
  });

  it('draws a workspace that only says how things stand against a quantum computer, and warns about each that is vulnerable', () => {
    const p = securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container rsa "RSA" {\n    tags [quantum-vulnerable]\n  }\n  container kem "KEM" {\n    tags [quantum-safe]\n  }\n  container old "Old key" {\n    tags [quantum-vulnerable]\n  }\n}\n'))!;
    assert.deepEqual(p.findings.map((f) => f.message), ['Old key is not quantum safe: a large enough quantum computer could break it.', 'RSA is not quantum safe: a large enough quantum computer could break it.']);
    assert.deepEqual(QUANTUM_TAGS, ['quantum-safe', 'quantum-vulnerable']);
  });

  it('does not judge a protocol that is neither known to encrypt nor known to send in the clear', () => {
    const p = securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n}\nsystem t "T" {\n  container b "B"\n}\ns.a -> t.b "x" protocol=iso20022 data=pci\n'))!;
    assert.equal(p.links[0]!.encrypted, undefined);
    assert.deepEqual(p.findings, []);
  });

  it('warns, rather than fails, about a protocol that is often run over TLS without saying so', () => {
    const p = securityPosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n}\nsystem t "T" {\n  container b "B"\n  container c "C"\n}\ns.a -> t.b "x" protocol=grpc\ns.a -> t.c "y" protocol=kafka data=pci\ns.a -> t.c "z" protocol=mtls data=pci\n'))!;
    assert.deepEqual(p.links.map((l) => [l.encrypted, l.mayBeClear]), [[undefined, true], [undefined, true], [true, false]]);
    assert.deepEqual(p.findings.map((f) => `${f.severity}: ${f.message}`), [
      'warning: A → B crosses from S to T over grpc, which does not encrypt unless it runs over TLS. Say tls or mtls if it does.',
      'warning: A → C crosses from S to T over kafka carrying pci data, which does not encrypt unless it runs over TLS. Say tls or mtls if it does.',
    ]);
  });

  it('lists the protocols that encrypt and the ones that do not', () => {
    assert.ok(MAYBE_CLEAR_PROTOCOLS.includes('grpc') && !MAYBE_CLEAR_PROTOCOLS.includes('http'));
    assert.ok(ENCRYPTED_PROTOCOLS.includes('mtls') && !ENCRYPTED_PROTOCOLS.includes('http'));
    assert.ok(PLAINTEXT_PROTOCOLS.includes('http') && !PLAINTEXT_PROTOCOLS.includes('https'));
  });
});

describe('infrastructure posture', () => {
  const run = `workspace w "W" {
}
system s "S" {
  container api "API"
  container once "Once"
  container idle "Idle"
  container spare "Spare" {
    tags [x]
  }
  datastore db "DB"
  library lib "Lib"
}
deployment prod "Prod" {
  node a "A" {
    run s.api replicas=3
    run s.once
    run s.spare
  }
  node b "B" {
    run s.spare
    run s.db
  }
}
`;

  it('says nothing when nothing is placed', () => {
    assert.equal(infrastructurePosture(load('workspace w "W" {\n}\nsystem s "S" {\n  container a "A"\n}\n')), undefined);
  });

  it('counts copies, names what runs once, and names the software no deployment places', () => {
    const p = infrastructurePosture(load(run))!;
    assert.deepEqual([...p.copies], [['s.api', 3], ['s.once', 1], ['s.spare', 2], ['s.db', 1]]);
    assert.deepEqual(p.once, ['s.db', 's.once']);
    assert.deepEqual(p.unplaced, ['s.idle', 's.lib']);
  });
});
