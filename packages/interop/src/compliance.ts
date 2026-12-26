/**
 * How well each system, team and organisation stands against the rules and the data the workspace already holds, as red, amber or
 * green, with the reason for every one that is not green. Nothing here is written by hand: a status comes from a rule that is broken, or from a
 * tag that a bill of materials wrote (a vulnerability, weak cryptography), or from a system that has no owner.
 *
 * - **red**: a rule with severity `error` is broken, or a part has weak cryptography or a high or critical vulnerability.
 * - **amber**: a rule with severity `warning` is broken, a part has a lower vulnerability, or a system has no owner.
 * - **green**: something was checked and nothing is wrong.
 * - **not checked**: nothing was checked: the workspace has no rule, and the system holds no data that says anything. It is never green.
 *
 * The worst status of the parts is the status of the whole. The date is never read, so the same workspace always gives the same answer.
 */
import { ruleHits, type Element, type Model } from '@topologue/core';
import { clean, levels, wrap, type Drawable, type GNode } from './graph.js';

export type Status = 'red' | 'amber' | 'green' | 'grey';
/** One reason for a status: what is wrong, on which element, and the rule that says so when there is one. */
export interface Finding { status: 'red' | 'amber'; text: string; on: string; rule?: string; }
export interface Standing { status: Status; findings: Finding[]; }

/** The colours of the statuses, light enough for dark text. The words in each box say the same, so colour is never the only signal. */
export const STATUS_TINTS: Record<Status, string> = { red: '#f7b9b4', amber: '#ffd980', green: '#a9dca4', grey: '#d6dbe0' };
export const STATUS_WORDS: Record<Status, string> = { red: 'RED', amber: 'AMBER', green: 'GREEN', grey: 'NOT CHECKED' };
/** The icon of each status, and of each kind of owner, so that a tile can be told apart from its neighbours by shape as well as colour. */
const STATUS_ICONS: Record<Status, string> = { red: 'rag-red', amber: 'rag-amber', green: 'rag-green', grey: 'rag-grey' };
const OWNER_ICONS: Record<string, string> = { org: 'bank', pod: 'user-group', team: 'user-group' };
const NOT_CHECKED = 'No rule applies and nothing was read';
const RANK: Record<Status, number> = { grey: 0, green: 1, amber: 2, red: 3 };
const STATUSES = ['red', 'amber', 'green', 'grey'] as const;
/** Tags that say a part has been looked at, so that a system with nothing wrong is green and not "not checked". */
const CHECKED_TAGS = /^(bill-of-materials|weak-crypto|quantum-safe|quantum-vulnerable|severity-.+|licence-.+)$/;
const SEVERITIES = ['critical', 'high', 'medium', 'low'];

const worst = (a: Status, b: Status): Status => (RANK[b] > RANK[a] ? b : a);
const label = (e: Element): string => clean(e.title ?? e.id);
const systemOf = (e: Element): string | undefined => (e.kind === 'system' ? e.path : e.system);
const byPath = (a: string, b: string): number => (a < b ? -1 : 1);
const sorted = (paths: Iterable<string>): string[] => [...paths].sort(byPath);
const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;
/** "1 red · 2 green" for a set of statuses, worst first, leaving out the ones that are not there. */
const tally = (statuses: Status[]): string => STATUSES.filter((k) => statuses.includes(k))
  .map((k) => `${statuses.filter((x) => x === k).length} ${k === 'grey' ? 'not checked' : k}`).join(' · ');

interface Evidence { byPath: Map<string, Finding[]>; checked: Map<string, string[]>; anyRule: boolean; rules: Element[]; }

/** What is wrong with each element, by path: the rules it breaks and the data that says so. */
function evidence(model: Model): Evidence {
  const byPath = new Map<string, Finding[]>(), checked = new Map<string, string[]>();
  const add = (path: string, f: Finding) => byPath.set(path, [...(byPath.get(path) ?? []), f]);
  const rules = [...model.elements.values()].filter((e) => e.kind === 'rule' && e.rule);
  const hits = ruleHits(model);
  for (const rule of rules) {
    const severity = rule.rule!.severity;
    if (severity === 'info') continue;
    for (const path of new Set(hits.get(rule.path) ?? [])) add(path, { status: severity === 'error' ? 'red' : 'amber', text: `breaks rule ${rule.id}`, on: path, rule: rule.path });
  }
  for (const e of model.elements.values()) {
    const read = e.tags.filter((t) => CHECKED_TAGS.test(t));
    if (read.length) checked.set(e.path, read);
    if (e.tags.includes('weak-crypto')) add(e.path, { status: 'red', text: 'weak or out of date cryptography', on: e.path });
    const level = SEVERITIES.find((s) => e.tags.includes(`severity-${s}`));
    if (level) add(e.path, { status: level === 'critical' || level === 'high' ? 'red' : 'amber', text: `${level} vulnerability`, on: e.path });
  }
  return { byPath, checked, anyRule: rules.length > 0, rules };
}

const unique = (list: Finding[]): Finding[] => [...new Map(list.map((f) => [`${f.status}|${f.on}|${f.text}`, f])).values()];
const statusOf = (list: Finding[], seen: boolean): Status => list.reduce<Status>((s, f) => worst(s, f.status), seen ? 'green' : 'grey');

/** The standing of one system: what is wrong with it and with each part inside it. */
function standingOfSystem(model: Model, sys: Element, ev: Evidence): Standing {
  const parts = [...model.elements.values()].filter((e) => systemOf(e) === sys.path);
  const list = parts.flatMap((e) => (ev.byPath.get(e.path) ?? []).map((f) => (e === sys ? f : { ...f, text: `${label(e)}: ${f.text}` })));
  if (!sys.owner && !sys.readOnly) list.push({ status: 'amber', text: 'has no owner', on: sys.path });
  const findings = unique(list);
  return { status: statusOf(findings, ev.anyRule || parts.some((e) => ev.checked.has(e.path))), findings };
}

/** A team, pod or organisation is as bad as the worst system it owns or holds, and says which. */
function standingOfGroup(path: string, members: Element[], ev: Evidence, systems: Map<string, Standing>): Standing {
  const own = ev.byPath.get(path) ?? [];
  const inherited = members.flatMap((m) => systems.get(m.path)!.findings.map((f) => ({ ...f, text: `${label(m)}: ${f.text}` })));
  const findings = unique([...own, ...inherited]);
  const seen = own.length > 0 || members.some((m) => systems.get(m.path)!.status !== 'grey');
  return { status: statusOf(findings, seen), findings };
}

/** The standing of every system, team, pod and organisation, by path. */
export function compliance(model: Model): Map<string, Standing> {
  const ev = evidence(model);
  const out = new Map<string, Standing>();
  const systems = sorted([...model.elements.values()].filter((e) => e.kind === 'system').map((e) => e.path)).map((p) => model.elements.get(p)!);
  for (const sys of systems) out.set(sys.path, standingOfSystem(model, sys, ev));
  const pathsOf = (...kinds: string[]) => sorted([...model.elements.values()].filter((e) => kinds.includes(e.kind)).map((e) => e.path));
  for (const owner of pathsOf('team', 'pod')) out.set(owner, standingOfGroup(owner, systems.filter((s) => s.owner === owner), ev, out));
  for (const org of pathsOf('org')) out.set(org, standingOfGroup(org, systems.filter((s) => s.org === org), ev, out));
  return out;
}

const reasonRows = (list: Finding[], max: number): string[] => {
  const lines = list.map((f) => `${f.status === 'red' ? 'Red' : 'Amber'}: ${f.text}`);
  const shown = lines.slice(0, max);
  if (lines.length > shown.length) shown.push(`… and ${lines.length - shown.length} more`);
  return shown.flatMap((line) => wrap(line, WIDTH));
};
/** A line in the panel that opens an element in the view that draws it. */
const target = (e: Element): string => clean(`${e.path}|${e.title ?? e.id}`);
type Sections = NonNullable<GNode['sections']>;

/** The data that counts toward a rating, as one line a part: a library with its licence and vulnerability, a cipher with its quantum level. */
const said = (tags: string[]): string => tags.filter((t) => t !== 'bill-of-materials').map((t) => /^licence-/.test(t) ? t.replace('licence-', 'licence ').replace(/(\d)-(?=\d)/g, '$1.') : t.replace(/^severity-(.+)$/, '$1 vulnerability').replaceAll('-', ' ')).join(', ');

/** How many characters of a line fit inside a tile. */
const WIDTH = 26;
const SHOWN = 100;
/**
 * The linked data that counts toward a rating: every part of the given systems that a bill of materials or a cryptographic bill
 * described, with what it said and which imported bill it came from, including the parts that are fine. Each line opens the part.
 */
function counted(model: Model, ev: Evidence, systems: Element[], named: boolean): Sections[number] | undefined {
  const owner = new Map(systems.map((x) => [x.path, x]));
  const read = [...model.elements.values()].filter((e) => owner.has(systemOf(e) ?? '') && ev.checked.has(e.path) && !(e.kind === 'system' && !said(ev.checked.get(e.path)!))).sort((a, b) => byPath(a.path, b.path));
  if (!read.length) return undefined;
  const shown = read.slice(0, SHOWN);
  const lines = shown.map((e) => clean(`${named ? `${label(owner.get(systemOf(e)!)!)} · ` : ''}${label(e)}: ${said(ev.checked.get(e.path)!) || 'listed in a bill of materials'}${e.workspace ? ` (from ${e.workspace})` : ''}`));
  const more = read.length - shown.length;
  return { title: 'Data that counts toward this rating (choose one to open the part)', lines: more ? [...lines, `… and ${more} more`] : lines, targets: more ? [...shown.map(target), ''] : shown.map(target) };
}

/** The panel for a system: why it has its status, and where to go next: the part at fault, the rule, the owner, what is inside. */
function systemSections(model: Model, sys: Element, standing: Standing, ev: Evidence): Sections {
  const out: Sections = [];
  const at = standing.findings.map((f) => ({ f, el: model.elements.get(f.on)! }));
  if (at.length) out.push({ title: `Why it is ${STATUS_WORDS[standing.status]} (choose one to open the part)`, lines: at.map(({ f }) => clean(`${f.status === 'red' ? 'Red' : 'Amber'}: ${f.text}`)), targets: at.map(({ el }) => target(el)) });
  const rules = [...new Set(standing.findings.flatMap((f) => (f.rule ? [f.rule] : [])))].map((r) => model.elements.get(r)!);
  if (rules.length) out.push({ title: 'Rules it breaks (choose one to open it)', lines: rules.map((r) => clean(r.title ?? r.id)), targets: rules.map((r) => clean(`${r.path}|${r.id}`)) });
  const owner = sys.owner ? model.elements.get(sys.owner) : undefined;
  const data = counted(model, ev, [sys], false);
  if (data) out.push(data);
  out.push({ title: 'Owner', lines: [owner ? label(owner) : 'No owner'], ...(owner ? { targets: [target(owner)] } : {}) });
  out.push({ title: 'What was checked', lines: [ev.anyRule ? `${plural(ev.rules.length, 'rule')} in the workspace` : 'No rule in the workspace', `${plural([...model.elements.values()].filter((e) => systemOf(e) === sys.path).length, 'element')} in this system`] });
  return [...out, ...(levels(model, sys) ?? [])];
}

/** The panel for an organisation, pod or team: its systems, worst first, each one to open. */
function groupSections(model: Model, members: Element[], standings: Map<string, Standing>, ev: Evidence): Sections {
  const order = [...members].sort((a, b) => RANK[standings.get(b.path)!.status] - RANK[standings.get(a.path)!.status] || byPath(a.path, b.path));
  const data = counted(model, ev, order, true);
  return [{ title: 'Systems, worst first (choose one to open it)', lines: order.map((m) => `${label(m)}: ${STATUS_WORDS[standings.get(m.path)!.status]}`), targets: order.map(target) }, ...(data ? [data] : [])];
}

const GROUP_BAND = 'By organisation and team';

/** The tiles of the roll-up band: an organisation, then each pod or team that owns a system. */
function rollupTiles(model: Model, systems: Element[], standings: Map<string, Standing>, ev: Evidence): GNode[] {
  const membersBy = (key: 'org' | 'owner') => {
    const out = new Map<string, Element[]>();
    for (const sys of systems) { const k = sys[key]; if (k && model.elements.get(k)) out.set(k, [...(out.get(k) ?? []), sys]); }
    return out;
  };
  const orgs = membersBy('org'), owners = membersBy('owner');
  return [...sorted(orgs.keys()).map((k): [string, Element[]] => [k, orgs.get(k)!]), ...sorted(owners.keys()).map((k): [string, Element[]] => [k, owners.get(k)!])].map(([path, members], i) => {
    const e = model.elements.get(path)!, s = standings.get(path)!;
    return {
      id: `n${i}`, path, label: label(e), kind: e.kind, technology: STATUS_WORDS[s.status], description: s.status === 'grey' ? NOT_CHECKED : clean(s.findings.map((f) => f.text).join('; ')),
      external: false, lane: '', shape: OWNER_ICONS[e.kind], icon: e.icon, tint: STATUS_TINTS[s.status],
      rows: [plural(members.length, 'system'), tally(members.map((m) => standings.get(m.path)!.status)), ...reasonRows(s.findings, 2)],
      sections: groupSections(model, members, standings, ev), group: GROUP_BAND, chain: [{ label: GROUP_BAND, path: 'compliance#0-rollup' }],
    };
  });
}

/** The tiles of one status band: a system with its owner, its reasons, and the panel to drill into. */
function systemTiles(model: Model, systems: Element[], standings: Map<string, Standing>, ev: Evidence, first: number): GNode[] {
  const tiles: GNode[] = [];
  // One band for every system, with a column for each status, worst on the left, so that the counts read straight across.
  const band = `Systems: ${tally(systems.map((sys) => standings.get(sys.path)!.status))}`;
  const chain = [{ label: band, path: 'compliance#1-systems' }];
  // A status with many systems takes more than one column, so the board grows wide as well as tall and stays a sensible shape.
  const rows = Math.max(4, Math.ceil(Math.sqrt(systems.length)));
  let base = 0;
  for (const status of STATUSES) {
    const here = systems.filter((x) => standings.get(x.path)!.status === status);
    for (const [i, sys] of here.entries()) {
      const s = standings.get(sys.path)!, owner = sys.owner ? model.elements.get(sys.owner) : undefined, org = sys.org ? model.elements.get(sys.org) : undefined;
      const who = owner ? [label(owner), ...(org ? [label(org)] : [])].join(' · ') : 'No owner';
      tiles.push({
        id: `n${first + tiles.length}`, path: sys.path, label: label(sys), kind: 'system', technology: STATUS_WORDS[status], description: status === 'grey' ? NOT_CHECKED : clean(s.findings.map((f) => f.text).join('; ')),
        external: false, lane: owner ? label(owner) : '', shape: STATUS_ICONS[status], icon: sys.icon, tint: STATUS_TINTS[status], column: base + Math.floor(i / rows),
        rows: [...wrap(who, WIDTH), ...(s.findings.length ? reasonRows(s.findings, 4) : [status === 'grey' ? NOT_CHECKED : 'Nothing is wrong'])],
        sections: systemSections(model, sys, s, ev), group: band, chain,
      });
    }
    base += Math.ceil(here.length / rows);
  }
  return tiles;
}

/**
 * The Compliance picture, as a board. The top band is the roll-up: one tile for each organisation and each pod or team that owns a
 * system, coloured by its status. Under it is a band for each status that is there, worst first: red, amber, green, not checked, and in
 * each band a tile for each system. What needs attention is therefore always at the top. Choosing a tile opens a panel that says why,
 * and each line in it opens the part, the rule, the owner or the system in the picture that draws it.
 */
export function compliancePicture(model: Model): Drawable | undefined {
  const systems = sorted([...model.elements.values()].filter((e) => e.kind === 'system').map((e) => e.path)).map((p) => model.elements.get(p)!);
  if (!systems.length) return undefined;
  const standings = compliance(model), ev = evidence(model);
  const roll = rollupTiles(model, systems, standings, ev);
  const nodes = [...roll, ...systemTiles(model, systems, standings, ev, roll.length)];
  return { name: 'compliance', title: 'Compliance', nodes, edges: [], lineage: true, layered: true };
}
