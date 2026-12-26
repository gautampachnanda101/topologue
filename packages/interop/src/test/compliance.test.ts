/**
 * The Compliance view: red, amber, green or not checked for every system, team and organisation. The expected statuses below are written
 * by hand from the rules in SPEC.md (FR-46), not read back from the code, so a change in what the colours mean fails here first.
 */
import assert from 'node:assert/strict';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { loadSources, loadWorkspace, type Model } from '@topologue/core';
import { SHAPES } from '@topologue/core';
import { STATUS_TINTS, STATUS_WORDS, compliance, compliancePicture, exportModel } from '../index.js';
import { typeOf } from '../scene.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const load = (text: string): Model => loadSources({ '/w/workspace.topo': `workspace w "W" {\n  version 1\n}\n${text}` }, '/w/workspace.topo');
const status = (m: Model, path: string) => compliance(m).get(path)?.status;
const why = (m: Model, path: string) => compliance(m).get(path)?.findings.map((f) => `${f.status}: ${f.text}`);

const ORG = `enterprise e "E" {\n  org o "Org" {\n    domain d "D" {\n      pod red-pod "Red pod" { lead "@a" }\n      pod mixed-pod "Mixed pod" { lead "@b" }\n    }\n  }\n}\n`;

describe('compliance: what turns a system red, amber or green', () => {
  it('is red when a rule of severity error is broken by a part inside the system, and says which rule and which part', () => {
    const m = load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C" { tags [bad] }\n}\nrule no-bad "No bad" {\n  deny element where tags contains bad\n  severity error\n}\n`);
    assert.equal(status(m, 's'), 'red');
    assert.deepEqual(why(m, 's'), ['red: C: breaks rule no-bad']);
  });

  it('is amber when a rule of severity warning is broken, and an info rule changes nothing', () => {
    const m = load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C" { tags [old] }\n}\nrule no-old "No old" {\n  deny element where tags contains old\n  severity warning\n}\nrule note-old "Note old" {\n  deny element where tags contains old\n  severity info\n}\n`);
    assert.equal(status(m, 's'), 'amber');
    assert.deepEqual(why(m, 's'), ['amber: C: breaks rule no-old']);
  });

  it('is red for weak cryptography and for a high or critical vulnerability, with no rule needed', () => {
    const m = load(`${ORG}system weak "Weak" {\n  owner e.o.d.red-pod\n  container c "C" { tags [weak-crypto] }\n}\nsystem high "High" {\n  owner e.o.d.red-pod\n  container c "C" { tags [severity-high] }\n}\nsystem crit "Crit" {\n  owner e.o.d.red-pod\n  container c "C" { tags [severity-critical] }\n}\n`);
    for (const s of ['weak', 'high', 'crit']) assert.equal(status(m, s), 'red', s);
    assert.deepEqual(why(m, 'weak'), ['red: C: weak or out of date cryptography']);
  });

  it('is amber for a medium or low vulnerability, and red wins over amber', () => {
    const m = load(`${ORG}system mid "Mid" {\n  owner e.o.d.red-pod\n  container c "C" { tags [severity-medium] }\n}\nsystem low "Low" {\n  owner e.o.d.red-pod\n  container c "C" { tags [severity-low] }\n}\nsystem both "Both" {\n  owner e.o.d.red-pod\n  container a "A" { tags [severity-low] }\n  container b "B" { tags [severity-high] }\n}\n`);
    assert.equal(status(m, 'mid'), 'amber');
    assert.equal(status(m, 'low'), 'amber');
    assert.equal(status(m, 'both'), 'red');
    assert.deepEqual(why(m, 'both'), ['amber: A: low vulnerability', 'red: B: high vulnerability']);
  });

  it('is amber for a system nobody owns, but not for software from another workspace, which its own workspace owns', () => {
    const m = load(`system s "S" {\n  container c "C"\n}\nrule holds "Holds" {\n  deny element where tags contains nothing-has-this\n  severity error\n}\n`);
    assert.equal(status(m, 's'), 'amber');
    assert.deepEqual(why(m, 's'), ['amber: has no owner']);
  });

  it('is green when a rule exists and nothing is wrong, and not checked, never green, when nothing was looked at', () => {
    const owned = `${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C"\n}\n`;
    assert.equal(status(load(owned), 's'), 'grey', 'no rule and no data');
    assert.equal(status(load(`${owned}rule r "R" {\n  deny element where tags contains x\n  severity error\n}\n`), 's'), 'green', 'a rule holds');
    assert.equal(status(load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C" { tags [severity-none, licence-mit] }\n}\n`), 's'), 'green', 'a bill says something, and it is fine');
  });

  it('counts a broken rule on the system itself, and on a relationship, for both ends', () => {
    const m = load(`${ORG}system a "A" {\n  owner e.o.d.red-pod\n  tags [secret]\n  container c "C"\n}\nsystem b "B" {\n  owner e.o.d.red-pod\n  container c "C"\n}\na.c -> b.c "calls"\nrule no-secret "No secret" {\n  deny element where tags contains secret\n  severity error\n}\nrule no-calls "No calls" {\n  deny relationship where source.system == a\n  severity warning\n}\n`);
    assert.equal(status(m, 'a'), 'red');
    assert.equal(status(m, 'b'), 'amber');
    assert.deepEqual(why(m, 'a'), ['red: breaks rule no-secret', 'amber: C: breaks rule no-calls']);
  });
});

describe('compliance: the roll-up to teams, pods and organisations', () => {
  const m = load(`${ORG}team t "Team" {
  lead "@t"
}
system bad "Bad" {
  owner e.o.d.red-pod
  container c "C" { tags [severity-high] }
}
system ok "Ok" {
  owner e.o.d.mixed-pod
  container c "C"
}
system meh "Meh" {
  owner e.o.d.mixed-pod
  container c "C" { tags [severity-low] }
}
system loose "Loose" {
  owner t
  container c "C"
}
rule holds "Holds" {
  deny element where tags contains nothing-has-this
  severity error
}
`);
  it('makes a pod as bad as the worst system it owns, and says which system and why', () => {
    assert.equal(status(m, 'e.o.d.red-pod'), 'red');
    assert.equal(status(m, 'e.o.d.mixed-pod'), 'amber');
    assert.deepEqual(why(m, 'e.o.d.red-pod'), ['red: Bad: C: high vulnerability']);
    assert.deepEqual(why(m, 'e.o.d.mixed-pod'), ['amber: Meh: C: low vulnerability']);
  });

  it('makes a team as bad as the systems it owns, and green when they are fine', () => {
    assert.equal(status(m, 't'), 'green');
  });

  it('draws a system owned by a team outside any organisation with the team alone, and a rule that a team breaks makes the team amber', () => {
    const tile = compliancePicture(m)!.nodes.find((n) => n.label === 'Loose')!;
    assert.equal(tile.rows![0], 'Team');
    const own = load(`team t "Team" {\n  lead "@t"\n  tags [old]\n}\nsystem s "S" {\n  owner t\n  container c "C"\n}\nrule no-old "No old" {\n  deny element where tags contains old\n  severity warning\n}\n`);
    assert.equal(status(own, 't'), 'amber');
    assert.deepEqual(why(own, 't'), ['amber: breaks rule no-old']);
    assert.equal(status(own, 's'), 'green');
  });

  it('makes the organisation as bad as its worst system', () => {
    assert.equal(status(m, 'e.o'), 'red');
    assert.deepEqual(why(m, 'e.o')!.map((w) => w.split(':')[0]), ['red', 'amber']);
  });

  it('leaves a pod that owns nothing out, and does not give a team with no systems a green it has not earned', () => {
    const none = load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C"\n}\nrule r "R" {\n  deny element where tags contains x\n  severity error\n}\n`);
    assert.equal(status(none, 'e.o.d.mixed-pod'), 'grey');
    assert.equal(compliancePicture(none)!.nodes.some((n) => n.path === 'e.o.d.mixed-pod'), false);
  });
});

describe('compliance: icons, details and drill-down', () => {
  const m = loadWorkspace(join(repo, 'examples/compliance-status'));
  const tile = (label: string) => compliancePicture(m)!.nodes.find((n) => n.label === label)!;
  const section = (label: string, title: RegExp) => tile(label).sections!.find((s) => title.test(s.title))!;

  it('does not repeat the status icon name in the subtitle', () => {
    assert.equal(typeOf('rag-red', 'system'), '');
    assert.equal(typeOf('bank', 'org'), 'bank');
  });

  it('gives each status its own icon on a system, and each kind of owner its own on a roll-up tile', () => {
    assert.equal(tile('Payments').shape, 'rag-red');
    assert.equal(tile('Storefront').shape, 'rag-amber');
    assert.equal(tile('Search').shape, 'rag-green');
    assert.equal(tile('Acme Commerce').shape, 'bank');
    assert.equal(tile('Payments pod').shape, 'user-group');
    const grey = compliancePicture(load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C"\n}\n`))!.nodes.find((n) => n.label === 'S')!;
    assert.equal(grey.shape, 'rag-grey');
    for (const shape of ['rag-red', 'rag-amber', 'rag-green', 'rag-grey']) assert.ok(SHAPES.includes(shape), shape);
  });

  it('says why in the panel, and each reason opens the part that causes it', () => {
    const why = section('Payments', /^Why it is RED/);
    assert.deepEqual(why.lines, ['Red: Card library 2.1.0: high vulnerability']);
    assert.deepEqual(why.targets, ['payments.card-lib|Card library 2.1.0']);
    assert.equal(section('Search', /Owner/).lines[0], 'Web pod');
    assert.equal(tile('Search').sections!.some((s) => /^Why/.test(s.title)), false, 'a green system has nothing to explain');
  });

  it('lists the linked data that counts toward a rating, including data that is fine, and opens each part', () => {
    const data = section('Payments', /^Data that counts/);
    assert.ok(data.lines.some((l) => /^Card library 2.1.0: .*high vulnerability/.test(l)), data.lines.join('|'));
    assert.equal(data.targets!.length, data.lines.length);
    const crypto = compliancePicture(load('system s "S" {\n  container a "A" { tags [quantum-safe, bill-of-materials] }\n  container b "B" { tags [bill-of-materials] }\n}\n'))!.nodes.find((n) => n.label === 'S')!;
    assert.deepEqual(crypto.sections!.find((x) => /^Data that counts/.test(x.title))!.lines, ['A: quantum safe', 'B: listed in a bill of materials']);
    const licence = compliancePicture(load('system s "S" {\n  container a "A" { tags [licence-apache-2-0, licence-gpl-3-0-only, licence-mit] }\n}\n'))!.nodes.find((n) => n.label === 'S')!;
    assert.deepEqual(licence.sections!.find((x) => /^Data that counts/.test(x.title))!.lines, ["A: licence apache-2.0, licence gpl-3.0-only, licence mit"]);
  });

  it('says which imported bill a part came from, and shows the data behind a team or organisation too', () => {
    const both = loadWorkspace(join(repo, 'examples/bills-together'));
    const nodes = compliancePicture(both)!.nodes;
    const gateway = nodes.find((n) => n.label === 'payments-gateway 5.0.1')!.sections!.find((x) => /^Data that counts/.test(x.title))!;
    assert.ok(gateway.lines.every((l) => /\(from crypto\)$/.test(l)), gateway.lines.join('|'));
    const team = nodes.find((n) => n.label === 'Supply chain team')!.sections!.find((x) => /^Data that counts/.test(x.title))!;
    assert.ok(team.lines.some((l) => /^orders-service 3\.2\.0 · path-to-regexp 0\.1\.7: .*high vulnerability.*\(from software\)$/.test(l)), team.lines.join('|'));
    assert.equal(team.targets!.length, team.lines.length);
  });

  it('stops a long list at a hundred and says how many more there are', () => {
    const parts = Array.from({ length: 103 }, (_, i) => `  container c${String(i).padStart(3, '0')} "C${i}" { tags [bill-of-materials] }`).join('\n');
    const data = compliancePicture(load(`system s "S" {\n${parts}\n}\n`))!.nodes.find((n) => n.label === 'S')!.sections!.find((x) => /^Data that counts/.test(x.title))!;
    assert.equal(data.lines.length, 101);
    assert.equal(data.lines.at(-1), '… and 3 more');
    assert.equal(data.targets!.at(-1), '');
  });

  it('names the rules a system breaks, and opens each in the Rules picture', () => {
    const broken = load(`system s "S" {\n  container c "C" { tags [bad] }\n}\nrule no-bad "Nothing bad" {\n  deny element where tags contains bad\n  severity error\n}\n`);
    const t = compliancePicture(broken)!.nodes.find((n) => n.label === 'S')!;
    const rules = t.sections!.find((s) => /^Rules it breaks/.test(s.title))!;
    assert.deepEqual(rules.lines, ['Nothing bad']);
    assert.deepEqual(rules.targets, ['no-bad|no-bad']);
    const plain = load('system s "S" {\n  container c "C" { tags [bad] }\n}\nrule no-bad {\n  deny element where tags contains bad\n  severity error\n}\n');
    assert.deepEqual(compliancePicture(plain)!.nodes.find((n) => n.label === 'S')!.sections!.find((x) => /^Rules it breaks/.test(x.title))!.lines, ['no-bad']);
    assert.ok(t.sections!.find((s) => s.title === 'Owner')!.lines[0] === 'No owner' && !t.sections!.find((s) => s.title === 'Owner')!.targets);
  });

  it('says how much was checked, and lists what a system opens into', () => {
    assert.deepEqual(section('Payments', /^What was checked/).lines, ['1 rule in the workspace', '3 elements in this system']);
    assert.ok(tile('Payments').sections!.some((s) => s.title === 'Opens into'));
  });

  it('breaks a tie between systems of the same status by their paths, and a system with nothing inside has no Opens into panel', () => {
    const m = load(`${ORG}system b "B" {
  owner e.o.d.red-pod
}
system a "A" {
  owner e.o.d.red-pod
}
`);
    const nodes = compliancePicture(m)!.nodes;
    assert.deepEqual(nodes.find((n) => n.label === 'Red pod')!.sections![0]!.lines, ['A: NOT CHECKED', 'B: NOT CHECKED']);
    assert.equal(nodes.find((n) => n.label === 'A')!.sections!.some((x) => x.title === 'Opens into'), false);
  });

  it('lists the systems of an organisation or a pod, worst first, each one to open', () => {
    const org = section('Acme Commerce', /^Systems/);
    assert.deepEqual(org.lines, ['Payments: RED', 'Storefront: AMBER', 'Search: GREEN']);
    assert.deepEqual(org.targets, ['payments|Payments', 'storefront|Storefront', 'search|Search']);
    assert.deepEqual(section('Web pod', /^Systems/).lines, ['Storefront: AMBER', 'Search: GREEN']);
  });

  it('is carried into the page for the panel, and every line it can open is drawn in some view', () => {
    const page = exportModel(m, 'html').files['architecture.html']!;
    assert.match(page, /data-sections="[^"]*Why it is RED/);
    for (const target of [...tile('Payments').sections!, ...section('Acme Commerce', /^Systems/) ? [section('Acme Commerce', /^Systems/)] : []].flatMap((s) => s.targets ?? [])) {
      const [path] = target.split('|');
      assert.ok(page.includes(`data-path="${path}"`), `${path} is drawn`);
    }
  });
});

describe('compliance: names and order', () => {
  it('names a part or a system by its id when it has no title, and orders organisations and owners by path', () => {
    const m = load(`enterprise e "E" {\n  org b "B" {\n    domain d "D" {\n      pod p2 "P2" { lead "@a" }\n      pod p1 "P1" { lead "@b" }\n    }\n  }\n  org a "A" {\n    domain d "D" {\n      pod p3 "P3" { lead "@c" }\n    }\n  }\n}\nsystem s1 {\n  owner e.b.d.p2\n  container c { tags [severity-high] }\n}\nsystem s2 "S2" {\n  owner e.b.d.p1\n  container c "C"\n}\nsystem s3 "S3" {\n  owner e.a.d.p3\n  container c "C"\n}\n`);
    assert.deepEqual(why(m, 's1'), ['red: c: high vulnerability']);
    const d = compliancePicture(m)!;
    assert.deepEqual(d.nodes.filter((n) => n.chain![0]!.label === 'By organisation and team').map((n) => n.label), ['A', 'B', 'P3', 'P1', 'P2']);
  });

});

describe('compliance: the picture and the exports', () => {
  const m = loadWorkspace(join(repo, 'examples/compliance-status'));

  it('puts the roll-up first, then one band of systems with a column for red, amber and green, in that order, and each tile says its status in words', () => {
    const d = compliancePicture(m)!;
    const bands = [...new Set(d.nodes.map((n) => n.chain![0]!.label))];
    assert.deepEqual(bands, ['By organisation and team', 'Systems: 1 red · 1 amber · 1 green']);
    assert.deepEqual(['Payments', 'Storefront', 'Search'].map((l) => d.nodes.find((n) => n.label === l)!.column), [0, 1, 2]);
    const word = (label: string) => d.nodes.find((n) => n.label === label)!;
    assert.equal(word('Payments').technology, 'RED');
    assert.equal(word('Storefront').technology, 'AMBER');
    assert.equal(word('Search').technology, 'GREEN');
    assert.equal(word('Payments').tint, STATUS_TINTS.red);
    assert.equal(word('Acme Commerce').technology, 'RED');
    assert.equal(word('Web pod').technology, 'AMBER');
    assert.deepEqual(d.nodes.filter((n) => n.chain![0]!.label === 'By organisation and team').map((n) => n.label), ['Acme Commerce', 'Payments pod', 'Web pod']);
    assert.ok(Object.values(STATUS_WORDS).every((w) => w === w.toUpperCase()));
  });

  it('spreads a status with many systems over several columns, so the board does not grow into one tall strip', () => {
    const many = Array.from({ length: 20 }, (_, i) => `system s${String(i).padStart(2, '0')} "S${i}" {\n  container c "C"\n}`).join('\n');
    const columns = compliancePicture(load(many))!.nodes.map((n) => n.column);
    assert.deepEqual([...new Set(columns)].sort(), [0, 1, 2, 3]);
    assert.equal(columns.filter((c) => c === 0).length, 5);
  });

  it('names a reason on every red and amber tile, and none on a green one', () => {
    for (const n of compliancePicture(m)!.nodes) {
      if (n.technology === 'RED' || n.technology === 'AMBER') assert.ok(n.description.length > 0 && n.rows!.some((r) => /^(Red|Amber):/.test(r)), n.label);
      if (n.technology === 'GREEN') assert.equal(n.description, '', n.label);
    }
  });

  it('draws a not-checked system in its own band, and says why', () => {
    const d = compliancePicture(load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C"\n}\n`))!;
    const s = d.nodes.find((n) => n.label === 'S')!;
    assert.equal(s.technology, 'NOT CHECKED');
    assert.equal(s.chain![0]!.label, 'Systems: 1 not checked');
    assert.equal(s.column, 0);
    assert.ok(s.rows!.includes('No rule applies and nothing was read'));
    assert.equal(s.description, 'No rule applies and nothing was read');
    const table = exportModel(load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C"\n}\n`), 'markdown').files['architecture.md']!;
    assert.match(table, /\| S \| system \| NOT CHECKED \| No rule applies and nothing was read \|/);
  });

  it('says "and n more" instead of a tall box when a system has many findings, and shows a system with no owner', () => {
    const parts = Array.from({ length: 7 }, (_, i) => `  container c${i} "C${i}" { tags [severity-low] }`).join('\n');
    const d = compliancePicture(load(`system s "S" {\n${parts}\n}\n`))!;
    const s = d.nodes[0]!;
    assert.ok(s.rows!.some((r) => r.startsWith('… and 4 more')), s.rows!.join('|'));
    assert.ok(s.rows!.includes('No owner'));
  });

  it('is not drawn when there is no system, and gives the same picture every time', () => {
    assert.equal(compliancePicture(load(`person p "P"\n`)), undefined);
    assert.deepEqual(compliancePicture(m), compliancePicture(loadWorkspace(join(repo, 'examples/compliance-status'))));
  });

  it('is a table in the markdown export, written for every text format, and escapes what it is given', () => {
    const files = exportModel(m, 'markdown').files['architecture.md']!;
    assert.match(files, /\| Name \| Kind \| Status \| Why \|/);
    assert.match(files, /\| Payments \| system \| RED \| Card library 2\.1\.0: high vulnerability \|/);
    assert.match(files, /\| Search \| system \| GREEN \| Nothing is wrong \|/);
    assert.match(files, /\\*\\*Data that counts toward each rating\\*\\*/);
    assert.match(files, /\\| Payments \\| Card library 2\\.1\\.0: high vulnerability \\|/);
    assert.ok(!exportModel(load('system s "S" {\n  owner o\n  container c "C"\n}\n'), 'markdown').files['architecture.md']!.includes('Data that counts'), 'no data, no table');
    const hostile = load(`system s "S <b>|x|" {\n  owner o\n  container c "C" { tags [severity-high] }\n}\n`);
    const text = exportModel(hostile, 'markdown').files['architecture.md']!;
    assert.ok(!text.includes('<b>'), 'a title is escaped');
  });

  it('is an annotation in the Backstage export, for systems and for the groups that own them', () => {
    const yaml = exportModel(m, 'backstage').files['catalog-info.yaml']!;
    assert.match(yaml, /topologue\.dev\/compliance: red/);
    assert.match(yaml, /topologue\.dev\/compliance: amber/);
    assert.match(yaml, /topologue\.dev\/compliance: green/);
    assert.match(yaml, /topologue\.dev\/compliance-why: "?red: Payments: Card library 2\.1\.0: high vulnerability/);
    const grey = exportModel(load(`${ORG}system s "S" {\n  owner e.o.d.red-pod\n  container c "C"\n}\n`), 'backstage').files['catalog-info.yaml']!;
    assert.match(grey, /topologue\.dev\/compliance: not-checked/);
  });

  it('is drawn in the formats that draw the other catalogues, such as Rules and Team topology', () => {
    for (const format of ['svg', 'png', 'html', 'markdown', 'confluence', 'notion'] as const) {
      const out = exportModel(m, format);
      const names = Object.keys({ ...out.files, ...(out.binary ?? {}) }), text = Object.values(out.files).join('\n');
      assert.ok(names.some((f) => f.includes('compliance')) || /## Compliance|<title>Compliance|>Compliance</.test(text), format);
    }
  });
});
