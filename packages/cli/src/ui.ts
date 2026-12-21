/**
 * The pieces of the `topo serve` page that are built on the server from the model:
 * the explorer, the details of one element, the problems list and the edit forms.
 * Every piece of text from the workspace goes through `esc`, because workspace files are untrusted.
 */
import { check, ELEMENT_KINDS, LIFECYCLES, VISIBILITIES, layerNames, layerOf, layerTitle, type Element, type Model } from '@topologue/core';

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const GROUPS: [string, string][] = [
  ['organisation', 'Organisation'], ['actor', 'People and outside systems'], ['software', 'Software'], ['deployment', 'Where it runs'],
  ['behaviour', 'Behaviour'], ['governance', 'Rules, decisions and views'],
];
const opt = (values: readonly string[], selected?: string) => values.map((v) => `<option${v === selected ? ' selected' : ''}>${esc(v)}</option>`).join('');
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
    return mine.length ? `<section><h3>${esc(title)} <span class="count">${mine.length}</span></h3><ul>${mine.map((e) => item(e)).join('')}</ul></section>` : '';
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
    ['Kind', e.kind], ['Technology', e.technology], ['Lifecycle', e.lifecycle], ['Visibility', e.visibility],
    ['Criticality', e.properties.criticality?.join(', ')], ['Workspace', e.workspace || undefined], ['Layer', layerText(model, e.path)],
  ];
  const factRows = facts.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v!)}</dd>`).join('');
  const owners = [['Owner', e.owner], ['Team', e.pod], ['Domain', e.domain], ['Organisation', e.org]].filter(([, v]) => v && v !== e.path)
    .map(([k, v]) => `<dt>${esc(k!)}</dt><dd>${model.elements.has(v!) ? `<button class="link" data-select="${esc(v!)}">${esc(label(model.elements.get(v!)!))}</button>` : esc(v!)}</dd>`).join('');
  const inside = (p: string) => p === e.path || p.startsWith(e.path + '.');
  const rels = model.relationships.filter((r) => !r.flow && r.source && r.target && (inside(r.source) !== inside(r.target)));
  const arrow = (r: { async: boolean; label?: string; properties: Record<string, unknown> }) =>
    `<span class="muted"> ${r.async ? 'asynchronously' : ''}${r.label ? ` “${esc(r.label)}”` : ''}${r.properties.agreement ? ` · agreement ${esc(String(r.properties.agreement))}` : ''}</span>`;
  const outgoing = rels.filter((r) => inside(r.source)).map((r) => jump(model, r.target, arrow(r)));
  const incoming = rels.filter((r) => inside(r.target)).map((r) => jump(model, r.source, arrow(r)));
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
    members + list('Contains', children) + list('Reaches into the layers below', below) + list('Reached from the layers above', above) + list('Connects to', outgoing) + list('Used by', incoming) + list('Appears in flows', flows) +
    `<h3>Defined at <span class="muted">${esc(where(model, e))}</span></h3><pre class="source">${esc(source)}</pre>`;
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
  return '<div class="arrange"><p class="hint">To move a box, drag it on the diagram (on a touch screen choose it first), or focus it and press Shift with an arrow key. Places are kept in topo.layout.json.</p><button type="button" id="tidy" title="Put every box in the diagram you are looking at back to automatic placement">Auto-arrange this diagram</button></div>';
}

/** The form that adds a diagram. It needs nothing to be chosen first, so it is always shown. */
export function diagramFormHtml(): string {
  return form('addView', 'Add a diagram', 'Add another picture of your workspace. Choose its type, give it a short name, and say what it is about. You do not need to choose anything first.',
      `<label>Type<select name="type">${opt(['container', 'landscape', 'context', 'component', 'dynamic', 'deployment'], 'container')}</select></label>` + IDENTIFIER_HELP + field('id', 'Identifier', 'required placeholder="overview" pattern="[A-Za-z_][A-Za-z0-9_\\-]*"') + field('title', 'Title shown on the tab') +
      field('scope', 'What it is about (leave empty for everything)', 'list="all-paths" id="in-scope"') + '<p class="muted">Container and component diagrams are about a system or container; dynamic ones about a flow; deployment ones about a deployment.</p>', 'Add this diagram');
}

/** The form that adds a rule. Always shown, because a rule is about the whole workspace. */
export function ruleFormHtml(): string {
  return form('addRule', 'Add a rule', 'A rule is a check your workspace must keep passing. Give it a name, say what it forbids or requires, and how serious a breach is. You do not need to choose anything first.',
      IDENTIFIER_HELP + field('id', 'Identifier', 'required placeholder="no-direct-db" pattern="[A-Za-z_][A-Za-z0-9_\\-]*"') + field('title', 'What the rule says, in a sentence', 'required placeholder="Only the order service reads the orders database"') +
      `<label>Kind of check<select name="check">${opt(['deny relationship', 'require element'], 'deny relationship')}</select></label>` +
      '<p class="hint">Deny relationship fails when a connection matches the condition. Require element fails when an element that matches “only when” does not meet the condition.</p>' +
      field('when', 'Only when (require element only, optional)', 'placeholder="lifecycle == production"') +
      field('where', 'Condition', 'required placeholder="target.kind == datastore"') +
      '<p class="hint">Conditions compare things with ==, !=, and use exists, and, or, not, in. For example owner exists, or source.kind == person and target.kind == datastore.</p>' +
      `<label>How serious<select name="severity">${opt(['error', 'warning', 'info'], 'error')}</select></label>`, 'Add this rule');
}

/** The form that records a decision. Always shown. */
export function decisionFormHtml(): string {
  return form('addDecision', 'Record a decision', 'Link a decision record (such as an ADR written in Markdown) to the parts of the workspace it affects. Create the file first; the check warns if it is missing. You do not need to choose anything first.',
      field('path', 'Path to the decision file', 'required placeholder="./docs/adr/0001-use-queues.md"') +
      field('affects', 'What it affects (names separated by commas, optional)', 'list="all-paths" placeholder="shop.web, shop.api"'), 'Record this decision');
}

/** The edit forms. Each one is a fold-out card that builds a single change and adds it to the list of changes. */
const form = (id: string, title: string, help: string, body: string, button = 'Add to changes', open = false) =>
    `<form data-form="${id}"><details class="card"${open ? ' open' : ''}><summary>${esc(title)}</summary><p class="hint">${esc(help)}</p>${body}<button type="submit">${esc(button)}</button></details></form>`;
const field = (name: string, text: string, extra = '') => `<label>${esc(text)}<input name="${name}" autocomplete="off" ${extra}></label>`;
const IDENTIFIER_HELP = '<p class="hint">Letters, digits, - and _, starting with a letter or underscore. It shows up in paths such as shop.web.</p>';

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
export const editHint = (kind: string): string => HINTS[kind] ?? 'Pick a form below to change it.';

export function formsHtml(): string {
  return form('setTitle', 'Change the title or description', 'The title is the name written on its box. The description is the sentence under it, and what readers see when they click it.', field('title', 'Title', 'id="in-title" placeholder="Checkout"') + field('description', 'Description', 'id="in-description" placeholder="Takes the order and the payment"'), 'Add to changes', true) +
    form('rename', 'Rename (change its identifier)', 'Change its short name, the one used in paths and in connections. Every line that points at it is updated for you.', IDENTIFIER_HELP + field('newId', 'New identifier', 'required placeholder="checkout" pattern="[A-Za-z_][A-Za-z0-9_\\-]*"')) +
    form('addElement', 'Add something inside it', 'Put something new inside the chosen box, such as a container inside a system. The kind says what it is. The identifier is its short name, and the title is what the box says.',
      `<label>Kind<select name="kind">${opt(KINDS, 'container')}</select></label>` + IDENTIFIER_HELP + field('id', 'Identifier', 'required placeholder="web" pattern="[A-Za-z_][A-Za-z0-9_\\-]*"') + field('title', 'Title', 'placeholder="Web app"')) +
    form('addRelationship', 'Add a connection', 'Draw a line from the chosen box to another one. Start typing to choose the other end from the list. Say in words what the line means, as you would to a colleague.',
      field('target', 'Connects to', 'required list="all-paths" placeholder="start typing a name"') + field('label', 'What it does, in words', 'placeholder="sends orders to"') + '<label class="check"><input type="checkbox" name="async"> Asynchronous (messages, events)</label>') +
    form('setProperty', 'Set a property', 'Record a fact about it, such as who owns it, what technology it uses or how critical it is. Pick a property from the list, or type your own.',
      `<label>Property<input name="key" required list="property-names" autocomplete="off" placeholder="owner"></label><datalist id="property-names">${opt(PROPERTIES)}</datalist>` +
      field('value', 'Value', 'id="in-value" placeholder="payments-team"')) +
    form('removeProperty', 'Remove a property', 'Take one of those facts away again.', field('key', 'Property', 'required list="property-names" placeholder="owner"')) +
    form('removeElement', 'Delete this element', 'Take this element, and everything inside it, out of your files. You see exactly which lines go before anything is saved.', '<p class="muted">The element and everything inside it are taken out of the files. You see exactly which lines go before anything is saved.</p>', 'Add deletion to changes');
}

/** The explorer, the inspector and the undo button, filled in from the model. */
export function panelHtml(model: Model, undoable: boolean, drawn: ReadonlySet<string> = new Set(model.elements.keys()), redoable = false): string {
  const problems = check(model).filter((d) => d.severity !== 'info').length;
  return `<aside id="explorer" aria-label="Everything in the workspace">${explorerHtml(model, drawn)}</aside>
<aside id="inspector" aria-label="Inspector">
<div id="banner" role="status" hidden><span id="banner-text"></span> <button id="banner-undo">Undo</button> <button id="banner-close" aria-label="Dismiss this message">Dismiss</button></div>
<div role="tablist" id="tabs" aria-label="Inspector sections" class="tabs">
<button role="tab" id="t-details" aria-controls="p-details" aria-selected="true" tabindex="0">Details</button>
<button role="tab" id="t-edit" aria-controls="p-edit" aria-selected="false" tabindex="-1">Edit</button>
<button role="tab" id="t-changes" aria-controls="p-changes" aria-selected="false" tabindex="-1">Changes <span id="staged-count" class="count">0</span></button>
<button role="tab" id="t-problems" aria-controls="p-problems" aria-selected="false" tabindex="-1">Problems <span id="problem-count" class="count">${problems}</span></button>
</div>
<div id="bar" class="bar"><span id="bar-count">No changes yet</span> <button id="preview" disabled>Preview</button> <button id="save" disabled>Save to files</button> <button id="discard" disabled>Discard</button><p id="bar-hint" class="muted">Nothing to save yet. Choose something, open the Edit tab and make a change.</p></div>
<p id="note" class="note" role="status"></p>
<div role="tabpanel" id="p-details" aria-labelledby="t-details" tabindex="0">${overviewHtml(model)}</div>
<div role="tabpanel" id="p-edit" aria-labelledby="t-edit" tabindex="0" hidden><details id="edit-guide" open><summary>How to make a change</summary><ol>
<li><strong>Choose</strong> a box on the diagram or an item in the list.</li>
<li>Pick a <strong>form</strong> below. Each one makes a single change, such as a new title or a new connection.</li>
<li>Press <strong>Add to changes</strong>. Nothing is written to your files yet, and you can add as many as you like.</li>
<li>Open <strong>Changes</strong>, check the lines in green and red, then press <strong>Save to files</strong>. <strong>Undo last save</strong> takes it back.</li>
</ol></details>
<p id="edit-target" class="target">Nothing is chosen yet. Click a box on the diagram or an item in the list, and the forms for changing it appear here. You can add a diagram below without choosing anything.</p><p id="edit-hint" class="hint" hidden></p>${arrangeHtml()}${diagramFormHtml()}${ruleFormHtml()}${decisionFormHtml()}<div id="forms" hidden>${formsHtml()}${datalists(model)}</div></div>
<div role="tabpanel" id="p-changes" aria-labelledby="t-changes" tabindex="0" hidden>
<ol id="staged"></ol><p id="staged-empty" class="muted">No changes yet. Use the Edit tab to add some.</p>
<pre id="diff" aria-label="What will change"></pre>
<div class="row"><button id="undo"${undoable ? '' : ' disabled'}>Undo last save</button> <button id="redo"${redoable ? '' : ' disabled'}>Redo</button></div>
<p class="muted">Undo goes back through your last 50 saves. It only works while this server runs, and only if the files have not been edited since.</p>
</div>
<div role="tabpanel" id="p-problems" aria-labelledby="t-problems" tabindex="0" hidden>${problemsHtml(model)}</div>
</aside>
<div id="toast" role="status" aria-live="polite"></div>`;
}

export const CSS = `
:root{--ok:#2e7d4f;--bad:#b3261e;--warn:#8b6915}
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
#explorer h3{font-size:11px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:12px 0 4px;display:flex;justify-content:space-between}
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
.item:hover,.link:hover{background:var(--external)}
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
svg .node{cursor:grab}svg .node.dragging{opacity:.7;cursor:grabbing}svg .node.selected{touch-action:none}
#toast{position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:#101c24;color:#f4f1ea;padding:8px 16px;border-radius:4px;opacity:0;transition:opacity .2s;pointer-events:none;z-index:30}
#toast.on{opacity:1}
#details{display:none;width:auto;border:0;padding:0;overflow:visible}
#p-details:not([hidden])~#details:has(h3){display:block}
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

export const JS = `
(()=>{
const $=(id)=>document.getElementById(id);
const meta=(n)=>document.querySelector('meta[name="'+n+'"]').content;
const token=meta('topologue-token'),start=meta('topologue-version');
const tabs=[...document.querySelectorAll('#inspector [role=tab]')];
const store={get(k){try{return sessionStorage.getItem(k)}catch{return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch{}},del(k){try{sessionStorage.removeItem(k)}catch{}}};
const DESCRIBE={setTitle:(o)=>'Set title of '+o.element+(o.title?' to “'+o.title+'”':'')+(o.description?' and its description':''),rename:(o)=>'Rename '+o.element+' to '+o.newId,
  addElement:(o)=>'Add '+o.kind+' '+o.id+(o.parent?' inside '+o.parent:''),addView:(o)=>'Add the '+o.type+' diagram '+o.id+(o.scope?' about '+o.scope:''),addRule:(o)=>'Add the rule '+o.id+' (“'+o.title+'”)',addDecision:(o)=>'Record the decision '+o.path+(o.affects?' affecting '+o.affects.join(', '):''),addRelationship:(o)=>'Connect '+o.source+' '+(o.async?'~>':'->')+' '+o.target,
  setProperty:(o)=>'Set '+o.key+' of '+o.element+' to '+o.value,removeProperty:(o)=>'Remove '+o.key+' from '+o.element,removeElement:(o)=>'Remove '+o.element};
const HINTS={lifecycle:'hints-lifecycle',visibility:'hints-visibility',owner:'owners'};
let selected=null,staged=[],previewed=false,version=null,timer=0,tab='t-details',leaving=false;
const toast=(t)=>{const el=$('toast');el.textContent=t;el.classList.add('on');setTimeout(()=>el.classList.remove('on'),5000)};
const say=(t,bad)=>{const n=$('note');n.textContent=t;n.className=bad?'note bad':'note';n.setAttribute('role',bad?'alert':'status')};
function persist(){store.set('topologue-ui',JSON.stringify({at:location.search,selected,tab,staged,filter:$('explorer-filter').value,view:window.topologue?window.topologue.current():0,boxes:window.topologue?window.topologue.saveBoxes():{}}))}
function openTab(id){tab=id;for(const t of tabs){const on=t.id===id;t.setAttribute('aria-selected',String(on));t.tabIndex=on?0:-1;$(t.getAttribute('aria-controls')).hidden=!on}persist()}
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
  $('edit-target').textContent='Changing: '+path;
  let r=null;try{r=await fetch('/api/element?path='+encodeURIComponent(path))}catch{}
  if(!r||!r.ok){toast('Could not load '+path+'.');return}
  const d=await r.json();$('p-details').innerHTML=d.html;
  $('forms').hidden=d.readOnly;$('edit-target').textContent=d.readOnly?path+' is imported, so it is read only.':'Changing '+(d.title||path)+' ('+d.kind+', '+path+')';
  $('edit-hint').textContent=d.readOnly?'':d.hint;$('edit-hint').hidden=d.readOnly;
  $('in-title').value=d.title||'';$('in-description').value=d.description||'';
  openTab('t-details');
  if(reveal&&d.anchor&&window.topologue)window.topologue.reveal(d.anchor)}
/* The picture's own panel (operations, parameters, schemas, links to the next layer) is shown just under the element's details. */
$('p-details').after($('details'));
if(window.topologue)window.topologue.described=(p)=>{if(p!==selected)choose(p,false)};
const setOpen=(d,open)=>{d.open=open;const c=d.querySelector('[data-toggle]');if(c)c.setAttribute('aria-expanded',String(open))};
document.addEventListener('click',(e)=>{const c=e.target.closest&&e.target.closest('[data-toggle]');
  if(c){e.preventDefault();const d=c.closest('details');setOpen(d,!d.open);return}
  if(e.target.closest&&e.target.closest('[data-edit]')){openTab('t-edit');return}
  const rv=e.target.closest&&e.target.closest('[data-reveal]');
  if(rv){if(window.topologue&&!window.topologue.reveal(rv.dataset.target))toast('That box is not on any view.');return}
  const b=e.target.closest&&e.target.closest('[data-select]');if(b){e.preventDefault();return choose(b.dataset.select,true)}});
$('expand-all').onclick=()=>document.querySelectorAll('#explorer details').forEach((d)=>setOpen(d,true));
$('collapse-all').onclick=()=>document.querySelectorAll('#explorer details').forEach((d)=>setOpen(d,false));
$('list-toggle').onclick=()=>{const on=$('explorer').classList.toggle('open');$('list-toggle').setAttribute('aria-expanded',String(on))};
/* Dropping boxes. A box can be dragged with a mouse or pen, or with a finger once it is selected, and moved with Shift and the arrow keys. */
const SNAP=8,STEP=16,TRAVEL=5;
let drag=null,nudge=null,nudgeTimer=0;
const snap=(n)=>Math.round(n/SNAP)*SNAP;
const nodeOf=(t)=>t&&t.closest?t.closest('.node'):null;
const inSvg=(svg,x,y)=>{const m=svg.getScreenCTM();if(!m)return null;const p=svg.createSVGPoint();p.x=x;p.y=y;return p.matrixTransform(m.inverse())};
const sides=(n)=>{const r=n.querySelector('rect'),d=n.__d||[0,0];return{x:+r.getAttribute('x')+d[0],y:+r.getAttribute('y')+d[1],w:+r.getAttribute('width'),h:+r.getAttribute('height')}};
/* While a box is dragged, the lines joined to it are redrawn as plain right-angle lines. The server routes them properly when it is let go. */
function follow(svg){const by=new Map([...svg.querySelectorAll('.node')].map((n)=>[n.dataset.id,n]));
  svg.querySelectorAll('.edge').forEach((e)=>{const a=by.get(e.dataset.from),b=by.get(e.dataset.to);if(!a||!b||(!a.__d&&!b.__d))return;
    const p=e.querySelector('path'),t=e.querySelector('.label');if(!e.__was)e.__was=[p.getAttribute('d'),t.getAttribute('x'),t.getAttribute('y')];
    const A=sides(a),B=sides(b);let pts,mx,my;
    if(B.x>=A.x+A.w||B.x+B.w<=A.x){const sx=B.x>=A.x+A.w?A.x+A.w:A.x,ex=B.x>=A.x+A.w?B.x:B.x+B.w,sy=A.y+A.h/2,ey=B.y+B.h/2;mx=(sx+ex)/2;my=(sy+ey)/2;pts=[[sx,sy],[mx,sy],[mx,ey],[ex,ey]]}
    else{const sx=A.x+A.w/2,ex=B.x+B.w/2,down=B.y>=A.y+A.h,sy=down?A.y+A.h:A.y,ey=down?B.y:B.y+B.h;mx=(sx+ex)/2;my=(sy+ey)/2;pts=[[sx,sy],[sx,my],[ex,my],[ex,ey]]}
    p.setAttribute('d',pts.map((q,i)=>(i?'L ':'M ')+q[0]+' '+q[1]).join(' '));t.setAttribute('x',mx);t.setAttribute('y',my)})}
function unfollow(svg){svg.querySelectorAll('.edge').forEach((e)=>{if(!e.__was)return;const p=e.querySelector('path'),t=e.querySelector('.label');p.setAttribute('d',e.__was[0]);t.setAttribute('x',e.__was[1]);t.setAttribute('y',e.__was[2]);e.__was=null})}
async function drop(g,dx,dy){const svg=g.ownerSVGElement,r=g.querySelector('rect'),o=svg.dataset.origin.split(' ').map(Number);
  const res=await api('/api/layout',{view:svg.dataset.view,moves:{[g.dataset.path]:{x:snap(+r.getAttribute('x')+dx-o[0]),y:snap(+r.getAttribute('y')+dy-o[1])}}});
  if(res.ok){store.set('topologue-banner','Moved. Undo puts it back.');reload()}else{g.removeAttribute('transform');g.__d=undefined;unfollow(svg);toast(res.error||'That box could not be moved.')}}
function startDrag(e){const g=nodeOf(e.target);if(!g||e.button>0||e.target.closest('.badge'))return;
  if(e.pointerType==='touch'&&!g.classList.contains('selected'))return;
  const svg=g.ownerSVGElement;if(!svg||!svg.dataset.view)return;const p=inSvg(svg,e.clientX,e.clientY);if(!p)return;
  drag={g,svg,p,at:[e.clientX,e.clientY],moved:false,d:[0,0]};if(g.setPointerCapture)g.setPointerCapture(e.pointerId);e.stopPropagation()}
function moveDrag(e){if(!drag)return;
  if(!drag.moved&&Math.abs(e.clientX-drag.at[0])+Math.abs(e.clientY-drag.at[1])<=TRAVEL)return;
  const p=inSvg(drag.svg,e.clientX,e.clientY);if(!p)return;drag.moved=true;drag.d=[p.x-drag.p.x,p.y-drag.p.y];
  drag.g.classList.add('dragging');drag.g.setAttribute('transform','translate('+drag.d[0]+' '+drag.d[1]+')');drag.g.__d=drag.d;follow(drag.svg)}
function endDrag(){const d=drag;drag=null;if(!d)return;d.g.classList.remove('dragging');if(d.moved)drop(d.g,d.d[0],d.d[1])}
function commitNudge(){const n=nudge;nudge=null;clearTimeout(nudgeTimer);if(n)drop(n.g,n.d[0],n.d[1])}
function nudgeBox(g,e){const by={ArrowLeft:[-STEP,0],ArrowRight:[STEP,0],ArrowUp:[0,-STEP],ArrowDown:[0,STEP]}[e.key];if(!by)return false;
  if(nudge&&nudge.g!==g)commitNudge();nudge=nudge||{g,d:[0,0]};nudge.d=[nudge.d[0]+by[0],nudge.d[1]+by[1]];
  g.setAttribute('transform','translate('+nudge.d[0]+' '+nudge.d[1]+')');g.__d=nudge.d;follow(g.ownerSVGElement);clearTimeout(nudgeTimer);nudgeTimer=setTimeout(commitNudge,700);return true}
document.addEventListener('pointerdown',(e)=>{window.__down=[e.clientX,e.clientY];startDrag(e)},true);
document.addEventListener('pointermove',moveDrag,true);
document.addEventListener('pointerup',(e)=>{endDrag();const d=window.__down;if(!d||Math.abs(e.clientX-d[0])+Math.abs(e.clientY-d[1])>4)return;
  const n=document.elementFromPoint(e.clientX,e.clientY)?.closest('.node');if(n)choose(n.dataset.path,false)},true);
document.addEventListener('keydown',(e)=>{const n=nodeOf(e.target);if(n&&e.shiftKey&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&n.ownerSVGElement&&n.ownerSVGElement.dataset.view&&nudgeBox(n,e)){e.preventDefault();e.stopPropagation();return}
  if(n&&(e.key==='Enter'||e.key===' '))choose(n.dataset.path,false)},true);
$('tidy').onclick=async()=>{const svg=document.querySelector('.view:not([hidden]) svg[data-view]');if(!svg){toast('There is no diagram to arrange here.');return}
  const res=await api('/api/layout',{view:svg.dataset.view,reset:true});
  if(res.ok){store.set('topologue-banner','Arranged automatically. Undo puts the boxes back.');reload()}else toast(res.error||'Nothing to arrange.')};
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
document.addEventListener('input',(e)=>{const t=e.target;if(t&&t.name==='key'&&t.closest&&t.closest('[data-form=setProperty]'))$('in-value').setAttribute('list',HINTS[t.value.trim()]||'')});
function renderStaged(){const ol=$('staged');ol.replaceChildren();
  staged.forEach((o,i)=>{const li=document.createElement('li');li.textContent=DESCRIBE[o.op](o)+' ';const x=document.createElement('button');x.textContent='Remove';
    x.setAttribute('aria-label','Remove this change');x.onclick=()=>{staged.splice(i,1);changed()};li.append(x);ol.append(li)});
  const n=staged.length;$('staged-count').textContent=String(n);$('staged-empty').hidden=n>0;
  $('bar-count').textContent=n?n+' change'+(n===1?'':'s')+' waiting':'No changes yet';
  $('preview').disabled=!n;$('discard').disabled=!n;$('save').disabled=true;
  $('bar-hint').textContent=n?'Checking your changes. Save turns on when the check passes.':'Nothing to save yet. Choose something, open the Edit tab and make a change.'}
function changed(){previewed=false;$('diff').replaceChildren();say('');renderStaged();persist();clearTimeout(timer);if(staged.length)timer=setTimeout(runPreview,400)}
const NO_SELECTION=['addElement','addView','addRule','addDecision'];
function build(form){const f=Object.fromEntries(new FormData(form).entries());const g=(k)=>(f[k]||'').trim()||undefined;const el=selected||undefined;
  switch(form.dataset.form){
    case 'setTitle':return{op:'setTitle',element:el,title:g('title'),description:g('description')};
    case 'rename':return{op:'rename',element:el,newId:g('newId')};
    case 'addElement':return{op:'addElement',parent:el,kind:g('kind'),id:g('id'),title:g('title')};
    case 'addView':return{op:'addView',id:g('id'),type:g('type'),scope:g('scope'),title:g('title')};
    case 'addRule':return{op:'addRule',id:g('id'),title:g('title'),check:g('check'),when:g('when'),where:g('where'),severity:g('severity')};
    case 'addDecision':return{op:'addDecision',path:g('path'),affects:g('affects')?g('affects').split(',').map((a)=>a.trim()).filter(Boolean):undefined};
    case 'addRelationship':return{op:'addRelationship',source:el,target:g('target'),label:g('label'),async:form.elements.async.checked||undefined};
    case 'setProperty':return{op:'setProperty',element:el,key:g('key'),value:g('value')};
    case 'removeProperty':return{op:'removeProperty',element:el,key:g('key')};
    default:return{op:'removeElement',element:el}}}
document.addEventListener('submit',(e)=>{const form=e.target.closest&&e.target.closest('[data-form]');if(!form)return;e.preventDefault();
  if(!selected&&!NO_SELECTION.includes(form.dataset.form)){toast('Click a box or a list item first.');return}
  staged.push(build(form));if(form.dataset.form!=='setTitle')form.reset();changed();toast('Added. '+staged.length+' waiting to be saved.')});
function showDiff(text){const pre=$('diff');pre.replaceChildren();
  for(const line of text.split('\\n')){const s=document.createElement('span');s.textContent=line+'\\n';
    s.className=line.startsWith('+')&&!line.startsWith('+++')?'add':line.startsWith('-')&&!line.startsWith('---')?'del':line.startsWith('@@')?'hunk':'';pre.append(s)}}
async function runPreview(){if(!staged.length)return;const snapshot=JSON.stringify(staged);say('Checking…');
  const r=await api('/api/preview',{ops:staged});if(JSON.stringify(staged)!==snapshot)return;
  if(r.error){say(r.error,true);return}
  version=r.version;showDiff(r.diff||'');const problems=[...r.errors,...r.introduced,...r.warnings];
  previewed=r.ok;$('save').disabled=!r.ok;$('bar-hint').textContent=r.ok?'Ready. Press Save to files to write these changes.':'Save is off because of the problems above. Change or remove the change that causes them.';
  say(r.ok?'Preview OK: '+r.files+' file'+(r.files===1?'':'s')+' will change.'+(problems.length?' '+problems.join('; '):''):'Not saved yet: '+problems.join('; '),!r.ok)}
$('preview').onclick=runPreview;
$('save').onclick=async()=>{if(!previewed)return;const n=staged.length;const r=await api('/api/save',{ops:staged,version});
  if(r.ok){staged=[];store.set('topologue-banner','Saved '+n+' change'+(n===1?'':'s')+' to '+r.files+' file'+(r.files===1?'':'s')+'.');reload()}
  else say(r.error||'Not saved: '+[...(r.errors||[]),...(r.introduced||[])].join('; '),true)};
$('discard').onclick=()=>{staged=[];changed()};
async function undo(){const r=await api('/api/undo',{});if(r.ok){store.set('topologue-banner','Undone. Your files are back as they were.');reload()}else{toast(r.error);say(r.error,true)}}
async function redo(){const r=await api('/api/redo',{});if(r.ok){store.set('topologue-banner','Redone. The save is back.');reload()}else{toast(r.error);say(r.error,true)}}
$('undo').onclick=undo;$('redo').onclick=redo;$('banner-undo').onclick=undo;$('banner-close').onclick=()=>{$('banner').hidden=true};
window.addEventListener('beforeunload',(e)=>{if(staged.length&&!leaving){e.preventDefault();e.returnValue=''}});
setInterval(async()=>{if(document.hidden)return;try{const r=await fetch('/api/version');if((await r.json()).version!==start&&!staged.length)reload()}catch{}},2000);
const banner=store.get('topologue-banner');
if(banner){store.del('topologue-banner');$('banner-text').textContent=banner;$('banner-undo').hidden=banner.startsWith('Undone');$('banner').hidden=false}
const saved=(()=>{try{const s=JSON.parse(store.get('topologue-ui')||'null');return s&&(s.at||'')===location.search?s:null}catch{return null}})();
if(saved){staged=Array.isArray(saved.staged)?saved.staged.filter((o)=>o&&typeof o.op==='string'&&Object.hasOwn(DESCRIBE,o.op)):[];
  $('explorer-filter').value=typeof saved.filter==='string'?saved.filter:'';applyFilter();
  if(saved.view&&window.topologue&&!location.hash&&saved.view<window.topologue.views())window.topologue.show(saved.view);
  if(saved.boxes&&window.topologue)window.topologue.restoreBoxes(saved.boxes);
  if(saved.selected)choose(saved.selected,false).then(()=>{if(saved.tab)openTab(saved.tab)});else if(saved.tab)openTab(saved.tab)}
renderStaged();if(staged.length)timer=setTimeout(runPreview,400);
})();
`;
