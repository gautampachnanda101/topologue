/** Exporters for the diagram languages in SPEC.md sections 7 and 7.1. All output is deterministic. */
import { allViews, computeView, type Model, type NeighbourOptions } from '@topologue/core';
import { asciiArt } from './ascii.js';
import { confluence, docx, markdown, notion } from './documents.js';
import { html } from './html.js';
import { billOfMaterials } from './billview.js';
import { compliancePicture } from './compliance.js';
import { apiCatalogue, apiReference, decisionLog, infrastructureMap, layerView, ruleCatalogue, securityMap, teamTopology, clean, dataModel, entities, eventCatalogue, graphOf, graphs, type Entity, type Drawable, type GNode } from './graph.js';
import { mermaidForView } from './c4text.js';
import { pdf } from './pdf.js';
import { png } from './png.js';
import { BOX, boxHeight, crossings, nesting, scene, SPACING, type Scene, type Tweak } from './scene.js';
import { svg } from './svg.js';
import type { ExportResult, MappingNote } from './types.js';

export const DIAGRAM_FORMATS = [
  'html', 'svg', 'png', 'pdf', 'docx', 'markdown', 'confluence', 'notion', 'plantuml', 'c4plantuml', 'd2', 'graphviz', 'excalidraw', 'nomnoml', 'umlet', 'dbml', 'erd', 'bpmn', 'actdiag',
  'seqdiag', 'blockdiag', 'nwdiag', 'pikchr', 'tikz', 'ditaa', 'svgbob', 'goat', 'vega', 'vegalite',
] as const;
export type DiagramFormat = (typeof DIAGRAM_FORMATS)[number];

type Files = Record<string, string>;

/** Double-quoted string for the languages that use backslash escapes. */
const q = (s: string) => '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
/** For languages with no reliable escape: swap the delimiters out. */
const plain = (s: string, banned: RegExp) => s.replace(banned, ' ').replace(/\s+/g, ' ').trim();
const xml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const lines = (xs: string[]) => xs.join('\n') + '\n';

const stepLabel = (e: { step?: number; label: string }) => (e.step ? `${e.step}. ` : '') + e.label;

/** Nodes in boundary order: ungrouped first, then each boundary, with boundaries inside one another kept together. */
function byGroup(g: Drawable): [string | undefined, GNode[]][] {
  const key = (n: GNode) => (n.chain?.length ? n.chain.at(-1)!.path : n.group);
  const out = new Map<string | undefined, GNode[]>([[undefined, []]]);
  for (const n of g.nodes) (out.get(key(n)) ?? out.set(key(n), []).get(key(n))!).push(n);
  const parts = (k: string | undefined) => k!.split('.');
  const before = (a: string | undefined, b: string | undefined) => {
    const [x, y] = [parts(a), parts(b)];
    for (let i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return x[i]! < y[i]! ? -1 : 1;
    return x.length - y.length;
  };
  const loose = out.get(undefined)!;
  const named = [...out].filter(([k, ns]) => k !== undefined && ns.length).sort(([a], [b]) => before(a, b));
  return loose.length ? [[undefined, loose], ...named] : named;
}

/** Plain text order, the same on every machine. */
const byText = (a: string, b: string) => (a < b ? -1 : 1);

/** Simple layered layout: a node sits one column right of its furthest predecessor. Cycles are cut. */
function layout(g: Drawable, dx: number, dy: number, crossings?: (at: Map<string, { x: number; y: number }>) => number): Map<string, { x: number; y: number }> {
  const depth = new Map(g.nodes.map((n) => [n.id, 0]));
  for (let i = 1; i < g.nodes.length; i++) {
    let moved = false;
    for (const e of g.edges) {
      const d = depth.get(e.from)! + 1;
      if (d > depth.get(e.to)! && d < g.nodes.length) { depth.set(e.to, d); moved = true; }
    }
    if (!moved) break;
  }
  // A node that nothing calls sits next to what it calls, so its connector doesn't cross boxes.
  for (const n of g.nodes) {
    const out = g.edges.filter((e) => e.from === n.id);
    if (out.length && !g.edges.some((e) => e.to === n.id)) depth.set(n.id, Math.max(0, Math.min(...out.map((e) => depth.get(e.to)!)) - 1));
  }
  // With no connectors at all, a long list is laid out as a grid instead of one tall column.
  if (!g.edges.length && g.nodes.length > 8) {
    const rows = Math.ceil(Math.sqrt(g.nodes.length));
    g.nodes.forEach((n, i) => depth.set(n.id, Math.floor(i / rows)));
  }
  // Architecture layers: each layer is a band, and its boxes go side by side in it, five to a row, or in the column they ask for.
  if (g.layered) {
    const seen = new Map<string | undefined, number>();
    for (const n of g.nodes) {
      const key = n.chain?.at(-1)?.path, at = seen.get(key) ?? 0;
      seen.set(key, at + 1);
      depth.set(n.id, n.column ?? at % 5);
    }
  }
  const columns = [...new Set(depth.values())].sort((a, b) => a - b);
  /** Room for a box and the gap under it; a tall box takes more. */
  const step = (n: GNode) => dy + boxHeight(n) - BOX.h;
  // Each boundary gets its own horizontal band, so it can't enclose an outsider.
  const out = new Map<string, { x: number; y: number }>();
  const bands: { top: number; cap: number; cells: Map<number, GNode[]> }[] = [];
  let top = 0;
  for (const [, members] of byGroup(g)) {
    const cells = new Map<number, GNode[]>();
    for (const n of members) {
      const c = columns.indexOf(depth.get(n.id)!);
      (cells.get(c) ?? cells.set(c, []).get(c)!).push(n);
    }
    const cap = Math.max(...[...cells.values()].map((m) => m.reduce((sum, n) => sum + step(n), 0)));
    for (const c of columns.keys()) if (!cells.has(c)) cells.set(c, []);
    bands.push({ top, cap, cells });
    top += cap + 36 + 20 * nesting(g);
  }
  const place = () => {
    for (const { top: t, cells } of bands) {
      for (const [c, ns] of cells) {
        let y = t;
        for (const n of ns) { out.set(n.id, { x: c * dx, y }); y += step(n); }
      }
    }
  };
  place();
  // Put each box level with the boxes it is connected to, which untangles most crossings.
  for (let pass = 0; pass < 12; pass++) {
    for (const { cells } of bands) {
      for (const [c, ns] of [...cells].sort((a, b) => (pass % 2 ? b[0] - a[0] : a[0] - b[0]))) {
        const centre = (n: GNode) => {
          const ys = g.edges.filter((e) => e.from === n.id || e.to === n.id).map((e) => out.get(e.from === n.id ? e.to : e.from)!.y);
          return ys.length ? ys.reduce((a, b) => a + b, 0) / ys.length : out.get(n.id)!.y;
        };
        const keyed = ns.map((n) => ({ n, k: centre(n) }));
        keyed.sort((a, b) => a.k - b.k);
        cells.set(c, keyed.map((x) => x.n));
        place();
      }
    }
  }
  // Then try moving one box to another place in its column, keeping a move only if the drawn connectors cross less. Go on until nothing helps.
  // Do it from three starting orders (as they are, turned round, and by name) and keep whichever crosses least.
  if (crossings && g.edges.length) {
    const all = bands.flatMap(({ cells }) => [...cells.values()]);
    const improve = (): number => {
      let best = crossings(out);
      for (let round = 0; round < 12; round++) {
        const before = best;
        for (const ns of all) {
          for (let i = 0; i < ns.length; i++) {
            const original = [...ns];
            let chosen = original;
            for (let j = 0; j < original.length; j++) {
              if (j === i) continue;
              const trial = original.filter((_, k) => k !== i);
              trial.splice(j, 0, original[i]!);
              ns.splice(0, ns.length, ...trial);
              place();
              const now = crossings(out);
              if (now < best) { best = now; chosen = trial; }
            }
            ns.splice(0, ns.length, ...chosen);
            place();
          }
        }
        // A box may also move to another column of its band, if there is room and the connectors then cross less.
        for (const band of bands) {
          for (const [c, ns] of band.cells) {
            for (let i = ns.length - 1; i >= 0; i--) {
              const n = ns[i]!;
              for (const [c2, other] of band.cells) {
                if (c2 === c || other.reduce((sum, m) => sum + step(m), 0) + step(n) > band.cap) continue;
                ns.splice(i, 1);
                other.push(n);
                place();
                const now = crossings(out);
                if (now < best) { best = now; break; }
                other.pop();
                ns.splice(i, 0, n);
                place();
              }
            }
          }
        }
        if (best === before) break;
      }
      return best;
    };
    const given = all.map((ns) => [...ns]);
    let winner: GNode[][] | undefined, fewest = Infinity;
    // The shuffles come from a fixed formula, so the same workspace always gives the same drawing.
    let seed = 12345;
    const shuffled = (list: GNode[]) => {
      const out = [...list];
      for (let i = out.length - 1; i > 0; i--) {
        seed = (seed * 1103515245 + 12345) % 2147483648;
        const j = seed % (i + 1);
        [out[i], out[j]] = [out[j]!, out[i]!];
      }
      return out;
    };
    // A big drawing costs more to try, so it gets fewer tries; a drawing with no crossings needs no more.
    const tries = g.nodes.length > 12 ? 3 : 10;
    for (let k = 0; k < tries && fewest > 0; k++) {
      all.forEach((ns, i) => ns.splice(0, ns.length, ...(k === 0 ? given[i]! : k === 1 ? [...given[i]!].reverse() : k === 2 ? [...given[i]!].sort((a, b) => byText(a.id, b.id)) : shuffled(given[i]!))));
      place();
      const now = improve();
      if (now < fewest) { fewest = now; winner = all.map((ns) => [...ns]); }
    }
    all.forEach((ns, i) => ns.splice(0, ns.length, ...winner![i]!));
    place();
  }
  return out;
}

// ---- SVG ------------------------------------------------------------------------------------

function svgViews(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  return Object.fromEntries(scenes(model, viewId, notes).map((s) => [`${s.name}.svg`, svg(s)]));
}

const extras = (model: Model): Drawable[] => [layerView(model), securityMap(model), infrastructureMap(model), dataModel(model), apiCatalogue(model), apiReference(model), eventCatalogue(model), ruleCatalogue(model), teamTopology(model), decisionLog(model), billOfMaterials(model), compliancePicture(model)].filter((x): x is NonNullable<typeof x> => x !== undefined);

type Spots = Map<string, { x: number; y: number }>;
/** Where the layout puts each box by itself. This is the slow part of drawing, so it is done once for each model and diagram. */
const automatic = new WeakMap<Model, Map<string, Spots>>();
const autoPlaces = (model: Model, g: Drawable): Spots => {
  const perModel = automatic.get(model) ?? new Map<string, Spots>();
  automatic.set(model, perModel);
  const known = perModel.get(g.name);
  if (known) return known;
  const made = layout(g, SPACING.x, SPACING.y, (spots) => crossings(scene(g, spots, undefined, { labels: false })));
  perModel.set(g.name, made);
  return made;
};

/**
 * A diagram with what the author changed laid over the automatic layout: boxes dropped somewhere, connectors bent through
 * points, and text put somewhere else. Anything can go above or left of where the layout starts; the picture then shifts so the
 * furthest one sits at the edge, and everything keeps its place relative to the rest.
 */
function placed(model: Model, g: Drawable, auto: Spots, dropped?: Record<string, { x: number; y: number }>, routes?: Record<string, Tweak>): Scene {
  const at: Spots = new Map(auto);
  if (dropped) for (const n of g.nodes) if (Object.hasOwn(dropped, n.path)) at.set(n.id, dropped[n.path]!);
  const known = new Set(g.edges.map((e) => `${g.nodes.find((n) => n.id === e.from)!.path}->${g.nodes.find((n) => n.id === e.to)!.path}`));
  const tweaks = new Map(Object.entries(routes ?? {}).filter(([key]) => known.has(key)));
  const spots = [...at.values(), ...[...tweaks.values()].flatMap((t) => [...(t.via ?? []), ...(t.label ? [t.label] : [])]).map(([x, y]) => ({ x, y }))];
  const left = Math.min(0, ...spots.map((p) => p.x)), top = Math.min(0, ...spots.map((p) => p.y));
  if (left < 0 || top < 0) {
    for (const [id, p] of at) at.set(id, { x: p.x - left, y: p.y - top });
    for (const [key, t] of tweaks) tweaks.set(key, { ...(t.via ? { via: t.via.map(([x, y]): [number, number] => [x - left, y - top]) } : {}), ...(t.label ? { label: [t.label[0] - left, t.label[1] - top] as [number, number] } : {}) });
  }
  return scene(g, at, tweaks);
}

/**
 * The connectors of one diagram as they would be drawn with boxes and lines changed, without writing anything. The editor
 * asks for this while a box or a bend is dragged, so the lines follow it exactly as they will be drawn when it is let go.
 */
export function previewConnectors(model: Model, name: string, moves: Record<string, { x: number; y: number }>, routes: Record<string, Tweak | null>): { origin: { x: number; y: number }; edges: { from: string; to: string; points: [number, number][]; x: number; y: number }[] } | undefined {
  const g = [...graphs(model, undefined, [], () => true), ...extras(model)].find((d) => d.name === name);
  if (!g) return undefined;
  const merged: Record<string, Tweak> = { ...model.routes?.[name] };
  for (const [key, t] of Object.entries(routes)) if (t === null) delete merged[key]; else merged[key] = t;
  const s = placed(model, g, autoPlaces(model, g), { ...model.positions?.[name], ...moves }, merged);
  return { origin: s.origin, edges: s.edges.map((e) => ({ from: e.from, to: e.to, points: e.points, x: e.x, y: e.y })) };
}

/**
 * What is within some steps of one element, drawn as a picture of its own and returned as the markup of one view of the HTML page,
 * so the page can show it in place of a diagram and draw it again around another box. Nothing is saved. The boxes go where the
 * layout puts them, because a picture that was asked for a moment ago has no dragged positions.
 */
export function aroundDrawing(model: Model, scope: string, options: NeighbourOptions): { title: string; count: number; markup: string } | undefined {
  if (!model.elements.has(scope)) return undefined;
  const g = graphOf(model, computeView(model, { type: 'neighbourhood', scope, direction: options.direction, follow: options.follow ? [...options.follow] : undefined, hops: options.hops === Infinity ? 'all' : options.hops }));
  const drawn = scene(g, layout(g, SPACING.x, SPACING.y, (spots) => crossings(scene(g, spots, undefined, { labels: false }))));
  return { title: drawn.title, count: g.nodes.length, markup: svg(drawn, 'around-') };
}

/** Laying out a picture is most of the cost of drawing it, and svg, html, png, pdf, docx and the rest all draw the same pictures. */
const arrangedScenes = new WeakMap<Model, Map<string, { drawn: readonly Scene[]; notes: readonly MappingNote[] }>>();

/**
 * The pictures of a model, laid out once for each model and each view, and shared by every format that draws them. Nothing
 * downstream changes a scene, and a model that is loaded again is a new key, so an edit is never shown from an old layout.
 */
export const scenes = (model: Model, viewId: string | undefined, notes: MappingNote[]): readonly Scene[] => {
  const perModel = arrangedScenes.get(model) ?? new Map<string, { drawn: readonly Scene[]; notes: readonly MappingNote[] }>();
  arrangedScenes.set(model, perModel);
  const key = viewId ?? '';
  const known = perModel.get(key);
  if (known) { notes.push(...known.notes); return known.drawn; }
  const mapped: MappingNote[] = [];
  const arranged = (g: Drawable) => placed(model, g, autoPlaces(model, g), model.positions?.[g.name], model.routes?.[g.name]);
  const drawn = graphs(model, viewId, mapped, () => true).map(arranged);
  const extra = viewId ? [] : extras(model);
  const all = Object.freeze([...drawn, ...extra.map(arranged)]);
  perModel.set(key, { drawn: all, notes: mapped });
  notes.push(...mapped);
  return all;
};

// ---- Images and documents -------------------------------------------------------------------

type Output = Pick<ExportResult, 'files' | 'binary'>;

function outputs(model: Model, format: string, viewId: string | undefined, notes: MappingNote[]): Output | undefined {
  if (!['html', 'png', 'pdf', 'docx', 'markdown', 'confluence', 'notion'].includes(format)) return undefined;
  const drawn = scenes(model, viewId, notes);
  if (!drawn.length) return { files: {} };
  const title = clean(model.workspace.title ?? model.workspace.id ?? 'Architecture');
  if (format === 'html') return { files: { 'architecture.html': html(title, drawn) } };
  if (format === 'markdown') return { files: markdown(title, drawn) };
  if (format === 'notion') {
    const views = new Map(graphs(model, viewId, [], () => true).map((g) => [g.name, g.view]));
    const er = mermaidExtras(model).files['er.mmd'] ?? '';
    return { files: notion(title, drawn, (s) => (views.has(s.name) ? mermaidForView(model, views.get(s.name)!) : er)) };
  }
  if (format === 'confluence') return confluence(drawn);
  if (format === 'docx') return { files: {}, binary: { 'architecture.docx': docx(title, drawn) } };
  const all = drawn.map((s) => [s.title, s.description, ...s.nodes.map((n) => n.node.label)].join(' ')).join(' ');
  if (format === 'pdf') {
    if (/[^\u0000-\u00ff…]/.test(all)) notes.push({ level: 'approximated', item: 'pdf', message: 'characters outside Latin-1 are shown as ?' });
    return { files: {}, binary: { 'architecture.pdf': pdf(drawn) } };
  }
  if (/[^\u0000-\u007f…·]/.test(all)) notes.push({ level: 'approximated', item: 'png', message: 'characters outside ASCII are shown as ?; SVG keeps them' });
  return { files: {}, binary: Object.fromEntries(drawn.map((s) => [`${s.name}.png`, png(s).data])) };
}

// ---- PlantUML -------------------------------------------------------------------------------

const pu = (s: string) => plain(s, /["\\]/g);

function plantuml(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, (v) => v.type === 'dynamic')) {
    files[`${g.name}.puml`] = lines([
      '@startuml', `title ${pu(g.title)}`,
      ...g.nodes.map((n) => `${n.kind === 'person' ? 'actor' : 'participant'} "${pu(n.label)}" as ${n.id}`),
      ...g.edges.map((e) => `${e.from} ${e.async ? '->>' : '->'} ${e.to} : ${pu(stepLabel(e))}`),
      '@enduml',
    ]);
  }
  const es = viewId ? [] : entities(model, notes);
  if (es.length) {
    files['classes.puml'] = lines([
      '@startuml',
      ...es.flatMap((c) => [`class ${c.id} {`, ...c.fields.map((f) => `  ${f.required ? '+' : '~'}${f.name} : ${f.type}${f.array ? '[]' : ''}`), '}']),
      ...es.flatMap((c) => c.fields.filter((f) => f.ref).map((f) => `${c.id} --> "${f.array ? '*' : f.required ? '1' : '0..1'}" ${f.ref} : ${f.name}`)),
      '@enduml',
    ]);
  }
  return files;
}

function c4plantuml(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  const include = { landscape: 'C4_Context', neighbourhood: 'C4_Context', context: 'C4_Context', container: 'C4_Container', component: 'C4_Component', dynamic: 'C4_Dynamic', deployment: 'C4_Deployment' };
  const element = (n: GNode) => {
    const ext = n.external ? '_Ext' : '';
    const t = `"${pu(n.label)}"`;
    const d = `"${pu(n.description)}"`;
    const tech = `"${pu(n.technology)}"`;
    if (n.kind === 'person') return `Person${ext}(${n.id}, ${t}, ${d})`;
    if (n.kind === 'system' || n.kind === 'external') return `System${ext}(${n.id}, ${t}, ${d})`;
    const base = n.kind === 'component' ? 'Component' : n.kind === 'datastore' ? 'ContainerDb' : n.kind === 'queue' || n.kind === 'events' ? 'ContainerQueue' : 'Container';
    return `${base}${ext}(${n.id}, ${t}, ${tech}, ${d})`;
  };
  for (const g of graphs(model, viewId, notes, () => true)) {
    const body = byGroup(g).flatMap(([group, ns], i) => {
      if (!group) return ns.map(element);
      const wrap = g.view.type === 'deployment' ? `Deployment_Node(g${i}, "${pu(group)}")` : `Boundary(g${i}, "${pu(group)}")`;
      return [`${wrap} {`, ...ns.map((n) => '  ' + element(n)), '}'];
    });
    files[`${g.name}.c4.puml`] = lines([
      '@startuml', `!include <C4/${include[g.view.type]}>`, `title ${pu(g.title)}`, ...body,
      ...g.edges.map((e) => `Rel(${e.from}, ${e.to}, "${pu(stepLabel(e))}")`), '@enduml',
    ]);
  }
  return files;
}

// ---- D2 and GraphViz ------------------------------------------------------------------------

function d2(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  // `${…}` is substitution syntax inside D2 strings.
  const s = (v: string) => q(v.replace(/\$\{/g, '$ {'));
  for (const g of graphs(model, viewId, notes, () => true)) {
    const at = new Map<string, string>();
    const body = byGroup(g).flatMap(([group, ns], i) => {
      const node = (n: GNode) => {
        const shape = n.kind === 'person' ? 'person' : n.kind === 'datastore' ? 'cylinder' : n.kind === 'queue' ? 'queue' : undefined;
        return `${n.id}: ${s(n.label)}${shape ? ` { shape: ${shape} }` : ''}`;
      };
      for (const n of ns) at.set(n.id, group ? `g${i}.${n.id}` : n.id);
      return group ? [`g${i}: ${s(group)} {`, ...ns.map((n) => '  ' + node(n)), '}'] : ns.map(node);
    });
    files[`${g.name}.d2`] = lines([
      'direction: right', ...body,
      ...g.edges.map((e) => `${at.get(e.from)} -> ${at.get(e.to)}: ${s(stepLabel(e))}${e.async ? ' { style.stroke-dash: 4 }' : ''}`),
    ]);
  }
  return files;
}

function graphviz(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, () => true)) {
    const node = (n: GNode) => `${n.id} [label=${q(n.label)}${n.kind === 'datastore' ? ', shape=cylinder' : n.kind === 'person' ? ', shape=oval' : ''}];`;
    const body = byGroup(g).flatMap(([group, ns], i) =>
      group ? [`  subgraph cluster_${i} {`, `    label=${q(group)};`, ...ns.map((n) => '    ' + node(n)), '  }'] : ns.map((n) => '  ' + node(n)));
    files[`${g.name}.dot`] = lines([
      `digraph ${q(g.title)} {`, '  rankdir=LR;', '  node [shape=box];', ...body,
      ...g.edges.map((e) => `  ${e.from} -> ${e.to} [label=${q(stepLabel(e))}${e.async ? ', style=dashed' : ''}];`), '}',
    ]);
  }
  return files;
}

// ---- Excalidraw -----------------------------------------------------------------------------

function excalidraw(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, () => true)) {
    const at = layout(g, 320, 140);
    let seed = 1;
    const base = (id: string, type: string, x: number, y: number, width: number, height: number) => ({
      id, type, x, y, width, height, angle: 0, strokeColor: '#1e1e1e', backgroundColor: 'transparent', fillStyle: 'solid',
      strokeWidth: 1, strokeStyle: 'solid', roughness: 0, opacity: 100, groupIds: [], frameId: null, roundness: null,
      seed: seed++, version: 1, versionNonce: seed, isDeleted: false, boundElements: [], updated: 1, link: null, locked: false,
    });
    const text = (id: string, x: number, y: number, value: string) => ({
      ...base(id, 'text', x, y, Math.max(10, value.length * 8), 20), text: value, originalText: value, fontSize: 16, fontFamily: 2,
      textAlign: 'left', verticalAlign: 'top', containerId: null, lineHeight: 1.25, baseline: 14,
    });
    const elements: object[] = [];
    for (const n of g.nodes) {
      const p = at.get(n.id)!;
      elements.push({ ...base(n.id, 'rectangle', p.x, p.y, 220, 80), customData: { topologue: n.path } });
      elements.push(text(`${n.id}-label`, p.x + 10, p.y + 30, n.label));
    }
    g.edges.forEach((e, i) => {
      const a = at.get(e.from)!;
      const b = at.get(e.to)!;
      const x = a.x + 220, y = a.y + 40, dx = b.x - x, dy = b.y + 40 - y;
      elements.push({
        ...base(`e${i}`, 'arrow', x, y, Math.abs(dx), Math.abs(dy)), strokeStyle: e.async ? 'dashed' : 'solid',
        points: [[0, 0], [dx, dy]], lastCommittedPoint: null, startBinding: { elementId: e.from, focus: 0, gap: 1 },
        endBinding: { elementId: e.to, focus: 0, gap: 1 }, startArrowhead: null, endArrowhead: 'arrow',
      });
      elements.push(text(`e${i}-label`, x + dx / 2, y + dy / 2 - 20, stepLabel(e)));
    });
    files[`${g.name}.excalidraw`] = JSON.stringify({ type: 'excalidraw', version: 2, source: 'topologue', elements, appState: { viewBackgroundColor: '#ffffff' }, files: {} }, null, 2) + '\n';
  }
  return files;
}

// ---- Class and ER languages -----------------------------------------------------------------

function nomnoml(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  const s = (v: string) => plain(v, /[[\]|;#<>\\]/g);
  for (const g of graphs(model, viewId, notes, (v) => v.type !== 'deployment')) {
    // nomnoml identifies boxes by their text, so make duplicates distinct.
    const seen = new Map<string, number>();
    const name = new Map(g.nodes.map((n) => {
      const label = s(n.label) || n.id;
      const k = (seen.get(label) ?? 0) + 1;
      seen.set(label, k);
      return [n.id, k > 1 ? `${label} (${k})` : label];
    }));
    files[`${g.name}.nomnoml`] = lines([
      ...g.nodes.map((n) => `[${name.get(n.id)}]`),
      ...g.edges.map((e) => `[${name.get(e.from)}] ${s(stepLabel(e))} ${e.async ? '-->' : '->'} [${name.get(e.to)}]`),
    ]);
  }
  const es = viewId ? [] : entities(model, notes);
  if (es.length) {
    const by = new Map(es.map((e) => [e.id, e]));
    files['classes.nomnoml'] = lines([
      ...es.map((c) => `[${c.id}|${c.fields.map((f) => `${f.name}: ${f.type}${f.array ? '()' : ''}`).join(';')}]`),
      ...es.flatMap((c) => c.fields.filter((f) => f.ref).map((f) => `[${c.id}] -> [${by.get(f.ref!)!.id}]`)),
    ]);
  }
  return files;
}

function umlet(model: Model, _viewId: string | undefined, notes: MappingNote[]): Files {
  const es = entities(model, notes);
  if (!es.length) return {};
  const columns = Math.ceil(Math.sqrt(es.length));
  const height = Math.max(...es.map((e) => e.fields.length)) * 20 + 60;
  const box = new Map(es.map((e, i) => [e.id, { x: (i % columns) * 320 + 20, y: Math.floor(i / columns) * (height + 80) + 20, w: 220, h: e.fields.length * 20 + 60 }]));
  const element = (type: string, c: { x: number; y: number; w: number; h: number }, panel: string, extra = '') =>
    `  <element>\n    <id>${type}</id>\n    <coordinates><x>${c.x}</x><y>${c.y}</y><w>${c.w}</w><h>${c.h}</h></coordinates>\n    <panel_attributes>${xml(panel)}</panel_attributes>\n    <additional_attributes>${extra}</additional_attributes>\n  </element>`;
  const relations = es.flatMap((c) => c.fields.filter((f) => f.ref).map((f) => {
    const a = box.get(c.id)!, b = box.get(f.ref!)!;
    const x1 = a.x + a.w / 2, y1 = a.y + a.h, x2 = b.x + b.w / 2, y2 = b.y + b.h;
    const x = Math.min(x1, x2) - 20, y = Math.min(y1, y2) - 20;
    const bounds = { x, y, w: Math.abs(x2 - x1) + 40, h: Math.abs(y2 - y1) + 80 };
    const bottom = Math.max(y1, y2) + 30 - y;
    return element('Relation', bounds, `lt=->\n${f.name}`, `${x1 - x};${y1 - y};${x1 - x};${bottom};${x2 - x};${bottom};${x2 - x};${y2 - y}`);
  }));
  return {
    'classes.uxf': lines([
      '<?xml version="1.0" encoding="UTF-8" standalone="no"?>', '<diagram program="umlet" version="15.1">', '  <zoom_level>10</zoom_level>',
      ...es.map((c) => element('UMLClass', box.get(c.id)!, [c.name, '--', ...c.fields.map((f) => `${f.name}: ${f.type}${f.array ? '[]' : ''}`)].join('\n'))),
      ...relations, '</diagram>',
    ]),
  };
}

/** A reference target's key column: `id` if it has one, otherwise a surrogate is added. */
const keyed = (es: Entity[]) => new Set(es.flatMap((e) => e.fields.flatMap((f) => (f.ref ? [f.ref] : []))));

function dbml(model: Model, _viewId: string | undefined, notes: MappingNote[]): Files {
  const es = entities(model, notes);
  if (!es.length) return {};
  const targets = keyed(es);
  const refs: string[] = [];
  const tables = es.flatMap((t) => {
    const cols = t.fields.map((f) => {
      const settings = [f.name === 'id' ? 'pk' : '', f.required ? 'not null' : ''].filter(Boolean);
      const column = f.ref ? `${f.name}_id` : f.name;
      if (f.ref) refs.push(`Ref: ${t.id}.${column} ${f.array ? '<>' : '>'} ${f.ref}.id`);
      return `  ${column} ${f.ref ? 'uuid' : f.type}${f.array && !f.ref ? '[]' : ''}${settings.length ? ` [${settings.join(', ')}]` : ''}`;
    });
    if (targets.has(t.id) && !t.fields.some((f) => f.name === 'id' && !f.ref)) {
      cols.unshift('  id uuid [pk]');
      notes.push({ level: 'approximated', item: t.name, message: 'added an id key so that references have a target' });
    }
    return [`Table ${t.id} {`, ...cols, '}', ''];
  });
  return { 'schema.dbml': lines([...tables, ...refs]) };
}

function erd(model: Model, _viewId: string | undefined, notes: MappingNote[]): Files {
  const es = entities(model, notes);
  if (!es.length) return {};
  return {
    'schema.er': lines([
      ...es.flatMap((t) => [`[${t.id}]`, ...t.fields.map((f) => `${f.name === 'id' ? '*' : f.ref ? '+' : ''}${f.name} {label: "${f.type}${f.array ? '[]' : ''}"}`), '']),
      ...es.flatMap((t) => t.fields.filter((f) => f.ref).map((f) => `${t.id} *--${f.array ? '*' : f.required ? '1' : '?'} ${f.ref}`)),
    ]),
  };
}

// ---- Flow languages -------------------------------------------------------------------------

function bpmn(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, (v) => v.type === 'dynamic')) {
    const name = new Map(g.nodes.map((n) => [n.id, n.label]));
    const steps = [
      { id: 'start', tag: 'startEvent', name: 'Start', w: 36, h: 36 },
      ...g.edges.map((e, i) => ({ id: `t${i}`, tag: e.async ? 'sendTask' : 'task', name: `${name.get(e.from)} to ${name.get(e.to)}: ${e.label}`, w: 160, h: 100 })),
      { id: 'end', tag: 'endEvent', name: 'End', w: 36, h: 36 },
    ];
    let x = 100;
    const at = steps.map((s) => { const p = { x, y: 150 - s.h / 2 }; x += s.w + 60; return p; });
    const flows = steps.slice(1).map((s, i) => ({ id: `f${i}`, from: i, to: i + 1 }));
    files[`${g.name}.bpmn`] = lines([
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="definitions" targetNamespace="https://topologue.dev/bpmn">',
      `  <bpmn:process id="process" name="${xml(g.title)}" isExecutable="false">`,
      ...steps.map((s) => `    <bpmn:${s.tag} id="${s.id}" name="${xml(s.name)}" />`),
      ...flows.map((f) => `    <bpmn:sequenceFlow id="${f.id}" sourceRef="${steps[f.from]!.id}" targetRef="${steps[f.to]!.id}" />`),
      '  </bpmn:process>', '  <bpmndi:BPMNDiagram id="diagram">', '    <bpmndi:BPMNPlane id="plane" bpmnElement="process">',
      ...steps.map((s, i) => `      <bpmndi:BPMNShape id="${s.id}_shape" bpmnElement="${s.id}"><dc:Bounds x="${at[i]!.x}" y="${at[i]!.y}" width="${s.w}" height="${s.h}" /></bpmndi:BPMNShape>`),
      ...flows.map((f) => `      <bpmndi:BPMNEdge id="${f.id}_edge" bpmnElement="${f.id}"><di:waypoint x="${at[f.from]!.x + steps[f.from]!.w}" y="150" /><di:waypoint x="${at[f.to]!.x}" y="150" /></bpmndi:BPMNEdge>`),
      '    </bpmndi:BPMNPlane>', '  </bpmndi:BPMNDiagram>', '</bpmn:definitions>',
    ]);
  }
  return files;
}

// ---- blockdiag family -----------------------------------------------------------------------

/** blockdiag's parser has no dependable escapes, so quotes and backslashes are removed. */
const bd = (s: string) => `"${plain(s, /["\\]/g)}"`;

function actdiag(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, (v) => v.type === 'dynamic')) {
    // An activity is one step, placed in the lane of the team that performs it.
    const name = new Map(g.nodes.map((n) => [n.id, n]));
    const lanes = new Map<string, string[]>();
    g.edges.forEach((e, i) => {
      const from = name.get(e.from)!;
      (lanes.get(from.lane) ?? lanes.set(from.lane, []).get(from.lane)!).push(`s${i} [label = ${bd(`${from.label}: ${e.label}`)}];`);
    });
    files[`${g.name}.actdiag`] = lines([
      'actdiag {',
      ...(g.edges.length > 1 ? [`  ${g.edges.map((_, i) => `s${i}`).join(' -> ')};`] : []),
      ...[...lanes].flatMap(([lane, steps], i) => [`  lane l${i} {`, `    label = ${bd(lane)};`, ...steps.map((s) => '    ' + s), '  }']),
      '}',
    ]);
  }
  return files;
}

function seqdiag(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, (v) => v.type === 'dynamic')) {
    files[`${g.name}.seqdiag`] = lines([
      'seqdiag {',
      ...g.nodes.map((n) => `  ${n.id} [label = ${bd(n.label)}];`),
      // `-->` is a return message in seqdiag, so asynchronous calls use `->>`.
      ...g.edges.map((e) => `  ${e.from} ${e.async ? '->>' : '->'} ${e.to} [label = ${bd(stepLabel(e))}];`),
      '}',
    ]);
  }
  return files;
}

function blockdiag(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, (v) => v.type === 'container' || v.type === 'component')) {
    files[`${g.name}.blockdiag`] = lines([
      'blockdiag {',
      ...g.nodes.map((n) => `  ${n.id} [label = ${bd(n.label)}];`),
      ...g.edges.map((e) => `  ${e.from} -> ${e.to} [label = ${bd(e.label)}${e.async ? ', style = dashed' : ''}];`),
      ...byGroup(g).filter(([group]) => group).flatMap(([group, ns]) => ['  group {', `    label = ${bd(group!)};`, ...ns.map((n) => `    ${n.id};`), '  }']),
      '}',
    ]);
  }
  return files;
}

function nwdiag(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, (v) => v.type === 'deployment')) {
    notes.push({ level: 'approximated', item: g.view.id, message: 'each deployment node is drawn as a network' });
    files[`${g.name}.nwdiag`] = lines([
      'nwdiag {',
      ...byGroup(g).flatMap(([group, ns], i) => [`  network net${i} {`, `    address = ${bd(group!)};`, ...ns.map((n) => `    ${n.id} [description = ${bd(n.label)}];`), '  }']),
      '}',
    ]);
  }
  return files;
}

// ---- Drawing languages ----------------------------------------------------------------------

function pikchr(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  const s = (v: string) => `"${plain(v, /["\\]/g)}"`;
  for (const g of graphs(model, viewId, notes, (v) => v.type !== 'deployment')) {
    const at = layout(g, 3, 1);
    const place = (id: string) => `N${id.slice(1)}`;
    files[`${g.name}.pikchr`] = lines([
      ...g.nodes.map((n) => `${place(n.id)}: box ${s(n.label)} width 1.8 height 0.6 at (${at.get(n.id)!.x}, ${0 - at.get(n.id)!.y})`),
      ...g.edges.map((e) => `arrow ${e.async ? 'dashed ' : ''}from ${place(e.from)} to ${place(e.to)} chop ${s(stepLabel(e))} above`),
    ]);
  }
  return files;
}

const TEX: Record<string, string> = { '\\': '\\textbackslash{}', '{': '\\{', '}': '\\}', $: '\\$', '&': '\\&', '#': '\\#', '^': '\\textasciicircum{}', _: '\\_', '%': '\\%', '~': '\\textasciitilde{}' };
/** Every TeX special character is escaped, so a title can't run a command. */
const tex = (s: string) => s.replace(/[\\{}$&#^_%~]/g, (c) => TEX[c]!);

function tikz(model: Model, viewId: string | undefined, notes: MappingNote[]): Files {
  const files: Files = {};
  for (const g of graphs(model, viewId, notes, () => true)) {
    const at = layout(g, 6, 2);
    // The layout leaves a wide gap between boundaries. On paper that is metres, which TeX cannot curve a line across, so large gaps are shortened.
    const rows = [...new Set([...at.values()].map((p) => p.y))].sort((u, v) => u - v);
    const row = new Map(rows.map((y, i) => [y, rows.slice(1, i + 1).reduce((sum, r, k) => sum + Math.min(r - rows[k]!, 5), 0)]));
    files[`${g.name}.tex`] = lines([
      '\\documentclass[tikz,border=4mm]{standalone}', '\\begin{document}', '\\begin{tikzpicture}[>=stealth, box/.style={draw, rectangle, minimum width=32mm, minimum height=10mm, align=center}]',
      ...g.nodes.map((n) => `  \\node[box] (${n.id}) at (${at.get(n.id)!.x},${0 - row.get(at.get(n.id)!.y)!}) {${tex(n.label)}};`),
      ...g.edges.map((e) => `  \\draw[->${e.async ? ', dashed' : ''}] (${e.from}) to[bend left=8] node[midway, above, font=\\scriptsize] {${tex(stepLabel(e))}} (${e.to});`),
      '\\end{tikzpicture}', '\\end{document}',
    ]);
  }
  return files;
}

function ascii(extension: string) {
  return (model: Model, viewId: string | undefined, notes: MappingNote[]): Files => {
    const files: Files = {};
    for (const g of graphs(model, viewId, notes, (v) => v.type !== 'deployment')) {
      if (g.edges.length) notes.push({ level: 'approximated', item: g.view.id, message: 'connector labels are numbered and listed under the drawing' });
      files[`${g.name}.${extension}`] = asciiArt(g);
    }
    return files;
  };
}

// ---- Vega and Vega-Lite ---------------------------------------------------------------------

interface Matrix { name: string; title: string; x: string; y: string; labels: { x: string[]; y: string[] }; values: { x: string; y: string; count: number }[] }

/** Dependency matrix (who calls whom) and schema-reuse heatmap (which schema uses which). */
function matrices(model: Model, notes: MappingNote[]): Matrix[] {
  const count = (pairs: [string, string][]) => {
    const cells = new Map<string, { x: string; y: string; count: number }>();
    for (const [y, x] of pairs) {
      const k = JSON.stringify([x, y]);
      (cells.get(k) ?? cells.set(k, { x, y, count: 0 }).get(k)!).count++;
    }
    return [...cells.values()];
  };
  const matrix = (name: string, title: string, y: string, x: string, pairs: [string, string][]): Matrix[] => {
    if (!pairs.length) return [];
    const values = count(pairs);
    return [{ name, title, x, y, values, labels: { x: [...new Set(values.map((v) => v.x))].sort(byText), y: [...new Set(values.map((v) => v.y))].sort(byText) } }];
  };
  const label = (p: string) => {
    const e = model.elements.get(p);
    const owner = e && (e.kind === 'api' || e.kind === 'events') && e.parent ? e.parent : p;
    return owner;
  };
  const calls = model.relationships.filter((r) => !r.flow && r.source && r.target).map((r): [string, string] => [label(r.source), label(r.target)]).filter(([a, b]) => a !== b);
  const es = entities(model, []);
  const uses = es.flatMap((t) => t.fields.filter((f) => f.ref).map((f): [string, string] => [t.id, f.ref!]));
  const out = [...matrix('dependency_matrix', 'Dependency matrix', 'from', 'to', calls), ...matrix('schema_reuse', 'Schema reuse', 'schema', 'uses', uses)];
  if (!out.length) notes.push({ level: 'info', item: model.workspace.id ?? 'workspace', message: 'no relationships or schema references to chart' });
  return out;
}

function vegalite(model: Model, _viewId: string | undefined, notes: MappingNote[]): Files {
  return Object.fromEntries(matrices(model, notes).map((m) => [`${m.name}.vl.json`, JSON.stringify({
    $schema: 'https://vega.github.io/schema/vega-lite/v5.json', title: m.title, data: { values: m.values }, mark: 'rect',
    encoding: {
      x: { field: 'x', type: 'nominal', title: m.x }, y: { field: 'y', type: 'nominal', title: m.y },
      color: { field: 'count', type: 'quantitative', title: 'Count' },
    },
  }, null, 2) + '\n']));
}

function vega(model: Model, _viewId: string | undefined, notes: MappingNote[]): Files {
  return Object.fromEntries(matrices(model, notes).map((m) => [`${m.name}.vg.json`, JSON.stringify({
    $schema: 'https://vega.github.io/schema/vega/v5.json', title: m.title,
    width: m.labels.x.length * 30, height: m.labels.y.length * 30, padding: 5,
    data: [{ name: 'cells', values: m.values }],
    scales: [
      { name: 'x', type: 'band', domain: m.labels.x, range: 'width' },
      { name: 'y', type: 'band', domain: m.labels.y, range: 'height' },
      { name: 'color', type: 'linear', domain: { data: 'cells', field: 'count' }, range: { scheme: 'blues' }, zero: true },
    ],
    axes: [{ orient: 'bottom', scale: 'x', title: m.x, labelAngle: -90, labelAlign: 'right' }, { orient: 'left', scale: 'y', title: m.y }],
    legends: [{ fill: 'color', title: 'Count' }],
    marks: [{ type: 'rect', from: { data: 'cells' }, encode: { enter: {
      x: { scale: 'x', field: 'x' }, y: { scale: 'y', field: 'y' }, width: { scale: 'x', band: 1 }, height: { scale: 'y', band: 1 },
      fill: { scale: 'color', field: 'count' }, tooltip: { signal: 'datum' },
    } } }],
  }, null, 2) + '\n']));
}

type TextFormat = Exclude<DiagramFormat, 'html' | 'png' | 'pdf' | 'docx' | 'markdown' | 'confluence' | 'notion'>;

const EXPORTERS: Record<TextFormat, (model: Model, viewId: string | undefined, notes: MappingNote[]) => Files> = {
  svg: svgViews, plantuml, c4plantuml, d2, graphviz, excalidraw, nomnoml, umlet, dbml, erd, bpmn, actdiag, seqdiag, blockdiag, nwdiag,
  pikchr, tikz, ditaa: ascii('ditaa'), svgbob: ascii('bob'), goat: ascii('goat'), vega, vegalite,
};

export function toDiagram(model: Model, format: DiagramFormat, viewId?: string): ExportResult {
  const notes: MappingNote[] = [];
  if (viewId && !allViews(model).some((v) => v.id === viewId)) return { files: {}, notes: [{ level: 'info', item: viewId, message: 'no such view' }] };
  const output = outputs(model, format, viewId, notes) ?? { files: EXPORTERS[format as TextFormat](model, viewId, notes) };
  return { ...output, notes };
}

/** Mermaid class, ER and flowchart files (C4 and sequence diagrams come from `toMermaid`). */
export function mermaidExtras(model: Model, viewId?: string): ExportResult {
  const notes: MappingNote[] = [];
  const files: Files = {};
  const s = (v: string) => `"${v.replace(/"/g, "'")}"`;
  for (const g of graphs(model, viewId, notes, (v) => v.type !== 'deployment' && v.type !== 'dynamic')) {
    files[`${g.name}.flowchart.mmd`] = lines([
      'flowchart LR',
      ...byGroup(g).flatMap(([group, ns], i) => {
        const node = (n: GNode) => `  ${n.id}[${s(n.label)}]`;
        return group ? [`  subgraph g${i}[${s(group)}]`, ...ns.map(node), '  end'] : ns.map(node);
      }),
      ...g.edges.map((e) => `  ${e.from} ${e.async ? '-.->' : '-->'}|${s(e.label)}| ${e.to}`),
    ]);
  }
  const es = viewId ? [] : entities(model, notes);
  if (es.length) {
    files['classes.mmd'] = lines([
      'classDiagram',
      ...es.flatMap((c) => [`  class ${c.id} {`, ...c.fields.map((f) => `    ${f.required ? '+' : '~'}${f.type}${f.array ? '[]' : ''} ${f.name}`), '  }']),
      ...es.flatMap((c) => c.fields.filter((f) => f.ref).map((f) => `  ${c.id} --> "${f.array ? '*' : f.required ? '1' : '0..1'}" ${f.ref} : ${f.name}`)),
    ]);
    files['er.mmd'] = lines([
      'erDiagram',
      ...es.flatMap((t) => [`  ${t.id} {`, ...t.fields.map((f) => `    ${f.type}${f.array ? '_list' : ''} ${f.name}${f.name === 'id' ? ' PK' : f.ref ? ' FK' : ''}`), '  }']),
      ...es.flatMap((t) => t.fields.filter((f) => f.ref).map((f) => `  ${t.id} }o--${f.array ? 'o{' : f.required ? '||' : 'o|'} ${f.ref} : ${f.name}`)),
    ]);
  }
  return { files, notes };
}
