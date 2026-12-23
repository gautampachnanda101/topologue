/**
 * A bill of materials as a drawing: one box for each part, grouped by licence (or by kind of cryptographic asset) and coloured by
 * what that means: green for a licence that asks little, amber for one that asks for changes to be shared, red for one that asks for
 * everything to be. A part with a known vulnerability says so in its box and its incoming connectors are marked. Whatever else in the
 * workspace ships the system, such as a service that has an arrow to it, is drawn outside with its own connector.
 * It is undefined when no system holds parts.
 */
import { relationType, type Element, type Model } from '@topologue/core';
import { slug } from './bom.js';
import { clean, wrap, type Drawable, type GEdge, type GNode } from './graph.js';

type Family = 'permissive' | 'weak copyleft' | 'strong copyleft' | 'not stated';

/** The colour of each family, light enough for dark text. The same colours are written in the docs. */
export const FAMILY_TINTS: Record<Family, string> = { permissive: '#d6efd8', 'weak copyleft': '#fff0b8', 'strong copyleft': '#f8d2d2', 'not stated': '#e4e4e4' };

/**
 * Each kind of bill has its own colours, so that a software bill, a hardware bill and a cryptographic bill do not look alike:
 * software keeps the traffic lights (green, amber, red, grey), hardware is blue and violet, and cryptography is teal, violet and rose.
 * The meaning is the same in all three, from least to most to look at, and the words in each box always say it too.
 */
export const HARDWARE_TINTS: Record<Family, string> = { permissive: '#d3e3f6', 'weak copyleft': '#e2d8f3', 'strong copyleft': '#f3d3e6', 'not stated': '#e4e8ee' };
export const CRYPTO_TINTS = { safe: '#c9ece6', 'quantum vulnerable': '#e3d7f6', weak: '#f6cfdc', unknown: '#e4e8ee' } as const;

/** The icon each kind of part is drawn with when the bill did not give it one (a plain `component` is the default, and is not drawn). A device already has `iot`, and a cryptographic asset `lock`, `key` or `certificate`. */
const DEFAULT_SHAPE = { software: 'sdk', hardware: 'iot', crypto: 'lock' } as const;

/** Which family a licence belongs to, from its SPDX id or name. Licences that are not recognised are `not stated`: they need a person to read them. */
export function licenceFamily(licence: string): Family {
  const l = licence.toLowerCase();
  if (/\b(agpl|gpl|sspl|osl|eupl)/.test(l.replace(/\blgpl/g, ''))) return 'strong copyleft';
  if (/\b(lgpl|mpl|epl|cddl|cpl)/.test(l)) return 'weak copyleft';
  if (/\b(mit|isc|bsd|apache|zlib|unlicense|cc0|0bsd|bsl|python|psf|wtfpl)/.test(l)) return 'permissive';
  return 'not stated';
}

const prop = (e: Element, key: string): string | undefined => { const v = e.properties[key]?.[0]; return typeof v === 'string' && v.trim() ? v.trim() : undefined; };
const SEVERITY = ['critical', 'high', 'medium', 'low'];
const ASSETS = ['algorithm', 'certificate', 'related-crypto-material', 'protocol'];

export function billOfMaterials(model: Model): Drawable | undefined {
  const sorted = [...model.elements.values()].sort((a, b) => (a.path < b.path ? -1 : 1));
  const roots = sorted.filter((e) => e.kind === 'system' && (e.tags.includes('bill-of-materials') || e.children.some((c) => model.elements.get(c)?.kind === 'library')));
  if (!roots.length) return undefined;
  const nodes: GNode[] = [], edges: GEdge[] = [], index = new Map<string, string>();
  const rootOf = (path: string) => roots.find((r) => path.startsWith(r.path + '.'));
  const parts = sorted.filter((e) => rootOf(e.path) && ['library', 'container', 'component'].includes(e.kind));
  const worst = new Map<string, number>();

  for (const p of parts) {
    const root = rootOf(p.path)!;
    const licence = prop(p, 'x-licence'), asset = ASSETS.find((a) => p.tags.includes(a)), vulns = prop(p, 'x-vulnerabilities');
    const level = SEVERITY.findIndex((s) => p.tags.includes(`severity-${s}`));
    if (vulns) worst.set(p.path, level < 0 ? SEVERITY.length : level);
    // Each kind of bill has its own colours. A cryptographic part is coloured by how it stands against weak algorithms and quantum
    // computers, not by licence; software and hardware are coloured by what the licence asks.
    const kind = asset ? 'crypto' : p.tags.includes('hardware') ? 'hardware' : 'software';
    const family = licence ? licenceFamily(licence) : 'not stated';
    const tint = kind === 'crypto' ? (p.tags.includes('weak-crypto') ? CRYPTO_TINTS.weak : p.tags.includes('quantum-vulnerable') ? CRYPTO_TINTS['quantum vulnerable'] : p.tags.includes('quantum-safe') ? CRYPTO_TINTS.safe : CRYPTO_TINTS.unknown)
      : kind === 'hardware' ? HARDWARE_TINTS[family] : FAMILY_TINTS[family];
    const group = asset ? asset.replace(/-/g, ' ') : licence ?? 'No licence stated';
    // A row is as wide as the box allows: a longer one is wrapped, not cut off at the edge.
    const rows = [
      ...(licence ? [`Licence: ${licence}`] : []), ...(asset && p.technology ? [clean(p.technology)] : []), ...(vulns ? vulns.split(', ').map((v) => `Vulnerable ${v}`) : []),
      ...(p.tags.includes('weak-crypto') ? ['Weak or out of date'] : []),
    ].flatMap((row) => wrap(row, 28));
    index.set(p.path, `n${nodes.length}`);
    nodes.push({
      id: index.get(p.path)!, path: p.path, label: clean(p.title ?? p.id), kind: p.kind, technology: clean(licence ?? p.technology), description: clean(p.description),
      external: false, lane: '', shape: p.shape && p.shape !== 'component' ? p.shape : DEFAULT_SHAPE[kind], icon: p.icon, tint,
      group: clean(group), chain: [{ label: clean(group), path: `${root.path}#${slug(group)}`, shape: root.shape, icon: root.icon }],
      ...(rows.length ? { rows } : {}),
    });
  }

  const seen = new Set<string>();
  for (const r of model.relationships) {
    const from = index.get(r.source), to = index.get(r.target);
    if (r.flow || !from || !to || from === to || seen.has(`${from}|${to}`) || !seen.add(`${from}|${to}`)) continue;
    const severity = worst.get(r.target);
    edges.push({
      from, to, label: clean(r.label ?? (relationType(r) === 'depends-on' ? 'depends on' : 'uses')), async: r.async,
      ...(severity === undefined ? {} : { tone: severity <= 1 ? 'bad' as const : 'warn' as const }),
    });
  }

  // What ships a system: anything outside it with an arrow to the system or to one of its parts.
  const box = (e: Element, rows?: string[]): string => {
    if (!index.has(e.path)) {
      index.set(e.path, `n${nodes.length}`);
      nodes.push({ id: index.get(e.path)!, path: e.path, label: clean(e.title ?? e.id), kind: e.kind, technology: clean(e.technology), description: clean(e.description), external: e.readOnly || e.kind === 'external', lane: '', shape: e.shape, icon: e.icon, ...(rows ? { rows } : {}) });
    }
    return index.get(e.path)!;
  };
  for (const r of model.relationships) {
    const root = rootOf(r.target + '.'), shipper = model.elements.get(r.source);
    if (r.flow || !root || !shipper || rootOf(shipper.path + '.')) continue;
    edges.push({ from: box(shipper, ['Ships this bill']), to: index.get(r.target) ?? box(root), label: clean(r.label ?? 'ships'), async: r.async });
  }
  return { name: 'bill-of-materials', title: 'Bill of materials', nodes, edges, lineage: true };
}
