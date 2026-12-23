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
import { clean, wrap, type Drawable, type GNode } from './graph.js';

export type Status = 'red' | 'amber' | 'green' | 'grey';
export interface Finding { status: 'red' | 'amber'; text: string; }
export interface Standing { status: Status; findings: Finding[]; }

/** The colours of the statuses, light enough for dark text. The words in each box say the same, so colour is never the only signal. */
export const STATUS_TINTS: Record<Status, string> = { red: '#f6c9c9', amber: '#ffe3a3', green: '#cdeacb', grey: '#e4e4e4' };
export const STATUS_WORDS: Record<Status, string> = { red: 'RED', amber: 'AMBER', green: 'GREEN', grey: 'NOT CHECKED' };
const RANK: Record<Status, number> = { grey: 0, green: 1, amber: 2, red: 3 };
const worst = (a: Status, b: Status): Status => (RANK[b] > RANK[a] ? b : a);
/** Tags that say a part has been looked at, so that a system with nothing wrong is green and not "not checked". */
const CHECKED_TAGS = /^(bill-of-materials|weak-crypto|quantum-safe|quantum-vulnerable|severity-.+|licence-.+)$/;

const label = (e: Element): string => clean(e.title ?? e.id);
const systemOf = (e: Element): string | undefined => (e.kind === 'system' ? e.path : e.system);

/** What is wrong with each element, by path: the rules it breaks and the data that says so. */
function findings(model: Model): { byPath: Map<string, Finding[]>; checked: Set<string>; anyRule: boolean } {
  const byPath = new Map<string, Finding[]>(), checked = new Set<string>();
  const add = (path: string, f: Finding) => byPath.set(path, [...(byPath.get(path) ?? []), f]);
  const rules = [...model.elements.values()].filter((e) => e.kind === 'rule' && e.rule);
  const hits = ruleHits(model);
  for (const rule of rules) {
    const severity = rule.rule!.severity;
    if (severity === 'info') continue;
    for (const path of new Set(hits.get(rule.path) ?? [])) add(path, { status: severity === 'error' ? 'red' : 'amber', text: `breaks rule ${rule.id}` });
  }
  for (const e of model.elements.values()) {
    if (e.tags.some((t) => CHECKED_TAGS.test(t))) checked.add(e.path);
    if (e.tags.includes('weak-crypto')) add(e.path, { status: 'red', text: 'weak or out of date cryptography' });
    const level = ['critical', 'high', 'medium', 'low'].find((s) => e.tags.includes(`severity-${s}`));
    if (level) add(e.path, { status: level === 'critical' || level === 'high' ? 'red' : 'amber', text: `${level} vulnerability` });
  }
  return { byPath, checked, anyRule: rules.length > 0 };
}

/** The standing of every system, team, pod and organisation, by path. */
export function compliance(model: Model): Map<string, Standing> {
  const { byPath, checked, anyRule } = findings(model);
  const out = new Map<string, Standing>();
  const systems = [...model.elements.values()].filter((e) => e.kind === 'system').sort((a, b) => (a.path < b.path ? -1 : 1));
  const standing = (list: Finding[], wasChecked: boolean): Standing => {
    const status = list.reduce<Status>((s, f) => worst(s, f.status), wasChecked ? 'green' : 'grey');
    return { status, findings: list };
  };
  const unique = (list: Finding[]): Finding[] => [...new Map(list.map((f) => [`${f.status}|${f.text}`, f])).values()];
  for (const sys of systems) {
    const parts = [...model.elements.values()].filter((e) => systemOf(e) === sys.path);
    const list = parts.flatMap((e) => (byPath.get(e.path) ?? []).map((f) => (e === sys ? f : { ...f, text: `${label(e)}: ${f.text}` })));
    if (!sys.owner && !sys.readOnly) list.push({ status: 'amber', text: 'has no owner' });
    out.set(sys.path, standing(unique(list), anyRule || parts.some((e) => checked.has(e.path))));
  }
  // A team, pod or organisation is as bad as the worst system it owns or holds, and says which.
  const roll = (path: string, members: Element[]) => {
    const own = byPath.get(path) ?? [];
    const list = [...own, ...members.flatMap((m) => out.get(m.path)!.findings.map((f) => ({ ...f, text: `${label(m)}: ${f.text}` })))];
    const known = members.map((m) => out.get(m.path)!.status);
    const status = list.reduce<Status>((s, f) => worst(s, f.status), known.some((k) => k !== 'grey') || own.length ? 'green' : 'grey');
    out.set(path, { status, findings: unique(list) });
  };
  const pathsOf = (...kinds: string[]) => [...model.elements.values()].filter((e) => kinds.includes(e.kind)).map((e) => e.path).sort();
  for (const owner of pathsOf('team', 'pod')) roll(owner, systems.filter((s) => s.owner === owner));
  for (const org of pathsOf('org')) roll(org, systems.filter((s) => s.org === org));
  return out;
}

/** What a box says when nothing was checked, in the picture and in the table. */
const NOT_CHECKED = 'No rule applies and nothing was read';
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
/** "1 red · 2 green" for a set of statuses, worst first, leaving out the ones that are not there. */
const tally = (statuses: Status[]): string => (['red', 'amber', 'green', 'grey'] as const).filter((k) => statuses.includes(k))
  .map((k) => `${statuses.filter((x) => x === k).length} ${k === 'grey' ? 'not checked' : k}`).join(' · ');

/**
 * The Compliance picture, as a board. The top band is the roll-up: one tile for each organisation and each pod or team that owns a
 * system, coloured by its status. Under it is a band for each status that is there, worst first: red, amber, green, not checked,
 * and in each band a tile for each system with the reasons it is there. What needs attention is therefore always at the top.
 */
export function compliancePicture(model: Model): Drawable | undefined {
  const systems = [...model.elements.values()].filter((e) => e.kind === 'system').sort((a, b) => (a.path < b.path ? -1 : 1));
  if (!systems.length) return undefined;
  const standings = compliance(model);
  const nodes: GNode[] = [];
  const reasonRows = (list: Finding[]): string[] => {
    const lines = list.map((f) => `${f.status === 'red' ? 'Red' : 'Amber'}: ${f.text}`);
    const shown = lines.slice(0, 4);
    if (lines.length > shown.length) shown.push(`… and ${lines.length - shown.length} more`);
    return shown.flatMap((line) => wrap(line, 30));
  };

  // The roll-up: an organisation, then each pod or team that owns a system.
  const owners = new Map<string, Element[]>();
  for (const sys of systems) if (sys.owner && model.elements.get(sys.owner)) owners.set(sys.owner, [...(owners.get(sys.owner) ?? []), sys]);
  const orgs = new Map<string, Element[]>();
  for (const sys of systems) if (sys.org && model.elements.get(sys.org)) orgs.set(sys.org, [...(orgs.get(sys.org) ?? []), sys]);
  const rollup = [...[...orgs.keys()].sort().map((k): [string, Element[]] => [k, orgs.get(k)!]), ...[...owners.keys()].sort().map((k): [string, Element[]] => [k, owners.get(k)!])];
  for (const [path, members] of rollup) {
    const e = model.elements.get(path)!, s = standings.get(path)!;
    nodes.push({
      id: `n${nodes.length}`, path, label: label(e), kind: e.kind, technology: STATUS_WORDS[s.status], description: s.status === 'grey' ? NOT_CHECKED : clean(s.findings.map((f) => f.text).join('; ')),
      external: false, lane: '', shape: e.shape, icon: e.icon, tint: STATUS_TINTS[s.status],
      rows: [plural(members.length, 'system'), tally(members.map((m) => standings.get(m.path)!.status)), ...reasonRows(s.findings.slice(0, 2))],
      group: 'By organisation and team', chain: [{ label: 'By organisation and team', path: 'compliance#0-rollup' }],
    });
  }

  // The systems, worst first, in a band for each status.
  // The bands are drawn in the order of their paths, so the numbers keep them as roll-up, red, amber, green, not checked.
  const order = (['red', 'amber', 'green', 'grey'] as const);
  for (const status of order) {
    const here = systems.filter((sys) => standings.get(sys.path)!.status === status);
    if (!here.length) continue;
    const band = `${STATUS_WORDS[status]}: ${plural(here.length, 'system')}`;
    for (const sys of here) {
      const s = standings.get(sys.path)!, owner = sys.owner ? model.elements.get(sys.owner) : undefined, org = sys.org ? model.elements.get(sys.org) : undefined;
      const who = owner ? [label(owner), ...(org ? [label(org)] : [])].join(' · ') : 'No owner';
      nodes.push({
        id: `n${nodes.length}`, path: sys.path, label: label(sys), kind: 'system', technology: STATUS_WORDS[status], description: status === 'grey' ? NOT_CHECKED : clean(s.findings.map((f) => f.text).join('; ')),
        external: false, lane: owner ? label(owner) : '', shape: sys.shape, icon: sys.icon, tint: STATUS_TINTS[status],
        rows: [...wrap(who, 30), ...(s.findings.length ? reasonRows(s.findings) : [status === 'grey' ? NOT_CHECKED : 'Nothing is wrong'])],
        group: band, chain: [{ label: band, path: `compliance#${order.indexOf(status) + 1}-${status}` }],
      });
    }
  }
  return { name: 'compliance', title: 'Compliance', nodes, edges: [], lineage: true, layered: true };
}
