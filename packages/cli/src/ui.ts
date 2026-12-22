/**
 * The pieces of the `topo serve` page that are built on the server from the model:
 * the explorer, the details of one element, the problems list and the edit forms.
 * Every piece of text from the workspace goes through `esc`, because workspace files are untrusted.
 */
import { EDITOR_CSS, EDITOR_JS, editorHtml } from './editor-ui.js';
import { check, DRAWN_BY_DEFAULT, ELEMENT_KINDS, LIFECYCLES, RELATION_NAMES, RELATION_TYPES, VISIBILITIES, layerNames, layerOf, layerTitle, linksOf, neighbourhood, relationType, type NeighbourOptions, type Element, type Model } from '@topologue/core';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const GROUPS: [string, string][] = [
  ['organisation', 'Organisation'], ['actor', 'People and outside systems'], ['software', 'Software'], ['deployment', 'Where it runs'],
  ['behaviour', 'Behaviour'], ['governance', 'Rules, decisions and views'],
];
const opt = (values: readonly string[]) => values.map((v) => `<option>${esc(v)}</option>`).join('');
const label = (e: Element) => e.title ?? e.id;
const badge = (e: Element) => `<span class="kind k-${esc(String(e.group))}" title="${esc(e.kind)}">${esc(e.kind)}</span>`;
const textOf = (model: Model, file: string) => model.files.find((f) => f.file.path === file)?.file.text;
const lineOf = (model: Model, file: string, offset: number) => textOf(model, file)!.slice(0, offset).split('\n').length;
const where = (model: Model, e: Element) => `${e.location.file.split('/').slice(-2).join('/')}:${lineOf(model, e.location.file, e.location.span.start)}`;

/** The nearest thing, the element itself or what contains it, that a view draws as a box. */
export function anchorOf(model: Model, path: string, drawn: ReadonlySet<string>): string | undefined {
  for (let at = model.elements.get(path); at; at = at.parent ? model.elements.get(at.parent) : undefined) if (drawn.has(at.path)) return at.path;
  return undefined;
}

const WHY: Record<string, string> = {
  organisation: 'Organisations, domains and teams group the software. Views draw the systems they own, not the groups.',
  contract: 'Contracts (APIs, events and schemas) are shown on the system that provides them, as connections.',
  deployment: 'Deployments are drawn in the deployment view, and only when it includes them.',
  behaviour: 'Flows have their own view, one per flow.',
  governance: 'Rules and decisions are drawn in the Rules and Decisions views. Views are not boxes.',
};

/** The tree on the left: everything in the workspace, grouped, with a search box. */
export function explorerHtml(model: Model, drawn: ReadonlySet<string> = new Set(model.elements.keys())): string {
  const item = (e: Element, depth = 0): string => {
    const kids = e.children.map((c) => model.elements.get(c)!);
    const button = `<button class="item${drawn.has(e.path) ? '' : ' undrawn'}"${drawn.has(e.path) ? '' : ' title="Not drawn in any view"'} data-select="${esc(e.path)}">${badge(e)}<span class="name">${esc(label(e))}</span>${e.readOnly ? '<span class="lock" title="Imported: read only">imported</span>' : ''}</button>`;
    const text = esc(`${label(e)} ${e.path} ${e.kind}`.toLowerCase());
    if (!kids.length) return `<li data-text="${text}">${button}</li>`;
    const open = depth < 1;
    const chevron = `<button class="chevron" data-toggle aria-expanded="${open}" aria-label="Show or hide what is inside ${esc(label(e))}"></button>`;
    return `<li data-text="${text}"><details${open ? ' open' : ''}><summary>${chevron}${button}</summary><ul>${kids.map((k) => item(k, depth + 1)).join('')}</ul></details></li>`;
  };
  const roots = [...model.elements.values()].filter((e) => !e.parent);
  const sections = GROUPS.map(([group, title]) => {
    const mine = roots.filter((e) => (group === 'software' ? e.group === 'software' || e.group === 'contract' : e.group === group));
    return mine.length ? `<section><h2>${esc(title)} <span class="count">${mine.length}</span></h2><ul>${mine.map((e) => item(e)).join('')}</ul></section>` : '';
  });
  return `<input id="explorer-filter" type="search" placeholder="Filter the list" aria-label="Filter the list"><p id="filter-count" class="muted" aria-live="polite"></p>` +
    `<p class="muted legend">Grey italics: no view draws this on its own. Click it anyway to see its details.</p>` +
    `<div class="row"><button id="expand-all">Expand all</button><button id="collapse-all">Collapse all</button></div>${sections.join('')}`;
}

/** Every element path, for the pick-lists in the forms. */
export function datalists(model: Model): string {
  const all = [...model.elements.values()];
  const options = (items: Element[]) => items.map((e) => `<option value="${esc(e.path)}">${esc(label(e))}</option>`).join('');
  return `<datalist id="all-paths">${options(all.filter((e) => e.kind !== 'view' && e.kind !== 'rule'))}</datalist>` +
    `<datalist id="owners">${options(all.filter((e) => e.kind === 'pod' || e.kind === 'team'))}</datalist>` +
    `<datalist id="hints-lifecycle">${opt(LIFECYCLES)}</datalist><datalist id="hints-visibility">${opt(VISIBILITIES)}</datalist>`;
}

/** What is in the workspace and what is wrong with it, shown before anything is selected. */
/** "1 thing", "2 things". */
const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;

export function overviewHtml(model: Model): string {
  const counts: Record<string, number> = {};
  for (const e of model.elements.values()) counts[e.kind] = (counts[e.kind] ?? 0) + 1;
  const rows = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k, n]) => `<tr><th scope="row">${esc(k)}</th><td>${n}</td></tr>`).join('');
  return `<h2>${esc(model.workspace.title ?? model.workspace.id ?? 'Workspace')}</h2><p class="muted">Click a box or an item in the list to see its details, then use the Edit tab to change it.</p>` +
    `<p>${count(model.elements.size, 'thing')}, ${count(model.relationships.filter((r) => !r.flow).length, 'connection')}.</p><table><tbody>${rows}</tbody></table>`;
}

const list = (title: string, items: string[]) => (items.length ? `<h3>${esc(title)}</h3><ul class="links">${items.join('')}</ul>` : '');
const jump = (model: Model, path: string, extra = '') => {
  const e = model.elements.get(path);
  return e ? `<li><button class="link" data-select="${esc(path)}">${esc(label(e))}</button>${extra}</li>` : `<li>${esc(path)}${extra}</li>`;
};

/** Which layer an element is in and where that sits in the stack, for the details panel. */
const layerText = (model: Model, path: string): string | undefined => {
  const layer = layerOf(model, path), names = layerNames(model);
  return layer === undefined ? undefined : `${layerTitle(layer)} (${names.indexOf(layer) + 1} of ${names.length}, top is 1)`;
};

/** What is within some steps of one element, grouped by the kind of connection and which way it was followed. */
export function neighbourhoodHtml(model: Model, path: string, options: NeighbourOptions): string | undefined {
  const here = model.elements.get(path);
  if (!here) return undefined;
  const found = neighbourhood(linksOf(model), path, options).filter((n) => n.side !== 'self');
  const hops = (options.hops ?? 2) === Infinity ? 'any distance' : count(options.hops ?? 2, 'step');
  const groups = RELATION_TYPES.flatMap((type) => (['uses', 'used-by'] as const).map((side) => ({ type, side, rows: found.filter((n) => n.side === side && n.via!.link.type === type) })))
    .filter((g) => g.rows.length);
  const row = (n: (typeof found)[number]) => {
    const e = model.elements.get(n.path)!;
    const via = n.hops > 1 ? ` via ${label(model.elements.get(n.via!.from)!)}` : n.via!.link.label ? ` “${n.via!.link.label}”` : '';
    return `<li class="hop${Math.min(n.hops, 4)}"><button class="link" data-select="${esc(n.path)}">${esc(label(e))}</button><span class="muted">${esc(via)}${n.via!.link.async && n.hops === 1 ? ' · asynchronous' : ''}</span></li>`;
  };
  return `<p class="muted" role="status">${found.length ? `${count(found.length, 'thing')} within ${hops} of ${esc(label(here))}.` : `Nothing is connected to ${esc(label(here))} in this way.`}</p>` +
    groups.map((g) => `<h4>${esc(RELATION_NAMES[g.type][g.side === 'uses' ? 'forward' : 'backward'])}</h4><ul class="hops">${g.rows.map(row).join('')}</ul>`).join('');
}

/** The controls that follow connections from one element: which way, how far, which kinds, and a button to keep the result as a diagram. */
const followHtml = (path: string): string =>
  `<details class="follow" data-path="${esc(path)}"><summary>Follow the connections</summary>` +
  '<div class="seg" role="group" aria-label="Which way to follow">' + [['both', 'Both ways'], ['used-by', 'Used by'], ['uses', 'Uses']].map(([v, t], i) => `<button type="button" data-follow-direction="${v}" aria-pressed="${i === 0}">${t}</button>`).join('') + '</div> ' +
  '<div class="seg" role="group" aria-label="How far to follow">' + [['1', '1 step'], ['2', '2 steps'], ['3', '3 steps'], ['all', 'All']].map(([v, t]) => `<button type="button" data-follow-hops="${v}" aria-pressed="${v === '2'}">${t}</button>`).join('') + '</div>' +
  '<fieldset class="kinds"><legend>Kinds of connection</legend>' + RELATION_TYPES.map((t) => `<label><input type="checkbox" data-follow-type="${t}"${DRAWN_BY_DEFAULT.includes(t) ? ' checked' : ''}> ${esc(RELATION_NAMES[t].forward)}</label>`).join('') + '</fieldset>' +
  '<div class="follow-result" aria-live="polite"></div><p class="actions"><button type="button" data-follow-draw aria-pressed="false">Draw it on the picture</button> <button type="button" data-follow-keep>Add this as a diagram</button></p>' +
  '<p class="muted keys">When it is drawn: [ and ] show fewer or more steps, c centres it on the chosen box, Esc closes it.</p></details>';

/** Everything about one element: facts, who owns it, how it connects, and the lines that define it. */
const statusClass = (status: string) => (/^[1-5]/.test(status) ? `s${status[0]}xx` : 'sother');
function fieldsTable(contract: NonNullable<Element['contract']>, name: string): string {
  const schema = contract.schemas.find((x) => x.name === name);
  if (!schema?.fields.length) return '';
  const rows = schema.fields.map((f) => `<tr><td><code>${esc(f.name)}</code>${f.required ? ' <span class="req" title="required">*</span>' : ''}</td><td>${esc(f.type)}${f.array ? '[]' : ''}</td></tr>`);
  return `<table class="fields"><caption>${esc(name)}</caption><tr><th>Field</th><th>Type</th></tr>${rows.join('')}</table>`;
}
/** One operation, the way Swagger UI draws it: a row with the method, path and summary that opens to the details. */
function operationHtml(contract: NonNullable<Element['contract']>, o: NonNullable<Element['contract']>['operations'][number]): string {
  const verb = o.method.toLowerCase().replace(/[^a-z]/g, '');
  const params = o.parameters.length
    ? `<h5>Parameters</h5><table class="params"><tr><th>Name</th><th>In</th><th>Type</th><th>Description</th></tr>${o.parameters.map((p) => `<tr><td><code>${esc(p.name)}</code>${p.required ? ' <span class="req" title="required">*</span>' : ''}</td><td>${esc(p.in)}</td><td>${esc(p.type)}</td><td>${esc(p.description ?? '')}</td></tr>`).join('')}</table>`
    : '';
  const body = o.request || o.requestType
    ? `<h5>Request body</h5><p>${esc(o.requestType ?? '')}${o.request ? ` <code>${esc(o.request)}</code>` : ''}</p>${o.request ? fieldsTable(contract, o.request) : ''}`
    : '';
  const schemas = [...new Set(o.responses.map((r) => r.schema).filter((x): x is string => x !== undefined))];
  const responses = o.responses.length
    ? `<h5>Responses</h5><table class="responses"><tr><th>Code</th><th>Meaning</th><th>Returns</th></tr>${o.responses.map((r) => `<tr><td><span class="status ${statusClass(r.status)}">${esc(r.status)}</span></td><td>${esc(r.description ?? '')}</td><td>${r.schema ? `<code>${esc(r.schema)}</code>` : ''}</td></tr>`).join('')}</table>${schemas.map((n) => fieldsTable(contract, n)).join('')}`
    : '';
  const ids = [o.operationId ? `operationId <code>${esc(o.operationId)}</code>` : '', o.tags.length ? `tags ${o.tags.map((t) => esc(t)).join(', ')}` : ''].filter(Boolean).join(' · ');
  return `<details class="op ${verb}${o.deprecated ? ' deprecated' : ''}"><summary><span class="verb ${verb}">${esc(o.method)}</span><code class="path">${esc(o.path)}</code><span class="sum">${esc(o.summary ?? '')}</span>${o.deprecated ? '<span class="dep">deprecated</span>' : ''}</summary>` +
    `<div class="opbody">${o.description ? `<p>${esc(o.description)}</p>` : ''}${ids ? `<p class="muted">${ids}</p>` : ''}${params}${body}${responses}</div></details>`;
}
/** Every operation of an API, grouped by tag, in the order the spec lists them. */
function endpointsHtml(contract: NonNullable<Element['contract']>): string {
  const groups = new Map<string, string[]>();
  for (const o of contract.operations) {
    const tag = o.tags[0] ?? '';
    groups.set(tag, [...(groups.get(tag) ?? []), operationHtml(contract, o)]);
  }
  const tagged = contract.operations.some((o) => o.tags.length);
  return `<div class="endpoints">${[...groups].map(([tag, ops]) => (tagged ? `<h4 class="tag-name">${esc(tag || 'Other')}</h4>` : '') + ops.join('')).join('')}</div>`;
}

export function elementHtml(model: Model, path: string, drawn: ReadonlySet<string> = new Set(model.elements.keys())): string | undefined {
  const e = model.elements.get(path);
  if (!e) return undefined;
  const facts: [string, string | undefined][] = [
    ['Technology', e.technology], ['Lifecycle', e.lifecycle], ['Visibility', e.visibility],
    ['Criticality', e.properties.criticality?.join(', ')], ['Workspace', e.workspace || undefined], ['Layer', layerText(model, e.path)],
  ];
  const factRows = facts.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v!)}</dd>`).join('');
  const owners = [['Owner', e.owner], ['Team', e.pod === e.owner ? undefined : e.pod], ['Domain', e.domain], ['Organisation', e.org]].filter(([, v]) => v && v !== e.path)
    .map(([k, v]) => `<dt>${esc(k!)}</dt><dd>${model.elements.has(v!) ? `<button class="link" data-select="${esc(v!)}">${esc(label(model.elements.get(v!)!))}</button>` : esc(v!)}</dd>`).join('');
  const inside = (p: string) => p === e.path || p.startsWith(e.path + '.');
  const rels = model.relationships.filter((r) => !r.flow && r.source && r.target && (inside(r.source) !== inside(r.target)));
  const arrow = (r: { async: boolean; label?: string; properties: Record<string, unknown> }) =>
    `<span class="muted"> ${r.async ? 'asynchronously' : ''}${r.label ? ` “${esc(r.label)}”` : ''}${r.properties.agreement ? ` · agreement ${esc(String(r.properties.agreement))}` : ''}</span>`;
  // Every kind of connection gets its own pair of lists: what this element is to others, and what others are to it.
  const implied = linksOf(model).filter((l) => l.implied && inside(l.source) !== inside(l.target));
  const kindLists = RELATION_TYPES.flatMap((type) => {
    const names = RELATION_NAMES[type];
    const written = rels.filter((r) => relationType(r) === type);
    const forward = written.filter((r) => inside(r.source)).map((r) => jump(model, r.target, arrow(r)));
    const backward = written.filter((r) => inside(r.target)).map((r) => jump(model, r.source, arrow(r)));
    // Nesting and owner say what the facts above and the Contains list already say, so only the other side of those is listed.
    if (type === 'part-of') forward.push(...implied.filter((l) => l.type === type && inside(l.source)).map((l) => jump(model, l.target)));
    if (type === 'owned-by') backward.push(...implied.filter((l) => l.type === type && inside(l.target)).map((l) => jump(model, l.source)));
    if (type === 'runs-on') {
      forward.push(...implied.filter((l) => l.type === type && inside(l.source)).map((l) => jump(model, l.target)));
      backward.push(...implied.filter((l) => l.type === type && inside(l.target)).map((l) => jump(model, l.source)));
    }
    return [list(names.forward, [...new Set(forward)]), list(names.backward, [...new Set(backward)])];
  });
  // Going up and down the layers: what this reaches into the layers below it, and what reaches it from the layers above.
  const depth = (p: string) => { const l = layerOf(model, p); return l === undefined ? -1 : layerNames(model).indexOf(l); };
  const here = depth(e.path);
  const layerNote = (p: string) => `<span class="muted"> · ${esc(layerTitle(layerOf(model, p)!))}</span>`;
  const below = here < 0 ? [] : rels.filter((r) => inside(r.source) && depth(r.target) > here).map((r) => jump(model, r.target, layerNote(r.target)));
  const above = here < 0 ? [] : rels.filter((r) => inside(r.target) && depth(r.source) >= 0 && depth(r.source) < here).map((r) => jump(model, r.source, layerNote(r.source)));
  const flows = [...new Set(model.relationships.filter((r) => r.flow && (inside(r.source) || inside(r.target))).map((r) => r.flow!))].map((f) => jump(model, f));
  const members = e.contract?.members.length ? `<h3>Contract <span class="muted">${esc(e.contract.path)}</span></h3>${e.contract.operations.length ? endpointsHtml(e.contract) : `<ul class="plain">${e.contract.members.map((m) => `<li><code>${esc(m)}</code></li>`).join('')}</ul>`}` : '';
  const children = e.children.map((c) => jump(model, c));
  const text = textOf(model, e.location.file)!;
  const lines = text.slice(e.location.span.start, e.location.span.end).split('\n');
  const source = lines.slice(0, 14).join('\n') + (lines.length > 14 ? `\n… ${lines.length - 14} more lines` : '');
  const anchor = anchorOf(model, path, drawn);
  const anchorElement = anchor ? model.elements.get(anchor)! : undefined;
  const placing = anchorElement === undefined
    ? `<p class="why">There is no box for this. ${esc(WHY[String(e.group)] ?? 'No view includes it. Add it to a view in your .topo files to see it.')}</p>`
    : anchor === path ? '' : `<p class="why">It has no box of its own. It is part of <button class="link" data-select="${esc(anchor!)}">${esc(label(anchorElement))}</button>, so <strong>Show on diagram</strong> highlights that.</p>`;
  const lock = e.readOnly ? '<p class="why">Imported from another workspace, so it is read only here. Change it in the workspace that owns it.</p>' : '';
  return `<div class="element"><h2>${badge(e)} ${esc(label(e))}</h2><p class="path">${esc(e.path)}${e.readOnly ? ' · imported, read only' : ''}</p>` +
    `<p class="actions">${anchor ? `<button data-reveal data-target="${esc(anchor)}">Show on diagram</button>` : ''}${e.readOnly ? '' : '<button data-edit>Edit this</button>'}</p>` +
    placing + lock + '</div>' +
    (e.description ? `<p>${esc(e.description)}</p>` : '') +
    `<dl>${factRows}${owners}</dl>` +
    (e.tags.length ? `<p>${e.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join(' ')}</p>` : '') +
    members + list('Contains', children) + list('Reaches into the layers below', below) + list('Reached from the layers above', above) + kindLists.join('') + list('Appears in flows', flows) + followHtml(path) +
    `<details class="defined"><summary>Defined at <span class="muted">${esc(where(model, e))}</span></summary><pre class="source">${esc(source)}</pre></details>`;
}

/** The list of errors and warnings, each with the line it is on. */
export function problemsHtml(model: Model): string {
  const found = check(model).filter((d) => d.severity !== 'info');
  if (!found.length) return '<p class="ok">No problems. The workspace is clean.</p>';
  return `<ul class="problems">${found.map((d) => {
    const text = textOf(model, d.file);
    const line = text === undefined ? 0 : text.slice(0, d.span.start).split('\n').length;
    const owner = [...model.elements.values()].filter((e) => e.location.file === d.file && e.location.span.start <= d.span.start && e.location.span.end >= d.span.start).sort((a, b) => b.path.length - a.path.length)[0];
    const show = owner ? ` <button class="link" data-select="${esc(owner.path)}">Show ${esc(label(owner))}</button>` : '';
    return `<li class="${esc(d.severity)}"><strong>${esc(d.severity)}</strong> <code>${esc(d.code)}</code><br>${esc(d.message)}<br><span class="muted">${esc(d.file.split('/').slice(-2).join('/'))}${line ? `:${line}` : ''}</span>${show}</li>`;
  }).join('')}</ul>`;
}

const KINDS = ELEMENT_KINDS.filter((k) => !['workspace', 'vocabulary', 'view', 'rule', 'decision'].includes(k));
const PROPERTIES = ['owner', 'technology', 'lifecycle', 'visibility', 'criticality', 'tags', 'protocol', 'icon', 'shape', 'description'];

/** How to move boxes, and the button that puts the diagram being looked at back to automatic placement. */
export function arrangeHtml(): string {
  return '<div class="arrange"><p class="hint">Drag a box to move it. Click a line to bend it: drag a dot to move a bend, drag a faint dot to add one, and double-click a dot to take it away. Drag the text of a line to put it where you want. From the keyboard, focus a box or a dot and press Shift with an arrow key, or focus a line and press Enter to choose it. Everything is kept in topo.layout.json.</p>' +
    '<p id="line-target" class="hint">Click a line to bend it, or its text to move it.</p>' +
    '<button type="button" id="tidy-line" disabled title="Take the bends and the moved text of the chosen line away">Put this line back to automatic</button> ' +
    '<button type="button" id="tidy" title="Put every box and line in the diagram you are looking at back to automatic placement">Auto-arrange this diagram</button></div>';
}

/** What you could do with the chosen kind of thing, in a sentence. Shown above the forms. */
const HINTS: Record<string, string> = {
  person: 'A person or role. Connect it to the systems it uses, and say in words what it does there.',
  external: 'A system outside your own. Connect your systems to it, and describe it so readers know who runs it.',
  system: 'A system. Add containers inside it, connect it to other systems, or set its owner and lifecycle.',
  container: 'A container: an app, a service or a store. Add components inside it, connect it to what it calls, and set its technology.',
  component: 'A component inside a container. Connect it to the components it uses, or describe what it is for.',
  datastore: 'A place data is kept. Connect the containers that read or write it, and set its technology.',
  database: 'A place data is kept. Connect the containers that read or write it, and set its technology.',
  queue: 'A queue or topic. Connect what publishes to it and what reads from it, and tick Asynchronous.',
  team: 'A team. Set its owner and tags (such as stream-aligned or platform), and connect it to the teams it works with, using collaboration, x-as-a-service or facilitating.',
  org: 'A group in your organisation. Add teams or domains inside it.',
  enterprise: 'The whole organisation. Add organisations, domains and teams inside it.',
  domain: 'A business domain. Add the systems and teams that belong to it.',
};
export const editHint = (kind: string): string => HINTS[kind] ?? 'Edit its text, or use the buttons above the text.';

/** The explorer, the inspector and the undo button, filled in from the model. */
export function panelHtml(model: Model, undoable: boolean, drawn: ReadonlySet<string> = new Set(model.elements.keys()), redoable = false): string {
  const problems = check(model).filter((d) => d.severity !== 'info').length;
  return `<aside id="explorer" aria-label="Everything in the workspace">${explorerHtml(model, drawn)}</aside>
<aside id="inspector" aria-label="Inspector">
<div id="banner" role="status" hidden><span id="banner-text"></span> <button id="banner-undo">Undo</button> <button id="banner-close" aria-label="Dismiss this message">Dismiss</button></div>
<div role="tablist" id="tabs" aria-label="Inspector sections" class="tabs">
<button role="tab" id="t-details" aria-controls="p-details" aria-selected="true" tabindex="0">Details</button>
<button role="tab" id="t-edit" aria-controls="p-edit" aria-selected="false" tabindex="-1">Edit</button>
<button role="tab" id="t-problems" aria-controls="p-problems" aria-selected="false" tabindex="-1">Problems <span id="problem-count" class="count">${problems}</span></button>
</div>
<div role="tabpanel" id="p-details" aria-labelledby="t-details" tabindex="0"><div id="p-card">${overviewHtml(model)}</div></div>
<div role="tabpanel" id="p-edit" aria-labelledby="t-edit" tabindex="0" hidden>${editorHtml()}${arrangeHtml()}<div class="row"><button id="undo"${undoable ? '' : ' disabled'} hidden>Undo last save</button><button id="redo"${redoable ? '' : ' disabled'} hidden>Redo</button></div></div>
<div role="tabpanel" id="p-problems" aria-labelledby="t-problems" tabindex="0" hidden>${problemsHtml(model)}</div>
</aside>
<div id="toast" role="status" aria-live="polite"></div>`;
}

export const CSS = EDITOR_CSS + `
:root{--ok:#2a7549;--bad:#b3261e;--warn:#8b6915}
/* The element's own heading is above; the picture's panel under it does not say the same name again. */
#p-card ~ #details>h2:first-child,#p-card ~ #details>h2:first-child+p.path{display:none}
:root[data-theme=dark]{--ok:#6fcf97;--bad:#ff8a80;--warn:#e6c76b}
[hidden]{display:none!important}
main{position:relative}
.why{background:var(--box);border-left:3px solid var(--warn);padding:6px 8px;margin:8px 0;font-size:13px}
#explorer .legend{margin:0 10px 6px;font-size:11px}
#inspector #bar-hint{flex:1 0 100%;margin:0}
.skip{position:absolute;left:-9999px}.skip:focus{left:8px;top:8px;z-index:20;background:var(--paper);color:var(--ink);padding:6px 10px;border:2px solid var(--accent)}
#explorer{order:-1;flex:none;width:270px;min-width:0;overflow-x:hidden;padding:0;border-left:0;border-right:1px solid var(--muted);display:flex;flex-direction:column;overflow:auto}
#explorer>input{margin:10px 10px 4px;width:calc(100% - 20px);background:var(--box)}
#explorer .row{display:flex;gap:6px;padding:0 10px 6px}
#explorer .row button{flex:1;font-size:12px;padding:3px}
#explorer #filter-count{margin:0 10px;min-height:1em;font-size:12px}
#explorer section{padding:0 10px 8px}
#explorer h2{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:12px 0 4px;display:flex;justify-content:space-between}
#explorer ul{list-style:none;margin:0;padding:0 0 0 14px}
#explorer section>ul{padding:0}
#explorer summary{list-style:none;display:flex;align-items:center}
#explorer summary::-webkit-details-marker{display:none}
#explorer li[hidden],#explorer section[hidden]{display:none}
#explorer .chevron{appearance:none;-webkit-appearance:none;flex:none;display:inline-flex;align-items:center;justify-content:center;width:22px;height:28px;min-height:0;margin:0;padding:0;border:0;border-radius:0;background:transparent;color:inherit;cursor:pointer;font-size:0}
#explorer .chevron::before{content:'';display:block;width:0;height:0;border-style:solid;border-width:5px 0 5px 7px;border-color:transparent transparent transparent currentColor;transition:transform .12s}
#explorer .chevron[aria-expanded=true]::before{transform:rotate(90deg)}
#explorer summary::marker{content:''}
li:not(:has(details))>.item{margin-left:22px;width:calc(100% - 22px)}
.item,.link{display:flex;align-items:center;gap:6px;width:100%;text-align:left;border:0;padding:6px 4px;font-size:13px;color:inherit;background:transparent}
.item:hover,.link:hover{background:var(--external)}.link:hover{color:var(--ink)}
.item.selected{background:var(--accent);color:var(--paper)}
.link{display:inline;width:auto;color:var(--accent);text-decoration:underline;padding:0;min-height:0}
.name{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.kind{flex:none;font-size:9px;font-weight:700;text-transform:uppercase;padding:1px 4px;border-radius:3px;background:var(--external);color:var(--ink);border:1px solid var(--muted);letter-spacing:.03em}
.k-organisation{border-color:#7a5c9e}.k-software{border-color:#1769aa}.k-actor{border-color:#2e7d4f}.k-contract{border-color:#c8a64b}.k-deployment{border-color:#b3261e}.k-behaviour,.k-governance{border-color:#697178}
.lock,.count{font-size:10px;color:var(--muted)}
#explorer .item.undrawn .name{color:var(--muted);font-style:italic}
#inspector{width:clamp(300px,28vw,400px);padding:0;display:flex;flex-direction:column;overflow:hidden}
#inspector .tabs{display:flex;border-bottom:1px solid var(--muted)}
#inspector .tabs button{flex:1;border:0;border-bottom:3px solid transparent;padding:9px 4px;color:inherit}
#inspector .tabs button[aria-selected=true]{border-bottom-color:var(--accent);background:transparent;color:var(--ink);font-weight:700}
#inspector [role=tabpanel]{padding:14px;overflow:auto;flex:1}
#inspector [hidden]{display:none}
#inspector #banner{display:flex;gap:6px;align-items:center;padding:8px 14px;background:var(--external);border-bottom:1px solid var(--muted)}
#inspector #banner-text{flex:1}
#inspector .bar{display:flex;flex-wrap:wrap;gap:6px;align-items:center;padding:8px 14px;border-bottom:1px solid var(--external);background:var(--box)}
#inspector #bar-count{flex:1 0 100%;font-weight:700}
#inspector .note{margin:0;padding:0 14px;min-height:0}
#inspector .note:not(:empty){padding:8px 14px;border-left:3px solid var(--ok)}
#inspector .note.bad{border-left-color:var(--bad);color:var(--bad)}
#inspector h2{font-size:17px;margin:0 0 2px;display:flex;gap:6px;align-items:center}
#inspector h3{font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);margin:14px 0 4px}
#inspector table:not([class]) th{text-align:left;font-weight:600;padding-right:14px}#inspector table:not([class]) td{color:var(--muted)}#inspector details.defined{margin-top:14px}#inspector details.defined summary{cursor:pointer;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
#inspector details.follow{margin-top:14px}#inspector details.follow summary{cursor:pointer;font-weight:700;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted)}
#inspector .follow .seg{display:inline-flex;border:1px solid var(--ink);border-radius:6px;overflow:hidden;margin:8px 8px 0 0}
#inspector .follow .seg button{border:0;background:transparent;padding:4px 10px;color:var(--ink)}#inspector .follow .seg button+button{border-left:1px solid var(--ink)}
#inspector .follow .seg button[aria-pressed=true]{background:var(--ink);color:var(--paper)}
#inspector .follow fieldset.kinds{border:0;padding:0;margin:8px 0;display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:2px 8px}#inspector .follow .kinds legend{padding:0;margin-bottom:4px;font-size:12px;color:var(--muted);grid-column:1/-1}#inspector .follow .kinds label{display:flex;align-items:center;gap:6px;font-size:13px;white-space:nowrap}#inspector .follow .kinds input{margin:0}
#inspector .follow h4{font-size:12px;letter-spacing:.05em;text-transform:uppercase;color:var(--muted);margin:12px 0 4px}#inspector .follow ul.hops{list-style:none;padding:0;margin:0}
#inspector .follow ul.hops li{padding:4px 8px;background:var(--box);border-left:3px solid var(--external);margin-bottom:3px}#inspector .follow li.hop2{margin-left:16px;border-left-color:var(--accent)}#inspector .follow li.hop3{margin-left:32px;border-left-color:var(--accent)}#inspector .follow li.hop4{margin-left:48px;border-left-color:var(--accent)}
#inspector dl{display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin:10px 0}
#inspector dt{color:var(--muted)}#inspector dd{margin:0}
#inspector .path,.muted{color:var(--muted);font-size:12px}
#inspector .actions{display:flex;gap:6px;margin:8px 0}
#inspector ul.links,#inspector ul.plain,#inspector ol{padding-left:18px;margin:4px 0}
#inspector .tag{border:1px solid var(--muted);padding:1px 7px;border-radius:10px;font-size:12px}
#inspector pre{white-space:pre-wrap;word-break:break-word;font-size:12px;background:var(--box);padding:8px;border:1px solid var(--external);max-height:40vh;overflow:auto}
#inspector .endpoints{margin:6px 0}
#inspector .tag-name{margin:12px 0 4px;font-size:14px;border-bottom:1px solid var(--external);padding-bottom:3px}
#inspector details.op{border:1px solid var(--external);border-left-width:4px;background:var(--box);margin:5px 0;border-radius:3px}
#inspector details.op>summary{display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:6px 8px;cursor:pointer;min-height:30px}
#inspector .verb{color:#fff;font:700 11px monospace;padding:3px 7px;border-radius:3px;min-width:52px;text-align:center}
#inspector .path{font-size:12.5px;font-weight:700;word-break:break-all}
#inspector .sum{color:var(--muted);font-size:12px;flex:1 0 100%}
#inspector .dep{font-size:11px;color:#b3261e;border:1px solid #b3261e;border-radius:3px;padding:0 4px}
#inspector details.deprecated{opacity:.7}#inspector details.deprecated .path{text-decoration:line-through}
#inspector .get{background:#1769aa}#inspector .post{background:#2e7d4f}#inspector .put{background:#a8680a}#inspector .patch{background:#8a6d1d}#inspector .delete{background:#b3261e}
#inspector details.op.get{border-left-color:#1769aa}#inspector details.op.post{border-left-color:#2e7d4f}#inspector details.op.put{border-left-color:#a8680a}#inspector details.op.patch{border-left-color:#8a6d1d}#inspector details.op.delete{border-left-color:#b3261e}
#inspector .opbody{padding:2px 10px 10px}
#inspector .opbody h5{margin:12px 0 4px;font-size:11px;text-transform:uppercase;letter-spacing:.06em;color:var(--muted)}
#inspector .opbody table{width:100%;border-collapse:collapse;font-size:12px;margin:4px 0}
#inspector .opbody th{text-align:left;color:var(--muted);font-weight:600;border-bottom:1px solid var(--external);padding:2px 6px 2px 0}
#inspector .opbody td{padding:3px 6px 3px 0;vertical-align:top;border-bottom:1px solid var(--external)}
#inspector .opbody caption{text-align:left;font-weight:700;padding:6px 0 2px}
#inspector .req{color:#b3261e;font-weight:700}
#inspector .status{color:#fff;font:700 11px monospace;padding:2px 6px;border-radius:3px;background:var(--muted)}
#inspector .s2xx{background:#2e7d4f}#inspector .s3xx{background:#1769aa}#inspector .s4xx{background:#a8680a}#inspector .s5xx{background:#b3261e}
#inspector .card{border:1px solid var(--external);background:var(--box);padding:8px 10px;margin-bottom:8px}
#inspector .card summary{cursor:pointer;font-weight:700;font-size:13px;min-height:24px}
#inspector label{display:block;margin:8px 0 6px;font-size:12px;color:var(--muted)}
#inspector label input:not([type=checkbox]),#inspector label select{display:block;width:100%;margin-top:2px;background:var(--paper);color:var(--ink);font-size:13px;padding:5px}
#inspector .check{display:flex;gap:6px;align-items:center}
#inspector button[type=submit],#inspector .bar #save{background:var(--accent);color:var(--paper);border-color:var(--accent)}
#inspector button:disabled{opacity:.45;cursor:not-allowed}
#inspector .row{display:flex;gap:6px;margin:10px 0}
#inspector .hint{color:var(--muted);font-size:12px;margin:4px 0 8px}#inspector #edit-guide{background:var(--box);border:1px solid var(--external);padding:6px 10px;margin:0 0 10px;font-size:13px}#inspector #edit-guide summary{cursor:pointer;font-weight:600}#inspector #edit-guide ol{margin:6px 0 2px;padding-left:20px}#inspector #edit-guide li{margin:3px 0}
#inspector .target{background:var(--box);padding:6px 8px;border-left:3px solid var(--accent);margin:0 0 10px}
#inspector li.error{border-left:3px solid var(--bad)}#inspector li.warning{border-left:3px solid var(--warn)}
#inspector .problems{list-style:none;padding:0}#inspector .problems li{padding:6px 8px;margin-bottom:6px;background:var(--box)}
.ok{color:var(--ok)}
.add{color:var(--ok)}.del{color:var(--bad)}.hunk{color:var(--muted)}
svg .handle{fill:#fff;stroke:#8a6a1f;stroke-width:2;cursor:grab}svg .handle.add{fill-opacity:.4;stroke-dasharray:2 2}svg .handle:focus{outline:2px solid #8a6a1f}svg .edge.selected path:not(.hit){stroke:#8a6a1f;stroke-width:2.5}svg .node{cursor:grab}svg .node.dragging{opacity:.7;cursor:grabbing}svg .node.selected{touch-action:none}
#toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:#101c24;color:#f4f1ea;padding:8px 16px;border-radius:4px;opacity:0;transition:opacity .2s;pointer-events:none;z-index:30}
#toast.on{opacity:1}
#details{display:none;width:auto;border:0;padding:0;overflow:visible;margin-top:16px;border-top:1px solid var(--external);padding-top:4px}
#details:has(h3){display:block}
#details .levelbar button{flex:1 1 0;min-width:0}
#list-toggle{display:none}
@media (max-width:1100px){#explorer{display:none;position:absolute;left:0;top:0;bottom:0;z-index:10;background:var(--paper);box-shadow:4px 0 12px #0003}#explorer.open{display:flex}#list-toggle{display:inline-block}}
@media (max-width:700px){#inspector{width:auto;max-height:50vh}}
`;

/** Runs in the browser: tabs, selection, the forms, the list of changes, and saving. Everything shown is set with textContent or comes from the server already escaped. */
/** The New workspace form: opens and closes it, sends it to the server, and opens the workspace it made. Reads the token from the page. */
export const NEW_WS_JS = `
(()=>{const f=document.getElementById('newws-form');if(!f)return;
const b=document.getElementById('newws'),e=document.getElementById('newws-error'),c=document.getElementById('newws-cancel');
const t=document.querySelector('meta[name=topologue-token]').content;
if(b)b.onclick=()=>{f.hidden=!f.hidden;if(!f.hidden)f.elements.namedItem('name').focus()};
if(c)c.onclick=()=>{f.hidden=true;e.textContent=''};
f.onsubmit=async(ev)=>{ev.preventDefault();e.textContent='';
try{const r=await fetch('/api/workspace',{method:'POST',headers:{'content-type':'application/json','x-topologue-token':t},body:JSON.stringify({name:f.elements.namedItem('name').value.trim(),title:f.elements.namedItem('title').value.trim()||undefined})});
const j=await r.json();if(r.ok)location.href='/?workspace='+encodeURIComponent(j.name);else e.textContent=j.error}catch{e.textContent='Could not reach the server.'}}})();
`;

const page = (editor: string) => `
(()=>{
const $=(id)=>document.getElementById(id);
const meta=(n)=>document.querySelector('meta[name="'+n+'"]').content;
const token=meta('topologue-token');
const tabs=[...document.querySelectorAll('#inspector [role=tab]')];
const store={get(k){try{return sessionStorage.getItem(k)}catch{return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch{}},del(k){try{sessionStorage.removeItem(k)}catch{}}};
let selected=null,tab='t-details',leaving=false,start=meta('topologue-version');
const toast=(t)=>{const el=$('toast');el.textContent=t;el.classList.add('on');setTimeout(()=>el.classList.remove('on'),5000)};
const say=(t)=>{if(t)toast(t)};
function persist(){if(window.__editorState)store.set('topologue-ed',JSON.stringify(window.__editorState()));store.set('topologue-ui',JSON.stringify({at:location.search,selected,tab,filter:$('explorer-filter').value,view:window.topologue?window.topologue.current():0,boxes:window.topologue?window.topologue.saveBoxes():{}}))}
function openTab(id){tab=id;$('inspector').classList.toggle('wide',id==='t-edit');for(const t of tabs){const on=t.id===id;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;$(t.getAttribute('aria-controls')).hidden=!on}persist()}
tabs.forEach((t)=>{t.onclick=()=>openTab(t.id)});
$('tabs').addEventListener('keydown',(e)=>{const i=tabs.indexOf(e.target);if(i<0)return;
  const to={ArrowRight:i+1,ArrowLeft:i-1,Home:0,End:tabs.length-1}[e.key];if(to===undefined)return;e.preventDefault();
  const t=tabs[(to+tabs.length)%tabs.length];openTab(t.id);t.focus()});
const api=async(path,body)=>{try{const r=await fetch(path,{method:'POST',headers:{'content-type':'application/json','x-topologue-token':token},body:JSON.stringify(body)});return await r.json()}
  catch{return{error:'The server did not answer. Your changes are still here; try again.'}}};
function reload(){leaving=true;persist();location.reload()}
async function choose(path,reveal){selected=path;
  document.querySelectorAll('.item.selected').forEach((n)=>n.classList.remove('selected'));
  document.querySelectorAll('.item').forEach((n)=>{if(n.dataset.select===path)n.classList.add('selected')});
  let r=null;try{r=await fetch('/api/element?path='+encodeURIComponent(path))}catch{}
  if(!r){toast('The server is not answering. Is topo serve still running? Start it again and reload this page.');return}
  if(!r.ok){toast('Could not load '+path+'.');return}
  const d=await r.json();$('p-card').innerHTML=d.html;{const f=$('p-card').querySelector('.follow');if(f)syncFollow(f)}
  if(tab!=='t-edit')openTab('t-details');else if(window.__showInText)window.__showInText(path);
  if(reveal&&d.anchor&&window.topologue)window.topologue.reveal(d.anchor)}
/* The picture's own panel (operations, parameters, schemas, links to the next layer) is shown just under the element's details. */
$('p-details').append($('details'));
if(window.topologue)window.topologue.described=(p)=>{if(p!==selected)choose(p,false)};
const setOpen=(d,open)=>{d.open=open;const c=d.querySelector('[data-toggle]');if(c)c.setAttribute('aria-expanded',String(open))};
/* Following connections from the selected element: which way, how far and which kinds. The lists come from the server, already escaped. */
const follow={direction:'both',hops:'2',kinds:null};
const HOPS=['1','2','3','all'];
let aroundPath=null;
const kindsOf=(box)=>[...box.querySelectorAll('[data-follow-type]')].filter((c)=>c.checked).map((c)=>c.dataset.followType);
const query=(path,kinds)=>new URLSearchParams({path,direction:follow.direction,hops:follow.hops,follow:kinds.join(',')});
/* A card that has just been shown starts from what was chosen last, not from the defaults. */
function syncFollow(box){
  box.querySelectorAll('[data-follow-direction]').forEach((b)=>b.setAttribute('aria-pressed',String(b.dataset.followDirection===follow.direction)));
  box.querySelectorAll('[data-follow-hops]').forEach((b)=>b.setAttribute('aria-pressed',String(b.dataset.followHops===follow.hops)));
  if(follow.kinds)box.querySelectorAll('[data-follow-type]').forEach((c)=>{c.checked=follow.kinds.includes(c.dataset.followType)});
  paintDraw(box)}
function paintDraw(box){const b=box&&box.querySelector('[data-follow-draw]');if(!b)return;
  const on=aroundPath!==null&&aroundPath===box.dataset.path;b.setAttribute('aria-pressed',String(on));
  b.textContent=on?'Stop drawing it':aroundPath!==null?'Draw it around this box':'Draw it on the picture'}
const paintAll=()=>document.querySelectorAll('.follow').forEach(paintDraw);
async function showFollow(box,redraw=true){const kinds=kindsOf(box);follow.kinds=kinds;
  const out=box.querySelector('.follow-result');
  if(!kinds.length){out.textContent='Choose at least one kind of connection.';return}
  let r=null;try{r=await fetch('/api/neighbourhood?'+query(box.dataset.path,kinds))}catch{}
  if(!r||!r.ok){out.textContent='Could not follow the connections. Try again.';return}
  out.innerHTML=(await r.json()).html;
  if(redraw&&box.isConnected&&aroundPath!==null)await drawAround(box.dataset.path,kinds,true)}
/* The same settings, drawn as a picture in place of the diagram: the server draws it, the page shows it, and nothing is saved. */
let drawing=0;
async function drawAround(path,kinds,keep){
  if(!window.topologue||!window.topologue.showAround)return false;
  const use=kinds||follow.kinds||[];if(!use.length)return false;
  const mine=++drawing;let r=null;try{r=await fetch('/api/around?'+query(path,use))}catch{}
  if(mine!==drawing)return false;
  if(!r||!r.ok){toast('Could not draw what is around it. Try again.');return false}
  const d=await r.json();if(mine!==drawing)return false;const same=aroundPath===path;aroundPath=path;window.topologue.showAround(d.title+' ('+d.count+(d.count===1?' box)':' boxes)'),d.markup,path,keep&&same);paintAll();return true}
if(window.topologue)window.topologue.aroundKeys={
  step:(d)=>{if(aroundPath===null)return;const i=Math.min(HOPS.length-1,Math.max(0,HOPS.indexOf(follow.hops)+d));if(HOPS[i]===follow.hops){toast(d>0?'That is as far as it goes.':'That is as close as it gets.');return}
    follow.hops=HOPS[i];document.querySelectorAll('.follow [data-follow-hops]').forEach((b)=>b.setAttribute('aria-pressed',String(b.dataset.followHops===follow.hops)));drawAround(aroundPath,undefined,true);const f=document.querySelector('.follow[data-path="'+CSS.escape(aroundPath)+'"]');if(f&&f.open)showFollow(f,false)},
  centre:async(path)=>{await choose(path,false);const f=$('p-card').querySelector('.follow');if(f){f.open=true;await showFollow(f,false)}await drawAround(path)},
  refresh:()=>{if(aroundPath!==null)drawAround(aroundPath,undefined,true)},
  closed:()=>{drawing++;aroundPath=null;paintAll()}};
document.addEventListener('toggle',(e)=>{const d=e.target;if(d.classList&&d.classList.contains('follow')&&d.open)showFollow(d,false)},true);
document.addEventListener('change',(e)=>{const c=e.target.closest&&e.target.closest('[data-follow-type]');if(c)showFollow(c.closest('.follow'))});
document.addEventListener('click',(e)=>{const t=e.target.closest&&e.target.closest('[data-follow-direction],[data-follow-hops],[data-follow-keep],[data-follow-draw]');if(!t)return;
  const box=t.closest('.follow');
  if(t.dataset.followKeep!==undefined){
    if(window.__openCard){openTab('t-edit');window.__openCard('view',{type:'neighbourhood',scope:box.dataset.path,direction:follow.direction,hops:follow.hops,follow:kindsOf(box).join(', ')})}return}
  if(t.dataset.followDraw!==undefined){
    if(aroundPath===box.dataset.path){window.topologue.closeAround();return}
    follow.kinds=kindsOf(box);drawAround(box.dataset.path,follow.kinds).then((ok)=>{if(ok){const g=document.getElementById('around');if(g&&g.querySelector('.node.selected'))g.querySelector('.node.selected').focus()}});return}
  const key=t.dataset.followDirection!==undefined?'direction':'hops';follow[key]=t.dataset.followDirection||t.dataset.followHops;
  box.querySelectorAll('['+(key==='direction'?'data-follow-direction':'data-follow-hops')+']').forEach((b)=>b.setAttribute('aria-pressed',String(b===t)));showFollow(box)});
document.addEventListener('click',(e)=>{const c=e.target.closest&&e.target.closest('[data-toggle]');
  if(c){e.preventDefault();const d=c.closest('details');setOpen(d,!d.open);return}
  if(e.target.closest&&e.target.closest('[data-edit]')){openTab('t-edit');return}
  const rv=e.target.closest&&e.target.closest('[data-reveal]');
  if(rv){if(window.topologue&&!window.topologue.reveal(rv.dataset.target))toast('That box is not on any view.');return}
  const b=e.target.closest&&e.target.closest('[data-select]');if(b){e.preventDefault();return choose(b.dataset.select,true)}});
$('expand-all').onclick=()=>document.querySelectorAll('#explorer details').forEach((d)=>setOpen(d,true));
$('collapse-all').onclick=()=>document.querySelectorAll('#explorer details').forEach((d)=>setOpen(d,false));
$('list-toggle').onclick=()=>{const on=$('explorer').classList.toggle('open');$('list-toggle').setAttribute('aria-expanded',String(on))};
/* Moving things on the diagram: boxes, the bends of a line, and the text of a line. While one is moved the server draws the lines exactly as they will be saved, so nothing jumps when it is let go. */
const SNAP=8,STEP=16,TRAVEL=5,NS='http://www.w3.org/2000/svg';
let drag=null,nudge=null,nudgeTimer=0,line=null,asking=false,waiting=null;
const snap=(n)=>Math.round(n/SNAP)*SNAP;
const up=(t,sel)=>t&&t.closest?t.closest(sel):null;
const inSvg=(svg,x,y)=>{const m=svg.getScreenCTM();if(!m)return null;const p=svg.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(m.inverse())};
const originOf=(svg)=>svg.dataset.origin.split(' ').map(Number);
const parse=(text,fallback)=>{try{return JSON.parse(text)}catch{return fallback}};
const pointsOf=(e)=>{const n=e.querySelector('path').getAttribute('d').replace(/[A-Za-z]/g,' ').split(' ').filter(Boolean).map(Number),p=[];for(let i=0;i+1<n.length;i+=2)p.push([n[i],n[i+1]]);return p};
const stateOf=(e)=>e.__state||(e.__state={via:parse(e.dataset.via||'[]',[]),label:parse(e.dataset.label||'null',null)});
function applyEdges(svg,r){const es=svg.querySelectorAll('.edge');
  r.edges.forEach((c,i)=>{const e=es[i];if(!e)return;const t=e.querySelector('.label');
    if(!e.__was)e.__was=[e.querySelector('path').getAttribute('d'),t.getAttribute('x'),t.getAttribute('y')];
    const d=c.points.map((q,k)=>(k?'L ':'M ')+q[0]+' '+q[1]).join(' ');e.querySelectorAll('path').forEach((p)=>p.setAttribute('d',d));
    if(!e.__labelled){t.setAttribute('x',c.x);t.setAttribute('y',c.y)}});
  if(line&&line.ownerSVGElement===svg)showHandles(line)}
function restoreEdges(svg){svg.querySelectorAll('.edge').forEach((e)=>{if(!e.__was)return;const t=e.querySelector('.label');
  e.querySelectorAll('path').forEach((p)=>p.setAttribute('d',e.__was[0]));t.setAttribute('x',e.__was[1]);t.setAttribute('y',e.__was[2]);e.__was=null;e.__labelled=false});
  if(line&&line.ownerSVGElement===svg)showHandles(line)}
async function ask(svg,body){waiting={svg,body};if(asking)return;asking=true;
  try{while(waiting){const w=waiting;waiting=null;const r=await api('/api/layout-preview',{view:w.svg.dataset.view,...w.body});if(r&&r.edges&&!waiting)applyEdges(w.svg,r)}}finally{asking=false}}
async function save(body,message,svg){const res=await api('/api/layout',body)||{};
  if(res.ok){store.set('topologue-banner',message);if(line)store.set('topologue-line',JSON.stringify([line.ownerSVGElement.dataset.view,line.dataset.key]));reload()}
  else{if(svg)restoreEdges(svg);toast(res.error||'That could not be changed.')}return res}
/* Boxes */
const placeOf=(g,dx,dy)=>{const svg=g.ownerSVGElement,r=g.querySelector('rect'),o=originOf(svg);return{x:snap(+r.getAttribute('x')+dx-o[0]),y:snap(+r.getAttribute('y')+dy-o[1])}};
async function drop(g,dx,dy){const svg=g.ownerSVGElement,res=await save({view:svg.dataset.view,moves:{[g.dataset.path]:placeOf(g,dx,dy)}},'Moved. Undo puts it back.',svg);
  if(!res.ok){g.removeAttribute('transform')}}
/* Lines: the bends */
function showHandles(e){const svg=e.ownerSVGElement;clearHandles(svg);if(!svg.append)return;const s=stateOf(e),o=originOf(svg),pts=pointsOf(e),at=[pts[0],...s.via.map((v)=>[v[0]+o[0],v[1]+o[1]]),pts[pts.length-1]];
  const g=document.createElementNS(NS,'g');g.setAttribute('class','handles');
  at.slice(0,-1).forEach((a,k)=>g.append(dot((a[0]+at[k+1][0])/2,(a[1]+at[k+1][1])/2,'add',k)));
  s.via.forEach((v,k)=>g.append(dot(v[0]+o[0],v[1]+o[1],'bend',k)));svg.append(g)}
function clearHandles(svg){const old=svg.querySelector('.handles');if(old)old.remove()}
function dot(x,y,kind,k){const c=document.createElementNS(NS,'circle');c.setAttribute('class','handle '+kind);c.setAttribute('cx',x);c.setAttribute('cy',y);c.setAttribute('r',kind==='bend'?7:5);
  c.setAttribute('tabindex','0');c.setAttribute('role','button');
  c.setAttribute('aria-label',kind==='bend'?'Bend '+(k+1)+'. Drag it, or press Shift and an arrow key, to move it. Delete takes it away.':'Add a bend here. Drag it, or press Shift and an arrow key.');c.dataset.kind=kind;c.dataset.k=String(k);return c}
function selectLine(e){if(line&&line!==e)line.classList.remove('selected');line=e;e.classList.add('selected');showHandles(e);
  $('line-target').textContent='Chosen line: '+(e.querySelector('title').textContent||'')+'. Drag a dot to bend it, drag its text to move it.';$('tidy-line').disabled=false}
function clearLine(){if(!line)return;line.classList.remove('selected');clearHandles(line.ownerSVGElement);line=null;store.del('topologue-line');
  $('line-target').textContent='Click a line to bend it, or its text to move it.';$('tidy-line').disabled=true}
const routeBody=(e,via,label)=>({view:e.ownerSVGElement.dataset.view,routes:{[e.dataset.key]:via.length||label?{...(via.length?{via}:{}),...(label?{label}:{})}:null}});
function bendsOf(e,h,at){const s=stateOf(e),via=s.via.map((v)=>[v[0],v[1]]),k=+h.dataset.k;if(h.dataset.kind==='add')via.splice(k,0,at);else via[k]=at;return via}
/* Pointer */
function startDrag(e){if(e.button>0)return;
  const h=up(e.target,'.handle'),t=up(e.target,'.edge .label'),l=up(e.target,'.edge'),g=up(e.target,'.node');
  const hit=h||t||l||g;if(!hit||up(e.target,'.badge'))return;
  const root=(h||l||g).ownerSVGElement;if(!root||!root.dataset.view)return;const p=inSvg(root,e.clientX,e.clientY);if(!p)return;
  if(e.pointerType==='touch'&&!h&&!(g&&g.classList.contains('selected'))&&!(l&&l===line))return;
  drag={kind:h?'handle':t?'label':l?'line':'box',el:h||l||g,svg:root,p,at:[e.clientX,e.clientY],moved:false,d:[0,0]};
  if(g&&!h&&!t&&!l&&g.setPointerCapture)g.setPointerCapture(e.pointerId);e.stopPropagation()}
function moveDrag(e){if(!drag)return;
  if(!drag.moved&&Math.abs(e.clientX-drag.at[0])+Math.abs(e.clientY-drag.at[1])<=TRAVEL)return;
  const p=inSvg(drag.svg,e.clientX,e.clientY);if(!p)return;drag.moved=true;drag.d=[p.x-drag.p.x,p.y-drag.p.y];const o=originOf(drag.svg),el=drag.el;
  if(drag.kind==='box'){el.classList.add('dragging');el.setAttribute('transform','translate('+drag.d[0]+' '+drag.d[1]+')');ask(drag.svg,{moves:{[el.dataset.path]:placeOf(el,drag.d[0],drag.d[1])}})}
  else if(drag.kind==='handle'){const edge=line,at=[snap(p.x-o[0]),snap(p.y-o[1])];el.setAttribute('cx',p.x);el.setAttribute('cy',p.y);drag.via=bendsOf(edge,el,at);ask(drag.svg,routeBody(edge,drag.via,stateOf(edge).label))}
  else if(drag.kind==='label'){const t=el.querySelector('.label');if(drag.from===undefined)drag.from=[+t.getAttribute('x'),+t.getAttribute('y')];el.__labelled=true;t.setAttribute('x',drag.from[0]+drag.d[0]);t.setAttribute('y',drag.from[1]+drag.d[1])}}
function endDrag(){const d=drag;drag=null;if(!d)return;
  if(d.kind==='box'){d.el.classList.remove('dragging');if(d.moved)drop(d.el,d.d[0],d.d[1]);return}
  if(d.kind==='line'||(d.kind==='label'&&!d.moved)){selectLine(d.el);return}
  const e=d.kind==='label'?d.el:line;
  if(!d.moved)return;
  if(d.kind==='handle'){save(routeBody(e,d.via,stateOf(e).label),'Bent the line. Undo puts it back.',d.svg);return}
  const t=e.querySelector('.label'),o=originOf(d.svg);selectLine(e);
  save(routeBody(e,stateOf(e).via,[snap(+t.getAttribute('x')-o[0]),snap(+t.getAttribute('y')-o[1])]),'Moved the text. Undo puts it back.',d.svg)}
/* Keyboard: Shift and an arrow moves what has the focus, 16 at a time; a pause keeps it. */
function commitNudge(){const n=nudge;nudge=null;clearTimeout(nudgeTimer);if(!n)return;
  if(n.kind==='box')drop(n.el,n.d[0],n.d[1]);
  else{const o=originOf(n.svg),e=n.edge,h=n.el,at=[snap(+h.getAttribute('cx')+n.d[0]-o[0]),snap(+h.getAttribute('cy')+n.d[1]-o[1])];save(routeBody(e,bendsOf(e,h,at),stateOf(e).label),'Bent the line. Undo puts it back.',n.svg)}}
function nudgeBy(kind,el,e){const by={ArrowLeft:[-STEP,0],ArrowRight:[STEP,0],ArrowUp:[0,-STEP],ArrowDown:[0,STEP]}[e.key];if(!by)return false;
  if(nudge&&nudge.el!==el)commitNudge();const svg=el.ownerSVGElement;nudge=nudge||{kind,el,svg,edge:line,d:[0,0]};nudge.d=[nudge.d[0]+by[0],nudge.d[1]+by[1]];
  if(kind==='box'){el.setAttribute('transform','translate('+nudge.d[0]+' '+nudge.d[1]+')');ask(svg,{moves:{[el.dataset.path]:placeOf(el,nudge.d[0],nudge.d[1])}})}
  else{const o=originOf(svg);ask(svg,routeBody(line,bendsOf(line,el,[snap(+el.getAttribute('cx')+nudge.d[0]-o[0]),snap(+el.getAttribute('cy')+nudge.d[1]-o[1])]),stateOf(line).label))}
  clearTimeout(nudgeTimer);nudgeTimer=setTimeout(commitNudge,700);return true}
function removeBend(h){if(!line)return;const s=stateOf(line),via=s.via.filter((v,i)=>i!==+h.dataset.k);save(routeBody(line,via,s.label),'Took the bend away. Undo puts it back.',line.ownerSVGElement)}
document.addEventListener('pointerdown',(e)=>{window.__down=[e.clientX,e.clientY];startDrag(e)},true);
document.addEventListener('pointermove',moveDrag,true);
document.addEventListener('pointerup',(e)=>{endDrag();const d=window.__down;if(!d||Math.abs(e.clientX-d[0])+Math.abs(e.clientY-d[1])>TRAVEL)return;
  const n=document.elementFromPoint(e.clientX,e.clientY)?.closest('.node');if(n)choose(n.dataset.path,false)},true);
document.addEventListener('dblclick',(e)=>{const h=up(e.target,'.handle.bend');if(h){e.preventDefault();removeBend(h)}},true);
document.addEventListener('keydown',(e)=>{const plain=!e.altKey&&!e.ctrlKey&&!e.metaKey,n=up(e.target,'.node'),h=up(e.target,'.handle'),l=up(e.target,'.edge');
  if(e.key==='Escape'&&line){clearLine();return}
  if(h&&plain&&(e.key==='Delete'||e.key==='Backspace')&&h.dataset.kind==='bend'){e.preventDefault();e.stopPropagation();removeBend(h);return}
  if(h&&plain&&e.shiftKey&&nudgeBy('handle',h,e)){e.preventDefault();e.stopPropagation();return}
  if(n&&plain&&e.shiftKey&&n.ownerSVGElement&&n.ownerSVGElement.dataset.view&&nudgeBy('box',n,e)){e.preventDefault();e.stopPropagation();return}
  if(l&&!h&&(e.key==='Enter'||e.key===' ')&&l.ownerSVGElement&&l.ownerSVGElement.dataset.view){e.preventDefault();e.stopPropagation();selectLine(l);return}
  if(n&&(e.key==='Enter'||e.key===' '))choose(n.dataset.path,false)},true);
$('tidy').onclick=async()=>{const svg=document.querySelector('.view:not([hidden]) svg[data-view]');if(!svg){toast('There is no diagram to arrange here.');return}
  const res=await api('/api/layout',{view:svg.dataset.view,reset:true});
  if(res.ok){store.set('topologue-banner','Arranged automatically. Undo puts everything back.');reload()}else toast(res.error||'Nothing to arrange.')};
$('tidy-line').onclick=()=>{if(line)save(routeBody(line,[],null),'Put the line back to automatic. Undo puts it back.',line.ownerSVGElement)};
const wanted=parse(store.get('topologue-line')||'null',null);
if(wanted)for(const e of document.querySelectorAll('.edge'))if(e.dataset.key===wanted[1]&&e.ownerSVGElement&&e.ownerSVGElement.dataset.view===wanted[0]){selectLine(e);break}
function applyFilter(){const q=$('explorer-filter').value.trim().toLowerCase();const items=[...document.querySelectorAll('#explorer li')];
  if(!q){items.forEach((li)=>{li.hidden=false});document.querySelectorAll('#explorer section').forEach((s)=>{s.hidden=false});$('filter-count').textContent='';return}
  items.forEach((li)=>{li.hidden=true});let n=0;
  for(const li of items){if(!li.dataset.text.includes(q))continue;n++;li.hidden=false;
    li.querySelectorAll('li').forEach((c)=>{c.hidden=false});
    let p=li.parentElement&&li.parentElement.closest('li');
    while(p){p.hidden=false;const d=p.querySelector('details');if(d)setOpen(d,true);p=p.parentElement&&p.parentElement.closest('li')}}
  document.querySelectorAll('#explorer section').forEach((s)=>{s.hidden=!s.querySelector('li:not([hidden])')});
  $('filter-count').textContent=n?n+' found':'Nothing matches.'}
$('explorer').addEventListener('input',(e)=>{if(e.target.id!=='explorer-filter')return;applyFilter();persist()});
async function undo(){const r=await api('/api/undo',{});if(r.ok){store.set('topologue-banner','Undone. Your files are back as they were.');reload()}else{toast(r.error);say(r.error,true)}}
async function redo(){const r=await api('/api/redo',{});if(r.ok){store.set('topologue-banner','Redone. The save is back.');reload()}else{toast(r.error);say(r.error,true)}}
$('undo').onclick=undo;$('redo').onclick=redo;$('banner-undo').onclick=undo;$('banner-close').onclick=()=>{$('banner').hidden=true};
setInterval(async()=>{if(document.hidden)return;try{const r=await fetch('/api/version');if((await r.json()).version!==start&&!(window.__editing&&window.__editing()))reload()}catch{}},2000);
const banner=store.get('topologue-banner');
if(banner){store.del('topologue-banner');$('banner-text').textContent=banner;$('banner-undo').hidden=banner.startsWith('Undone');$('banner').hidden=false}
const saved=(()=>{try{const s=JSON.parse(store.get('topologue-ui')||'null');return s&&(s.at||'')===location.search?s:null}catch{return null}})();
if(saved){
  $('explorer-filter').value=typeof saved.filter==='string'?saved.filter:'';applyFilter();
  if(saved.view&&window.topologue&&!location.hash&&saved.view<window.topologue.views())window.topologue.show(saved.view);
  if(saved.boxes&&window.topologue)window.topologue.restoreBoxes(saved.boxes);
  if(saved.selected)choose(saved.selected,false).then(()=>{if(saved.tab)openTab(saved.tab)});else if(saved.tab)openTab(saved.tab)}
${editor}
})();
`;

/** The page script without the text editor: the part that chooses, moves and filters. */
export const PAGE_JS = page('');

/** The page script the server sends. */
export const JS = page(EDITOR_JS);
