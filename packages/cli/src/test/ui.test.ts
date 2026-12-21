import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { ELEMENT_KINDS, loadSources, loadWorkspace } from '@topologue/core';
import { CSS, JS, anchorOf, arrangeHtml, datalists, decisionFormHtml, diagramFormHtml, editHint, ruleFormHtml, elementHtml, esc, explorerHtml, formsHtml, overviewHtml, panelHtml, problemsHtml } from '../ui.js';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');

const hostile = `workspace w "<script>alert(1)</script>"
enterprise e "E" {
  org o "O" {
    domain d "D" {
      pod p "<b>Pod</b>"
    }
  }
}
system s "<img src=x onerror=alert(1)>" "desc & <b>bold</b>" {
  owner e.o.d.p
  technology "<i>Go</i>"
  tags "<u>t</u>"
  container c "C"
}
system t "T" {
  owner e.o.d.p
}
s -> t "a <b>label</b>"
t ~> s "back"
`;

const CLEAN = 'enterprise e {\n  org o {\n    domain d {\n      pod p\n    }\n  }\n}\nsystem s {\n  owner e.o.d.p\n}\n';
const load = (source: string) => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-ui-'));
  try {
    writeFileSync(join(dir, 'workspace.topo'), source);
    return loadWorkspace(dir);
  } finally { rmSync(dir, { recursive: true, force: true }); }
};

describe('the overview counts', () => {
  it('say one thing and one connection, not "1 connections"', () => {
    assert.match(overviewHtml(load('system a\nsystem b\na -> b "x"\n')), /2 things, 1 connection\./);
    assert.match(overviewHtml(load('system a\n')), /1 thing, 0 connections\./);
    assert.match(overviewHtml(load('system a\nsystem b\nsystem c\na -> b "x"\nb -> c "y"\n')), /3 things, 2 connections\./);
  });
});

describe('escaping', () => {
  it('turns every special character into a harmless one', () => {
    assert.equal(esc(`<a href="x" onclick='y'>&</a>`), '&#60;a href=&#34;x&#34; onclick=&#39;y&#39;&#62;&#38;&#60;/a&#62;');
  });

  it('never lets workspace text become markup, in any panel', () => {
    const model = load(hostile);
    const all = [explorerHtml(model), overviewHtml(model), elementHtml(model, 's')!, elementHtml(model, 't')!, problemsHtml(model), datalists(model), panelHtml(model, true)].join('\n');
    assert.doesNotMatch(all, /<script>alert|<img|<b>|<i>|<u>/);
    assert.match(all, /&#60;img src=x/);
  });
});

describe('the explorer', () => {
  it('groups the workspace and marks nothing imported when nothing is', () => {
    const html = explorerHtml(load(hostile));
    assert.match(html, /id="explorer-filter"/);
    assert.match(html, /<h3>Software <span class="count">2<\/span>/);
    assert.match(html, /<h3>Organisation /);
    assert.match(html, /data-select="s\.c"/);
    assert.doesNotMatch(html, /class="lock"/);
  });

  it('marks imported things as read only', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-ui-'));
    try {
      cpSync(join(repo, 'examples'), dir, { recursive: true });
      const html = explorerHtml(loadWorkspace(join(dir, 'federated')));
      assert.match(html, /class="lock"/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('the details of one element', () => {
  const model = load(hostile);

  it('shows facts, owners, connections and the lines that define it', () => {
    const html = elementHtml(model, 's')!;
    assert.match(html, /<h2>.*&#60;img/);
    assert.match(html, /desc &#38; &#60;b&#62;bold/);
    assert.match(html, /<dt>Technology<\/dt><dd>&#60;i&#62;Go/);
    assert.match(html, /<dt>Team<\/dt><dd><button class="link" data-select="[^"]*p"/);
    assert.match(html, /<h3>Contains<\/h3>/);
    assert.match(html, /<h3>Connects to<\/h3>[\s\S]*a &#60;b&#62;label/);
    assert.match(html, /<h3>Used by<\/h3>[\s\S]*back/);
    assert.match(html, /asynchronously/);
    assert.match(html, /<pre class="source">system s /);
    assert.match(html, /workspace\.topo:\d+/);
  });

  it('says nothing for a path that does not exist', () => {
    assert.equal(elementHtml(model, 'nowhere'), undefined);
  });

  it('cuts a long definition short', () => {
    const body = Array.from({ length: 30 }, (_, i) => `  container c${i}`).join('\n');
    assert.match(elementHtml(load(`system big {\n${body}\n}\n`), 'big')!, /… \d+ more lines/);
  });

  it('lists the flows an element takes part in', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-ui-'));
    try {
      cpSync(join(repo, 'examples'), dir, { recursive: true });
      const flows = loadWorkspace(join(dir, 'banking'));
      const withFlow = [...flows.elements.values()].find((e) => flows.relationships.some((r) => r.flow && r.source === e.path));
      assert.match(elementHtml(flows, withFlow!.path)!, /Appears in flows/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('lists the members of a contract', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-ui-'));
    try {
      cpSync(join(repo, 'examples'), dir, { recursive: true });
      const bank = loadWorkspace(join(dir, 'banking'));
      const api = [...bank.elements.values()].find((e) => e.contract?.members.length);
      assert.match(elementHtml(bank, api!.path)!, /<h3>Contract /);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('an API lists its endpoints the way Swagger UI does', () => {
  const api = () => {
    const model = loadWorkspace(join(repo, 'examples/acme-retail'));
    const el = [...model.elements.values()].find((e) => e.contract?.operations.some((o) => o.parameters.length && o.tags.length))!;
    return { model, el, html: elementHtml(model, el.path)! };
  };

  it('shows a row for each operation, with a coloured method, the path and the summary', () => {
    const { el, html } = api();
    assert.match(html, /<div class="endpoints">/);
    for (const o of el.contract!.operations) {
      assert.match(html, new RegExp(`<span class="verb ${o.method.toLowerCase()}">${o.method}</span><code class="path">${o.path.replace(/[{}]/g, '\\$&')}</code>`), `${o.method} ${o.path}`);
      if (o.summary) assert.ok(html.includes(o.summary.replace(/&/g, '&amp;')), `summary of ${o.operationId}`);
    }
    assert.equal(html.match(/<details class="op /g)!.length, el.contract!.operations.length);
  });

  it('opens an operation to its parameters, request body and responses', () => {
    const { el, html } = api();
    const o = el.contract!.operations.find((x) => x.parameters.length)!;
    assert.match(html, /<h5>Parameters<\/h5><table class="params">/);
    assert.ok(html.includes(`<td><code>${o.parameters[0]!.name}</code>`));
    assert.match(html, /<h5>Responses<\/h5><table class="responses">/);
    for (const x of el.contract!.operations) for (const r of x.responses) assert.match(html, new RegExp(`<span class="status s${r.status[0]}xx">${r.status}</span>`));
  });

  it('groups the operations under their tags, and shows the fields of the schemas they use', () => {
    const { html } = api();
    assert.match(html, /<h4 class="tag-name">/);
    assert.match(html, /<table class="fields">/);
  });

  it('marks a deprecated operation, and escapes everything it prints', () => {
    const { model, el } = api();
    const o = el.contract!.operations[0]!;
    o.deprecated = true;
    o.summary = '<img src=x onerror=alert(1)>';
    o.description = '<script>alert(2)</script>';
    o.parameters.push({ name: '<b>q</b>', in: 'query', type: 'string', required: true, description: '"><svg onload=1>' });
    o.responses.push({ status: '4XX', description: '<i>bad</i>' });
    const html = elementHtml(model, el.path)!;
    assert.match(html, /<details class="op [a-z]+ deprecated"/);
    assert.doesNotMatch(html, /<img src=x|<script>alert\(2\)|<b>q<|<svg onload|<i>bad/);
    assert.ok(html.includes(esc('<img src=x onerror=alert(1)>')), 'the summary is escaped, not dropped');
    assert.ok(html.includes(esc('"><svg onload=1>')), 'so is a parameter description');
  });

  it('copes with an operation that says very little', () => {
    const { model, el } = api();
    const c = el.contract!;
    const bare = { method: 'GET', path: '/bare', tags: [], deprecated: false, parameters: [], responses: [] };
    c.operations = [
      bare,
      { ...bare, method: 'POST', path: '/odd', tags: ['things'], operationId: 'oddOp', description: 'Does an odd thing', requestType: 'application/json', request: 'NoSuchSchema', parameters: [{ name: 'x', in: 'header', type: 'string', required: false }], responses: [{ status: 'default', schema: 'NoSuchSchema' }, { status: '302' }, { status: '500', description: 'Boom' }] },
      { ...bare, method: 'PUT', path: '/typed', request: 'Order' },
      { ...bare, method: 'PATCH', path: '/plain', requestType: 'text/plain' },
    ];
    const html = elementHtml(model, el.path)!;
    assert.match(html, /<h4 class="tag-name">Other<\/h4>/, 'an operation with no tag is listed under Other when others have tags');
    assert.match(html, /<h4 class="tag-name">things<\/h4>/);
    assert.match(html, /<span class="status sother">default<\/span>/);
    assert.match(html, /<span class="status s3xx">302<\/span>/);
    assert.match(html, /<span class="status s5xx">500<\/span>/);
    assert.match(html, /operationId <code>oddOp<\/code> · tags things/);
    assert.match(html, /<p>Does an odd thing<\/p>/);
    assert.doesNotMatch(html, /<table class="fields"><caption>NoSuchSchema/, 'a schema the contract does not define has no table');
    assert.match(html.slice(html.indexOf('/typed')), /<h5>Request body<\/h5><p> <code>Order<\/code><\/p><table class="fields"><caption>Order/, 'a body with a schema but no content type still shows its fields');
    const bareRow = html.slice(html.indexOf('/bare'), html.indexOf('/typed'));
    assert.match(html.slice(html.indexOf('/plain')), /<h5>Request body<\/h5><p>text\/plain<\/p>/, 'a content type with no schema still shows');
    assert.doesNotMatch(bareRow, /<h5>/, 'a bare operation has no parameters, body or responses to show');
    c.operations = [bare];
    assert.doesNotMatch(elementHtml(model, el.path)!, /tag-name/, 'with no tags at all there are no group headings');
  });

  it('keeps the plain list for a contract that has no operations', () => {
    const model = loadWorkspace(join(repo, 'examples/acme-retail'));
    const events = [...model.elements.values()].find((e) => e.contract?.members.length && !e.contract.operations.length)!;
    const html = elementHtml(model, events.path)!;
    assert.match(html, /<h3>Contract /);
    assert.doesNotMatch(html, /class="endpoints"/);
  });
});

describe('details that only some elements have', () => {
  it('shows criticality, workspace, agreements and unknown owners without breaking', () => {
    const model = load(hostile);
    const s = model.elements.get('s')!;
    s.properties.criticality = ['high', 'medium'];
    s.workspace = 'platform';
    s.owner = 'ghost';
    s.readOnly = true;
    model.relationships[0]!.properties.agreement = 'A-<1>';
    model.relationships.push({ ...model.relationships[0]!, id: 'ghost-rel', source: 's', target: 'ghost', label: undefined, async: false });
    const html = elementHtml(model, 's')!;
    assert.match(html, /<dt>Criticality<\/dt><dd>high, medium/);
    assert.match(html, /<dt>Workspace<\/dt><dd>platform/);
    assert.match(html, /<dt>Owner<\/dt><dd>ghost<\/dd>/);
    assert.match(html, /agreement A-&#60;1&#62;/);
    assert.match(html, /<li>ghost<span/);
    assert.match(html, /imported, read only/);
  });

  it('copes with a problem in a file it did not load', () => {
    const model = load(CLEAN);
    model.diagnostics.push({ severity: 'warning', code: 'odd', message: 'm', file: '/nowhere/x.topo', span: { start: 0, end: 1 } });
    assert.match(problemsHtml(model), /<code>odd<\/code>/);
  });
});

describe('the overview and the problems', () => {
  it('counts what is in the workspace', () => {
    const html = overviewHtml(load(hostile));
    assert.match(html, /&#60;script&#62;alert/);
    assert.match(html, /<th scope="row">system<\/th><td>2<\/td>/);
    assert.match(html, /2 connections/);
  });

  it('falls back to the workspace name, then to a plain word', () => {
    assert.match(overviewHtml(load('workspace named\nsystem s\n')), /<h2>named<\/h2>/);
    assert.match(overviewHtml(load('system s\n')), /<h2>Workspace<\/h2>/);
  });

  it('says when it is clean', () => {
    assert.match(problemsHtml(load(CLEAN)), /No problems/);
  });

  it('lists each problem with its line, escaped', () => {
    const html = problemsHtml(load('system s {\n  owner "<b>x</b>"\n}\nsystem "<i>t</i>" -> s\n'));
    assert.match(html, /class="problems"/);
    assert.match(html, /<code>[a-z-]+<\/code>/);
    assert.match(html, /workspace\.topo:\d+/);
    assert.doesNotMatch(html, /<b>x/);
  });

  it('shows the count of problems on the tab', () => {
    assert.match(panelHtml(load('system s {\n  owner nobody\n}\n'), false), /id="problem-count" class="count">[1-9]/);
    assert.match(panelHtml(load(CLEAN), false), /id="problem-count" class="count">0</);
  });
});

describe('guidance in the Edit tab', () => {
  const page = panelHtml(load(CLEAN), false);
  const forms = formsHtml() + diagramFormHtml() + ruleFormHtml() + decisionFormHtml();

  it('opens with the steps of editing, in order, before any form', () => {
    const guide = /<details id="edit-guide" open>[\s\S]*?<\/details>/.exec(page)?.[0] ?? '';
    assert.ok(guide, 'there is a guide');
    const steps = [...guide.matchAll(/<li>([\s\S]*?)<\/li>/g)].map((m) => m[1]!);
    assert.equal(steps.length, 4);
    assert.match(steps[0]!, /Choose/);
    assert.match(steps[1]!, /form/);
    assert.match(steps[2]!, /Add to changes/);
    assert.match(steps[3]!, /Changes[\s\S]*Save to files/);
    assert.ok(page.indexOf('id="edit-guide"') < page.indexOf('data-form="addView"'), 'before the forms');
  });

  it('says what to do before anything is chosen, and that a diagram needs no choice', () => {
    assert.match(page, /id="edit-target"[^>]*>Nothing is chosen yet\./);
    assert.match(page, /You can add a diagram below without choosing anything/);
  });

  it('introduces every form in a sentence, so nobody has to guess what it does', () => {
    const cards = [...forms.matchAll(/<form data-form="(\w+)">([\s\S]*?)<\/form>/g)];
    assert.equal(cards.length, 10);
    for (const [, name, body] of cards) assert.match(body!, /<\/summary><p class="hint">[^<]{30,}<\/p>/, `${name} has no introduction`);
  });

  it('has a form for a rule and one for a decision, shown without choosing anything', () => {
    assert.ok(page.includes(arrangeHtml()), 'the Edit tab explains moving boxes and has the Auto-arrange button');
    assert.match(arrangeHtml(), /Drag a box[\s\S]*Click a line to bend it[\s\S]*Drag the text of a line[\s\S]*Shift with an arrow key[\s\S]*topo\.layout\.json[\s\S]*id="tidy-line" disabled[^>]*>Put this line back to automatic<[\s\S]*id="tidy"[^>]*>Auto-arrange this diagram</);
    assert.ok(page.indexOf('data-form="addRule"') < page.indexOf('<div id="forms" hidden>'));
    assert.ok(page.indexOf('data-form="addDecision"') < page.indexOf('<div id="forms" hidden>'));
    const rule = ruleFormHtml();
    assert.match(rule, /<option selected>deny relationship<\/option><option>require element<\/option>/);
    assert.match(rule, /name="where"[^>]*required[^>]*placeholder="target\.kind == datastore"/);
    assert.match(rule, /name="when"[^>]*placeholder="lifecycle == production"/);
    assert.match(rule, /<option selected>error<\/option><option>warning<\/option><option>info<\/option>/);
    assert.match(rule, /Letters, digits, - and _/);
    assert.match(rule, /exists, and, or, not, in/);
    const decision = decisionFormHtml();
    assert.match(decision, /name="path"[^>]*required[^>]*placeholder="\.\/docs\/adr\/0001-use-queues\.md"/);
    assert.match(decision, /name="affects"[^>]*list="all-paths"/);
    assert.match(decision, /create the file first|Create the file/i);
  });

  it('explains the identifier fields and gives each an example to follow', () => {
    for (const name of ['rename', 'addElement', 'addView']) {
      const body = new RegExp(`<form data-form="${name}">[\\s\\S]*?</form>`).exec(forms)![0];
      assert.match(body, /Letters, digits, - and _/, `${name} explains identifiers`);
      assert.match(body, /<input name="(id|newId)"[^>]*placeholder="[a-z][a-z0-9-]*"/, `${name} has an example`);
    }
    assert.match(forms, /name="target"[^>]*placeholder="[^"]+"/);
    assert.match(forms, /name="label"[^>]*placeholder="[^"]+"/);
  });

  it('suggests what to do with each kind of thing, and has an answer for a kind it does not know', () => {
    assert.match(editHint('system'), /container/);
    assert.match(editHint('person'), /connect/i);
    assert.match(editHint('container'), /component/);
    assert.match(editHint('team'), /owns|owner/i);
    for (const kind of ELEMENT_KINDS) assert.ok(editHint(kind).length > 20, kind);
    assert.match(editHint('made-up-kind'), /Pick a form below/);
  });

  it('tells the page which kind was chosen and what to do with it', () => {
    assert.match(JS, /d\.hint/);
    assert.match(JS, /d\.kind/);
    assert.match(JS, /id="edit-hint"|edit-hint/);
    assert.match(page, /id="edit-hint"/);
  });
});

describe('the edit forms', () => {
  const html = formsHtml();

  it('has one form for each kind of change', () => {
    for (const name of ['setTitle', 'rename', 'addElement', 'addRelationship', 'setProperty', 'removeProperty', 'removeElement']) {
      assert.match(html, new RegExp(`data-form="${name}"`), name);
    }
  });

  it('keeps the form that adds a diagram out of the ones that wait for a choice, so it is always there', () => {
    assert.doesNotMatch(html, /data-form="addView"/);
    assert.match(diagramFormHtml(), /data-form="addView"/);
    assert.match(diagramFormHtml(), /<option selected>container<\/option>/);
    const page = panelHtml(load(CLEAN), false);
    assert.ok(page.indexOf('data-form="addView"') < page.indexOf('<div id="forms" hidden>'), 'before the hidden forms, not inside them');
  });

  it('offers kinds, lifecycles and visibilities as choices', () => {
    assert.match(html, /<option selected>container<\/option>/);
    assert.match(datalists(load(hostile)), /<datalist id="hints-lifecycle"><option>experimental<\/option>/);
    assert.match(datalists(load(hostile)), /<datalist id="hints-visibility"><option>public<\/option><option>partner<\/option>/);
    assert.doesNotMatch(html, /<option>workspace<\/option>/);
  });

  it('offers every element and every team as a pick-list', () => {
    const lists = datalists(load(hostile));
    assert.match(lists, /<datalist id="all-paths">[\s\S]*value="s\.c"/);
    assert.match(lists, /<datalist id="owners"><option value="[^"]*p">/);
  });
});

describe('the styles', () => {
  it('give the selected item and the tabs a look', () => {
    assert.match(CSS, /\.item\.selected/);
    assert.match(CSS, /\[aria-selected=true\]/);
  });
});

describe('the explorer and details, after the review', () => {
  const model = load(hostile);

  it('starts with only the top level open and gives every fold-out a button', () => {
    const html = explorerHtml(model);
    assert.match(html, /<details open><summary><button class="chevron" data-toggle aria-expanded="true"/);
    assert.match(html, /<details><summary><button class="chevron" data-toggle aria-expanded="false"/);
    assert.match(html, /id="expand-all"/);
    assert.match(html, /id="filter-count"[^>]*aria-live="polite"/);
  });

  it('names the kind in full on each badge', () => {
    assert.match(explorerHtml(model), /title="container">container<\/span>/);
  });

  it('marks what no view draws, in the list and in the details', () => {
    const drawn = new Set(['s']);
    const list = explorerHtml(model, drawn);
    assert.match(list, /<button class="item" data-select="s">/);
    assert.match(list, /<button class="item undrawn" title="Not drawn in any view" data-select="t">/);
    assert.match(panelHtml(model, false, drawn), /item undrawn/);
    assert.match(list, /Grey italics: no view draws this on its own/);
  });

  it('says why there is nothing to show, in words that fit the kind of thing', () => {
    const none = new Set<string>();
    const why = (source: string, path: string) => elementHtml(load(source), path, none)!;
    assert.match(why(CLEAN, 'e'), /There is no box for this\. Organisations, domains and teams/);
    assert.doesNotMatch(why(CLEAN, 'e'), /data-reveal/);
    assert.match(why(CLEAN, 's'), /No view includes it\. Add it to a view/);
    assert.match(why(CLEAN, 'e'), /data-edit/);
  });

  it('has a reason for every kind of thing in a big example', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-ui-'));
    try {
      cpSync(join(repo, 'examples'), dir, { recursive: true });
      const bank = loadWorkspace(join(dir, 'banking'));
      const said = new Set<string>();
      for (const e of bank.elements.values()) {
        const reason = /<p class="why">There is no box for this\. ([^<]*)<\/p>/.exec(elementHtml(bank, e.path, new Set())!)?.[1];
        assert.ok(reason, `${e.path} says why it has no box`);
        said.add(reason);
      }
      for (const start of ['Organisations, domains', 'Contracts (APIs', 'Deployments are', 'Flows have', 'Rules and decisions']) assert.ok([...said].some((r) => r.startsWith(start)), start);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('falls back to the box that holds it, and offers to show that', () => {
    const drawn = new Set(['s']);
    const html = elementHtml(model, 's.c', drawn)!;
    assert.match(html, /<button data-reveal data-target="s">Show on diagram<\/button>/);
    assert.match(html, /It has no box of its own\. It is part of <button class="link" data-select="s">/);
    const own = elementHtml(model, 's', drawn)!;
    assert.match(own, /data-reveal data-target="s"/);
    assert.doesNotMatch(own, /no box of its own|There is no box/);
  });

  it('finds the nearest drawn box, or none', () => {
    assert.equal(anchorOf(model, 's.c', new Set(['s'])), 's');
    assert.equal(anchorOf(model, 's.c', new Set(['s.c', 's'])), 's.c');
    assert.equal(anchorOf(model, 's.c', new Set()), undefined);
    assert.equal(anchorOf(model, 'nowhere', new Set(['s'])), undefined);
  });

  it('explains why something is read only', () => {
    const imported = load(hostile);
    imported.elements.get('s')!.readOnly = true;
    assert.match(elementHtml(imported, 's')!, /Imported from another workspace, so it is read only here/);
    assert.doesNotMatch(elementHtml(load(hostile), 's')!, /Imported from another workspace/);
  });

  it('explains disabled buttons with a line of text, not only a grey button', () => {
    const page = panelHtml(model, false);
    assert.match(page, /id="bar-hint"[^>]*>Nothing to save yet/);
    assert.match(page, /id="forms" hidden/);
    assert.match(page, /Nothing is chosen yet/);
    assert.match(CSS, /\[hidden\]\{display:none!important\}/);
    assert.match(CSS, /#explorer\{order:-1;flex:none/);
  });

  it('offers to show an element on the diagram and to edit it, unless it is read only', () => {
    assert.match(elementHtml(model, 's')!, /data-reveal data-target="s">Show on diagram<\/button><button data-edit>Edit this/);
    const imported = load(hostile);
    imported.elements.get('s')!.readOnly = true;
    const html = elementHtml(imported, 's')!;
    assert.match(html, /data-reveal/);
    assert.doesNotMatch(html, /data-edit/);
  });

  it('lets a problem jump to the element it is about', () => {
    const html = problemsHtml(load('system s {\n  owner nobody\n}\n'));
    assert.match(html, /<button class="link" data-select="s">Show s<\/button>/);
  });

  it('points a problem at the innermost element that holds it', () => {
    const html = problemsHtml(load('system s {\n  container c {\n    owner nobody\n  }\n}\n'));
    assert.match(html, /data-select="s\.c">Show c</);
    assert.match(html, /unresolved-reference[\s\S]*data-select="s\.c">Show c/);
  });

  it('lists a problem that belongs to no element without a jump button', () => {
    const m = load(CLEAN);
    m.diagnostics.push({ severity: 'warning', code: 'odd', message: 'm', file: m.files[0]!.file.path, span: { start: m.files[0]!.file.text.length + 5, end: m.files[0]!.file.text.length + 6 } });
    assert.doesNotMatch(problemsHtml(m), /Show /);
  });

  it('folds out only the first form, and labels the forms in plain words', () => {
    const forms = formsHtml();
    assert.equal(forms.match(/<details class="card" open>/g)!.length, 1);
    assert.match(forms, /Add a connection/);
    assert.match(forms, /Delete this element/);
    assert.match(forms, /New identifier/);
  });

  it('has a banner, a tab list that can be driven by keys, and a bar that stays visible', () => {
    const page = panelHtml(model, false);
    assert.match(page, /id="banner" role="status" hidden/);
    assert.match(page, /role="tablist" id="tabs"/);
    assert.match(page, /id="t-edit"[^>]*tabindex="-1"/);
    assert.match(page, /id="p-edit"[^>]*tabindex="0"/);
    assert.match(page, /id="bar"[\s\S]*id="save"/);
    assert.match(page, /Undo last save<\/button> <button id="redo" disabled>Redo/);
  });

  it('has colours that work in both themes and a layout for small windows', () => {
    assert.match(CSS, /:root\[data-theme=dark\]\{--ok:#6fcf97;--bad:#ff8a80/);
    assert.match(CSS, /@media \(max-width:1100px\)[^}]*#explorer\{display:none/);
    assert.match(CSS, /@media \(max-width:700px\)\{#inspector\{width:auto/);
    assert.match(CSS, /#explorer \.chevron\{appearance:none[^}]*border:0/, 'the arrow button must not look like a default button');
    assert.doesNotMatch(CSS, /content:'\\/, 'the arrow is drawn with borders, not a font glyph');
  });
});

type Fake = Record<string, any>;

/** A stand-in for the browser: just enough to run the page script and watch what it does. */
function browser(responses: Record<string, unknown>, options: { session?: Record<string, string>; lists?: Record<string, Fake[]>; fail?: boolean; search?: string; views?: number; svg?: unknown; under?: unknown } = {}) {
  const elements = new Map<string, Fake>();
  const make = (): Fake => {
    const listeners = new Map<string, (e: any) => unknown>();
    const attributes: Record<string, string> = {};
    const classes = new Set<string>();
    return {
      textContent: '', hidden: false, disabled: false, dataset: {}, className: '', value: '', content: 'tok', listeners, attributes, classes, open: false,
      classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), toggle: (c: string) => (classes.has(c) ? (classes.delete(c), false) : (classes.add(c), true)), contains: (c: string) => classes.has(c) },
      setAttribute: (k: string, v: string) => { attributes[k] = v; if (k === 'class') String(v).split(' ').forEach((c) => classes.add(c)); }, getAttribute: (k: string) => attributes[k] ?? '', addEventListener: (t: string, fn: (e: any) => unknown) => listeners.set(t, fn),
      kids: [] as Fake[], append(...k: Fake[]) { this.kids.push(...k); }, remove() { this.gone = true; }, closest(sel: string) { const last = sel.split(' ').at(-1)!.split('.').filter(Boolean); return last.every((c) => classes.has(c)) ? this : this.near?.[sel] ?? null; }, after(el: Fake) { (this.placed ??= []).push(el); }, replaceChildren() {}, reset() {}, focus() { this.focused = true; }, querySelectorAll: () => [], querySelector: () => null,
    };
  };
  const byId = (id: string) => {
    if (!elements.has(id)) {
      const el = make();
      el.id = id;
      if (id.startsWith('t-')) el.attributes['aria-controls'] = `p-${id.slice(2)}`;
      elements.set(id, el);
    }
    return elements.get(id)!;
  };
  const handlers = new Map<string, (e: any) => unknown>();
  const windowHandlers = new Map<string, (e: any) => unknown>();
  const calls: { url: string; init?: { body?: string; headers?: Record<string, string> } }[] = [];
  const reloads: number[] = [];
  const revealed: string[] = [];
  const timers: (() => unknown)[] = [];
  const nudges: (() => unknown)[] = [];
  const session = new Map(Object.entries(options.session ?? {}));
  const lists = options.lists ?? {};
  const document = {
    hidden: false, getElementById: byId, createElement: make, createElementNS: (_: string, tag: string) => Object.assign(make(), { tag }),
    querySelector: (selector: string) => (selector.includes('svg[data-view]') ? options.svg ?? null : { content: 'tok' }),
    elementFromPoint: () => options.under ?? null,
    querySelectorAll: (selector: string) => (selector.includes('role=tab') ? ['details', 'edit', 'changes', 'problems'].map((n) => byId(`t-${n}`)) : lists[selector] ?? []),
    addEventListener: (type: string, fn: (e: any) => unknown) => handlers.set(type, fn),
  };
  const windowObject: Record<string, any> = { topologue: { views: () => options.views ?? 9, reveal: (p: string) => (revealed.push(p), p !== 'nowhere'), show: (n: number) => revealed.push(`view ${n}`), current: () => 2, saveBoxes: () => ({ 2: [10, 20, 300, 200] }), restoreBoxes: (b: unknown) => revealed.push(`boxes ${JSON.stringify(b)}`) }, addEventListener: (t: string, fn: (e: any) => unknown) => windowHandlers.set(t, fn) };
  const context = {
    document,
    window: windowObject,
    location: { reload: () => reloads.push(1), search: options.search ?? '' },
    sessionStorage: { getItem: (k: string) => session.get(k) ?? null, setItem: (k: string, v: string) => session.set(k, v), removeItem: (k: string) => session.delete(k) },
    setTimeout: (fn: () => unknown, ms: number) => (ms === 400 ? timers.push(fn) : ms === 700 ? nudges.push(fn) : 0), clearTimeout: () => undefined, setInterval: (fn: () => unknown) => (intervals.push(fn), 0),
    FormData: class { constructor(private form: { values: Record<string, string> }) {} entries() { return Object.entries(this.form.values); } },
    fetch: async (url: string, init?: { body?: string }) => {
      calls.push({ url, init });
      if (options.fail) throw new Error('offline');
      const answer = responses[url.split('?')[0]!] as { ok?: boolean; json: unknown } | undefined;
      return { ok: answer?.ok ?? true, json: async () => answer?.json };
    },
  };
  const intervals: (() => unknown)[] = [];
  runInNewContext(JS, context);
  const form = (name: string, values: Record<string, string>, extra: Record<string, unknown> = {}) => {
    const f = { dataset: { form: name }, values, elements: { async: { checked: false } }, reset() {}, ...extra };
    return { target: { closest: () => f }, preventDefault() {} };
  };
  const click = (match: Record<string, unknown>) => handlers.get('click')!({ target: { closest: (sel: string) => (Object.hasOwn(match, sel) ? match[sel] : null) }, preventDefault() {} });
  const select = (path: string) => click({ '[data-select]': { dataset: { select: path } } });
  return { window: windowObject, byId, handlers, windowHandlers, calls, reloads, revealed, form, timers, nudges, session, intervals, click, select };
}

const tick = () => new Promise((done) => setImmediate(done));
const element = { json: { html: '<p>Hello</p>', anchor: 'shop.web', readOnly: false, kind: 'container', hint: 'Add components inside it.', title: 'Shop', description: 'Sells' } };

/** Stand-ins for a diagram and its boxes, enough for the page script to measure and move them. A box is drawn 100 across and 200 down; the diagram starts at 32 and 80. */
const diagram = (view = 'main', origin = '32 80', usable = true, parts: { nodes?: unknown[]; edges?: unknown[] } = {}) => ({ querySelectorAll: (sel: string) => (sel === '.node' ? parts.nodes ?? [] : sel === '.edge' ? parts.edges ?? [] : []), dataset: { view, origin }, getScreenCTM: () => (usable ? { inverse: () => ({}) } : null), createSVGPoint: () => ({ x: 0, y: 0, matrixTransform() { return { x: this.x, y: this.y }; } }) });
const box = (path: string, svg: unknown, over: { badge?: boolean; selected?: boolean; at?: number[] } = {}) => {
  const attrs: Record<string, string> = {};
  const classes = new Set<string>(over.selected ? ['selected'] : []);
  const rect = { getAttribute: (k: string) => ({ x: String(over.at?.[0] ?? 100), y: String(over.at?.[1] ?? 200), width: '200', height: '72' })[k] };
  const self: any = { dataset: { path, id: path }, ownerSVGElement: svg, attrs, classes, closest: (sel: string) => (sel === '.node' ? self : sel === '.badge' && over.badge ? {} : null), querySelector: () => rect,
    setAttribute: (k: string, v: string) => { attrs[k] = v; }, removeAttribute: (k: string) => { delete attrs[k]; }, classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) } };
  return self;
};
const pointer = (target: unknown, x: number, y: number, extra: Record<string, unknown> = {}) => ({ target, clientX: x, clientY: y, button: 0, pointerType: 'mouse', pointerId: 1, stopPropagation() {}, ...extra });
const body = (call: { init?: { body?: string } }) => JSON.parse(call.init!.body!) as Record<string, any>;

/** A connector as the page draws it: a line (and the wide invisible one over it), and its text. */
const connector = (key: string, svg: any, over: { via?: number[][]; label?: number[]; d?: string } = {}) => {
  const attr = (a: Record<string, string>) => ({ a, getAttribute: (k: string) => a[k], setAttribute: (k: string, v: string | number) => { a[k] = String(v); } });
  const hit = attr({ d: over.d ?? 'M 0 0 L 100 0' }), line = attr({ d: over.d ?? 'M 0 0 L 100 0' }), text = attr({ x: '50', y: '-6' });
  const classes = new Set<string>();
  const self: any = { dataset: { key, ...(over.via ? { via: JSON.stringify(over.via) } : {}), ...(over.label ? { label: JSON.stringify(over.label) } : {}) }, ownerSVGElement: svg, classes,
    classList: { add: (c: string) => classes.add(c), remove: (c: string) => classes.delete(c), contains: (c: string) => classes.has(c) },
    querySelector: (sel: string) => (sel === 'path' ? line : sel === '.label' ? text : sel === 'title' ? { textContent: 'Customer to Shop: uses' } : null), querySelectorAll: () => [hit, line], hit, line, text, closest: (sel: string) => (sel === '.edge' ? self : null) };
  const pick = (target: any, extra: Record<string, unknown>) => Object.assign(target, { closest: (sel: string) => (sel === '.edge' ? self : Object.hasOwn(extra, sel) ? extra[sel] : null) });
  pick(hit, {}); pick(line, {}); pick(text, { '.edge .label': text });
  return self;
};
const world = (route: { edges?: { points: number[][]; x: number; y: number }[] } = {}) => {
  const parts: { nodes: unknown[]; edges: any[] } = { nodes: [], edges: [] };
  const svg: any = diagram('main', '32 80', true, parts);
  svg.handles = null;
  svg.append = (g: any) => { svg.handles = g; g.kids.forEach((k: any) => { k.ownerSVGElement = svg; }); };
  svg.querySelector = (sel: string) => (sel === '.handles' ? svg.handles : null);
  const edge = connector('p->shop', svg, { via: [[300, 250]], label: [10, 20] });
  const plain = connector('shop->db', svg);
  parts.edges.push(edge, plain);
  const page = browser({ '/api/layout': { json: { ok: true } }, '/api/layout-preview': { json: { origin: { x: 32, y: 80 }, edges: route.edges ?? [{ points: [[1, 2], [3, 2], [3, 4], [5, 4]], x: 9, y: 8 }, { points: [[10, 20], [30, 40]], x: 11, y: 12 }] } } }, { lists: { '.edge': parts.edges }, svg });
  const handle = (kind: string, k: number) => svg.handles.kids.find((h: any) => h.dataset.kind === kind && h.dataset.k === String(k));
  return { svg, edge, plain, page, handle };
};
const press = (page: ReturnType<typeof browser>, target: unknown, x: number, y: number) => page.handlers.get('pointerdown')!(pointer(target, x, y));
const slide = (page: ReturnType<typeof browser>, target: unknown, x: number, y: number) => page.handlers.get('pointermove')!(pointer(target, x, y));
const lift = (page: ReturnType<typeof browser>, target: unknown, x: number, y: number) => page.handlers.get('pointerup')!(pointer(target, x, y));

describe('lines follow while a box is dragged, and are drawn by the server the way they are saved', () => {
  it('asks for the lines on every move and draws what comes back, so nothing jumps when the box is let go', async () => {
    const g = box('shop', diagram('main', '32 80', true, { nodes: [], edges: [] }));
    const { svg, edge, plain, page } = world();
    g.ownerSVGElement = svg;
    press(page, g, 10, 10);
    slide(page, g, 50, 30);
    await tick();
    const ask = page.calls.find((c) => c.url === '/api/layout-preview')!;
    assert.deepEqual(body(ask), { view: 'main', moves: { shop: { x: 112, y: 144 } } });
    assert.equal(edge.line.a.d, 'M 1 2 L 3 2 L 3 4 L 5 4');
    assert.equal(edge.hit.a.d, 'M 1 2 L 3 2 L 3 4 L 5 4', 'the wide invisible line moves with it');
    assert.deepEqual([edge.text.a.x, edge.text.a.y], ['9', '8']);
    assert.equal(plain.line.a.d, 'M 10 20 L 30 40');
    lift(page, g, 50, 30);
    await tick();
    assert.equal(page.reloads.length, 1);
  });

  it('asks again only with the newest place when moves come faster than answers', async () => {
    const g = box('shop', diagram());
    const { svg, page } = world();
    g.ownerSVGElement = svg;
    press(page, g, 0, 0);
    slide(page, g, 40, 0);
    slide(page, g, 80, 0);
    slide(page, g, 120, 0);
    await tick();
    await tick();
    const asked = page.calls.filter((c) => c.url === '/api/layout-preview').map((c) => body(c).moves.shop.x);
    assert.ok(asked.length <= 2 && asked.at(-1) === 192, `asked for ${asked}`);
  });

  it('puts the lines back where they were when the move is refused', async () => {
    const g = box('shop', diagram());
    const { svg, edge, page } = world();
    g.ownerSVGElement = svg;
    const refused = browser({ '/api/layout': { ok: false, json: { error: 'No.' } }, '/api/layout-preview': { json: { edges: [{ points: [[1, 2], [3, 4]], x: 9, y: 8 }] } } }, { lists: { '.edge': [edge] }, svg });
    press(refused, g, 0, 0);
    slide(refused, g, 40, 0);
    await tick();
    assert.equal(edge.line.a.d, 'M 1 2 L 3 4');
    lift(refused, g, 40, 0);
    await tick();
    assert.equal(edge.line.a.d, 'M 0 0 L 100 0');
    assert.deepEqual([edge.text.a.x, edge.text.a.y], ['50', '-6']);
    assert.equal(refused.byId('toast').textContent, 'No.');
    assert.ok(page);
  });
});

describe('choosing a line, bending it and moving its text', () => {
  it('chooses a line when it is clicked, and shows a dot on each bend and a faint dot between', () => {
    const { edge, page, svg, handle } = world();
    page.byId('tidy-line').disabled = true;
    press(page, edge.hit, 5, 5);
    lift(page, edge.hit, 5, 5);
    assert.ok(edge.classes.has('selected'));
    assert.equal(page.byId('tidy-line').disabled, false);
    assert.match(page.byId('line-target').textContent, /^Chosen line: Customer to Shop: uses\. Drag a dot to bend it/);
    assert.equal(svg.handles.kids.length, 3, 'two faint dots round one bend, and the bend');
    assert.deepEqual([handle('bend', 0).attributes.cx, handle('bend', 0).attributes.cy], [332, 330], 'a bend is drawn where it was put, measured from where the diagram starts');
    assert.match(handle('bend', 0).attributes['aria-label'], /^Bend 1\./);
    assert.match(handle('add', 1).attributes['aria-label'], /^Add a bend here/);
    const other = svg.querySelectorAll('.edge')[1];
    press(page, other.hit, 5, 5);
    lift(page, other.hit, 5, 5);
    assert.ok(!edge.classes.has('selected'), 'only one line is chosen');
    assert.equal(svg.handles.kids.length, 1, 'a line with no bends has one faint dot');
  });

  it('moves a bend by dragging its dot, shows the line following, and keeps it on a grid', async () => {
    const { edge, page, handle } = world();
    press(page, edge.line, 5, 5);
    lift(page, edge.line, 5, 5);
    const dot = handle('bend', 0);
    press(page, dot, 332, 330);
    slide(page, dot, 432, 382);
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout-preview')!), { view: 'main', routes: { 'p->shop': { via: [[400, 304]], label: [10, 20] } } });
    assert.equal(dot.attributes.cx, 432, 'the dot is under the pointer');
    lift(page, dot, 432, 382);
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!), { view: 'main', routes: { 'p->shop': { via: [[400, 304]], label: [10, 20] } } });
    assert.equal(page.session.get('topologue-banner'), 'Bent the line. Undo puts it back.');
    assert.deepEqual(JSON.parse(page.session.get('topologue-line')!), ['main', 'p->shop'], 'the line is still chosen after the page redraws');
    assert.equal(page.reloads.length, 1);
  });

  it('adds a bend by dragging a faint dot, in the place along the line where it was', async () => {
    const { plain, page, handle } = world();
    press(page, plain.line, 5, 5);
    lift(page, plain.line, 5, 5);
    const dot = handle('add', 0);
    press(page, dot, 50, 0);
    slide(page, dot, 220, 140);
    lift(page, dot, 220, 140);
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!), { view: 'main', routes: { 'shop->db': { via: [[192, 64]] } } });
  });

  it('does nothing when a dot is only clicked', async () => {
    const { edge, page, handle } = world();
    press(page, edge.line, 5, 5);
    lift(page, edge.line, 5, 5);
    press(page, handle('bend', 0), 0, 0);
    lift(page, handle('bend', 0), 1, 1);
    await tick();
    assert.equal(page.calls.some((c) => c.url === '/api/layout'), false);
  });

  it('takes a bend away on a double-click or Delete, and keeps the text it had', async () => {
    const { edge, page, handle } = world();
    press(page, edge.line, 5, 5);
    lift(page, edge.line, 5, 5);
    let prevented = 0;
    page.handlers.get('dblclick')!({ target: handle('add', 0), preventDefault: () => prevented++ });
    page.handlers.get('dblclick')!({ target: handle('bend', 0), preventDefault: () => prevented++ });
    await tick();
    assert.equal(prevented, 1, 'only a bend can be double-clicked away');
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!), { view: 'main', routes: { 'p->shop': { label: [10, 20] } } });
    const keyed = world();
    press(keyed.page, keyed.edge.line, 5, 5);
    lift(keyed.page, keyed.edge.line, 5, 5);
    const key = (target: unknown, k: string, extra: Record<string, unknown> = {}) => { const e = { target, key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra }; keyed.page.handlers.get('keydown')!(e); return e; };
    assert.equal(key(keyed.handle('add', 0), 'Delete').prevented, false, 'a faint dot has nothing to take away');
    assert.equal(key(keyed.handle('bend', 0), 'Backspace').prevented, true);
    await tick();
    assert.equal(keyed.page.calls.filter((c) => c.url === '/api/layout').length, 1);
    assert.equal(key(keyed.handle('bend', 0), 'Delete', { altKey: true }).prevented, false);
  });

  it('moves a dot from the keyboard, 16 at a time, and keeps it after a pause', async () => {
    const { edge, page, handle } = world();
    press(page, edge.line, 5, 5);
    lift(page, edge.line, 5, 5);
    const dot = handle('bend', 0);
    const key = (target: unknown, k: string) => { const e = { target, key: k, shiftKey: true, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {}, stopPropagation() {} }; page.handlers.get('keydown')!(e); };
    key(dot, 'ArrowRight');
    key(dot, 'ArrowDown');
    key(dot, 'x');
    await tick();
    assert.deepEqual(body(page.calls.filter((c) => c.url === '/api/layout-preview').at(-1)!).routes, { 'p->shop': { via: [[320, 264]], label: [10, 20] } });
    assert.equal(page.calls.some((c) => c.url === '/api/layout'), false);
    page.nudges.at(-1)!();
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!).routes, { 'p->shop': { via: [[320, 264]], label: [10, 20] } });
  });

  it('moves the text of a line by dragging it, and keeps the bends', async () => {
    const { edge, page } = world();
    press(page, edge.text, 50, -6);
    slide(page, edge.text, 90, 24);
    assert.deepEqual([edge.text.a.x, edge.text.a.y], ['90', '24'], 'the text follows the pointer');
    lift(page, edge.text, 90, 24);
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!), { view: 'main', routes: { 'p->shop': { via: [[300, 250]], label: [56, -56] } } });
    assert.equal(page.session.get('topologue-banner'), 'Moved the text. Undo puts it back.');
    const click = world();
    press(click.page, click.plain.text, 50, -6);
    lift(click.page, click.plain.text, 51, -6);
    assert.ok(click.plain.classes.has('selected'), 'a click on the text chooses the line');
  });

  it('leaves the text where the author put it while the lines are redrawn', async () => {
    const { edge, page, handle } = world();
    press(page, edge.text, 50, -6);
    slide(page, edge.text, 90, 24);
    lift(page, edge.text, 90, 24);
    await tick();
    const dot = handle('bend', 0);
    press(page, dot, 0, 0);
    slide(page, dot, 40, 40);
    await tick();
    assert.deepEqual([edge.text.a.x, edge.text.a.y], ['90', '24']);
  });

  it('puts one line back to automatic, and clears the choice with Escape', async () => {
    const { edge, page, svg } = world();
    press(page, edge.line, 5, 5);
    lift(page, edge.line, 5, 5);
    page.byId('tidy-line').onclick();
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!), { view: 'main', routes: { 'p->shop': null } });
    assert.equal(page.session.get('topologue-banner'), 'Put the line back to automatic. Undo puts it back.');
    const again = world();
    again.page.byId('tidy-line').onclick();
    assert.equal(again.page.calls.length, 0, 'with no line chosen the button does nothing');
    press(again.page, again.edge.line, 5, 5);
    lift(again.page, again.edge.line, 5, 5);
    again.page.handlers.get('keydown')!({ target: again.edge.line, key: 'Escape', altKey: false, ctrlKey: false, metaKey: false });
    assert.ok(!again.edge.classes.has('selected'));
    assert.equal(again.svg.handles.gone, true);
    assert.equal(again.page.byId('tidy-line').disabled, true);
    assert.equal(again.page.byId('line-target').textContent, 'Click a line to bend it, or its text to move it.');
    assert.ok(svg);
  });

  it('chooses a line from the keyboard with Enter or Space', () => {
    const { edge, plain, page } = world();
    const key = (target: unknown, k: string, extra: Record<string, unknown> = {}) => { const e = { target, key: k, shiftKey: false, altKey: false, ctrlKey: false, metaKey: false, prevented: false, preventDefault() { this.prevented = true; }, stopPropagation() {}, ...extra }; page.handlers.get('keydown')!(e); return e; };
    assert.equal(key(edge.line, 'Enter').prevented, true);
    assert.ok(edge.classes.has('selected'));
    assert.equal(key(plain.line, ' ').prevented, true);
    assert.ok(plain.classes.has('selected') && !edge.classes.has('selected'));
    assert.equal(key(edge.line, 'a').prevented, false);
  });

  it('chooses the same line again after the page redraws', () => {
    const svg: any = diagram('main');
    svg.append = (g: any) => { svg.handles = g; };
    svg.querySelector = () => null;
    const edge = connector('p->shop', svg);
    const page = browser({}, { lists: { '.edge': [edge] }, session: { 'topologue-line': JSON.stringify(['main', 'p->shop']) } });
    assert.ok(edge.classes.has('selected'));
    assert.ok(page);
    const other = connector('p->shop', diagram('other'));
    browser({}, { lists: { '.edge': [other] }, session: { 'topologue-line': JSON.stringify(['main', 'p->shop']) } });
    assert.ok(!other.classes.has('selected'), 'a line of another diagram is not chosen');
    const wrong = connector('a->b', svg);
    browser({}, { lists: { '.edge': [wrong] }, session: { 'topologue-line': 'nonsense{' } });
    assert.ok(!wrong.classes.has('selected'));
  });
});

describe('dropping boxes on the page', () => {
  const saved = { '/api/layout': { json: { ok: true, version: 'v2' } } };

  it('drags a box, shows where it will land, and asks the server to keep it there when it is let go', async () => {
    const g = box('shop', diagram());
    const page = browser(saved, { under: g });
    const stopped: number[] = [];
    page.handlers.get('pointerdown')!(pointer(g, 10, 10, { stopPropagation: () => stopped.push(1) }));
    assert.equal(stopped.length, 1, 'the page does not pan while a box is dragged');
    page.handlers.get('pointermove')!(pointer(g, 12, 12));
    assert.equal(g.attrs.transform, undefined, 'a small wobble is not a drag');
    page.handlers.get('pointermove')!(pointer(g, 50, 30));
    assert.equal(g.attrs.transform, 'translate(40 20)');
    assert.ok(g.classes.has('dragging'));
    page.handlers.get('pointerup')!(pointer(g, 50, 30));
    await tick();
    assert.ok(!g.classes.has('dragging'));
    const call = page.calls.find((c) => c.url === '/api/layout')!;
    assert.deepEqual(body(call), { view: 'main', moves: { shop: { x: 112, y: 144 } } }, 'measured from where the diagram starts, on an 8 grid');
    assert.equal(call.init!.headers!['x-topologue-token'], 'tok');
    assert.equal(page.reloads.length, 1);
    assert.equal(page.session.get('topologue-banner'), 'Moved. Undo puts it back.');
  });

  it('lets a box go above or left of where it started', async () => {
    const g = box('shop', diagram());
    const page = browser(saved);
    page.handlers.get('pointerdown')!(pointer(g, 500, 500));
    page.handlers.get('pointermove')!(pointer(g, 0, 0));
    page.handlers.get('pointerup')!(pointer(g, 0, 0));
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!).moves, { shop: { x: -432, y: -376 } });
  });

  it('treats a click as a click: no move, and the box is chosen', async () => {
    const g = box('shop', diagram());
    const page = browser({ '/api/element': element }, { under: g });
    page.handlers.get('pointerdown')!(pointer(g, 10, 10));
    page.handlers.get('pointerup')!(pointer(g, 11, 10));
    await tick();
    assert.equal(page.calls.some((c) => c.url === '/api/layout'), false);
    assert.ok(page.calls.some((c) => c.url.startsWith('/api/element?path=shop')));
  });

  it('still treats a press that wobbles by as much as a drag allows as a click', async () => {
    const g = box('shop', diagram());
    const page = browser({ '/api/element': element }, { under: g });
    page.handlers.get('pointerdown')!(pointer(g, 10, 10));
    page.handlers.get('pointermove')!(pointer(g, 13, 12));
    page.handlers.get('pointerup')!(pointer(g, 13, 12));
    await tick();
    assert.equal(page.calls.some((c) => c.url === '/api/layout'), false);
    assert.ok(page.calls.some((c) => c.url.startsWith('/api/element?path=shop')), 'the box is chosen');
  });

  it('keeps the Edit tab open when a box is chosen while editing, and shows the forms for it', async () => {
    const g = box('shop', diagram());
    const page = browser({ '/api/element': element }, { under: g });
    page.byId('t-edit').onclick();
    page.handlers.get('pointerdown')!(pointer(g, 10, 10));
    page.handlers.get('pointerup')!(pointer(g, 10, 10));
    await tick();
    assert.equal(page.byId('t-edit').attributes['aria-selected'], 'true');
    assert.equal(page.byId('forms').hidden, false);
  });

  it('puts the box back and says why when the server refuses', async () => {
    const g = box('shop', diagram());
    const page = browser({ '/api/layout': { ok: false, json: { error: 'There is no shop to move.' } } });
    page.handlers.get('pointerdown')!(pointer(g, 10, 10));
    page.handlers.get('pointermove')!(pointer(g, 60, 60));
    page.handlers.get('pointerup')!(pointer(g, 60, 60));
    await tick();
    assert.equal(g.attrs.transform, undefined);
    assert.equal(page.byId('toast').textContent, 'There is no shop to move.');
    assert.equal(page.reloads.length, 0);
    const silent = browser({ '/api/layout': { json: {} } });
    const h = box('shop', diagram());
    silent.handlers.get('pointerdown')!(pointer(h, 0, 0));
    silent.handlers.get('pointermove')!(pointer(h, 40, 0));
    silent.handlers.get('pointerup')!(pointer(h, 40, 0));
    await tick();
    assert.equal(silent.byId('toast').textContent, 'That could not be changed.');
  });

  it('leaves alone what is not a box that can be dragged', () => {
    const page = browser(saved);
    const seen: number[] = [];
    const stop = { stopPropagation: () => seen.push(1) };
    page.handlers.get('pointerdown')!(pointer({ closest: () => null }, 0, 0, stop));
    page.handlers.get('pointerdown')!(pointer(box('a', diagram(), { badge: true }), 0, 0, stop));
    page.handlers.get('pointerdown')!(pointer(box('a', diagram()), 0, 0, { ...stop, button: 2 }));
    page.handlers.get('pointerdown')!(pointer(box('a', undefined), 0, 0, stop));
    page.handlers.get('pointerdown')!(pointer(box('a', { dataset: {} }), 0, 0, stop));
    page.handlers.get('pointerdown')!(pointer(box('a', diagram('main', '32 80', false)), 0, 0, stop));
    page.handlers.get('pointerdown')!(pointer(box('a', diagram()), 0, 0, { ...stop, pointerType: 'touch' }));
    assert.deepEqual(seen, [], 'every one of those still pans the page');
    page.handlers.get('pointermove')!(pointer(box('a', diagram()), 100, 100));
    page.handlers.get('pointerup')!(pointer(box('a', diagram()), 100, 100));
    assert.equal(page.calls.length, 0);
  });

  it('lets a finger drag a box once it is chosen, and the pointer need not support capture', async () => {
    const g = box('shop', diagram(), { selected: true });
    g.setPointerCapture = (id: number) => { g.captured = id; };
    const page = browser(saved);
    page.handlers.get('pointerdown')!(pointer(g, 0, 0, { pointerType: 'touch' }));
    assert.equal(g.captured, 1);
    page.handlers.get('pointermove')!(pointer(g, 24, 0));
    page.handlers.get('pointerup')!(pointer(g, 24, 0));
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!).moves, { shop: { x: 96, y: 120 } });
  });

  it('ignores a drag when the screen cannot say where the pointer is in the diagram', () => {
    const svg = diagram();
    const g = box('shop', svg);
    const page = browser(saved);
    page.handlers.get('pointerdown')!(pointer(g, 0, 0));
    svg.getScreenCTM = () => null as any;
    page.handlers.get('pointermove')!(pointer(g, 90, 90));
    assert.equal(g.attrs.transform, undefined);
  });

  it('moves a chosen box with Shift and the arrow keys, 16 at a time, and keeps it after a pause', async () => {
    const g = box('shop', diagram());
    const page = browser(saved);
    const key = (target: unknown, k: string, extra: Record<string, unknown> = {}) => { const e = { target, key: k, shiftKey: true, altKey: false, ctrlKey: false, metaKey: false, prevented: false, stopped: false, preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...extra }; page.handlers.get('keydown')!(e); return e; };
    const first = key(g, 'ArrowRight');
    assert.ok(first.prevented && first.stopped, 'the page does not pan as well');
    key(g, 'ArrowRight');
    key(g, 'ArrowDown');
    assert.equal(g.attrs.transform, 'translate(32 16)');
    assert.equal(page.calls.some((c) => c.url === '/api/layout'), false, 'nothing is saved until the keys stop');
    page.nudges.at(-1)!();
    await tick();
    assert.deepEqual(body(page.calls.find((c) => c.url === '/api/layout')!), { view: 'main', moves: { shop: { x: 104, y: 136 } } });
    assert.equal(page.reloads.length, 1);
  });

  it('keeps one box where it is before it moves the next, and ignores other keys', async () => {
    const [a, b] = [box('a', diagram()), box('b', diagram())];
    const page = browser(saved);
    const key = (target: unknown, k: string, extra: Record<string, unknown> = {}) => { const e = { target, key: k, shiftKey: true, altKey: false, ctrlKey: false, metaKey: false, preventDefault() {}, stopPropagation() {}, ...extra }; page.handlers.get('keydown')!(e); };
    key(a, 'ArrowLeft');
    key(b, 'ArrowUp');
    await tick();
    assert.deepEqual(body(page.calls[0]!).moves, { a: { x: 56, y: 120 } });
    key(a, 'a');
    key(a, 'ArrowDown', { shiftKey: false });
    key(a, 'ArrowDown', { altKey: true });
    key(a, 'ArrowDown', { ctrlKey: true });
    key(a, 'ArrowDown', { metaKey: true });
    key({ closest: () => null }, 'ArrowDown');
    key(box('c', undefined), 'ArrowDown');
    key(box('c', { dataset: {} }), 'ArrowDown');
    assert.equal(a.attrs.transform, 'translate(-16 0)', 'no other key moved anything');
    assert.equal(page.nudges.length, 2);
  });

  it('puts the diagram back to automatic placement from the Auto-arrange button', async () => {
    const svg = diagram('landscape');
    const page = browser(saved, { svg });
    await page.byId('tidy').onclick();
    assert.deepEqual(body(page.calls[0]!), { view: 'landscape', reset: true });
    assert.equal(page.reloads.length, 1);
    assert.equal(page.session.get('topologue-banner'), 'Arranged automatically. Undo puts everything back.');
  });

  it('says so when there is nothing to arrange', async () => {
    const none = browser(saved);
    await none.byId('tidy').onclick();
    assert.equal(none.byId('toast').textContent, 'There is no diagram to arrange here.');
    const placed = browser({ '/api/layout': { ok: false, json: { error: 'That diagram is already placed automatically.' } } }, { svg: diagram() });
    await placed.byId('tidy').onclick();
    assert.equal(placed.byId('toast').textContent, 'That diagram is already placed automatically.');
    const odd = browser({ '/api/layout': { json: {} } }, { svg: diagram() });
    await odd.byId('tidy').onclick();
    assert.equal(odd.byId('toast').textContent, 'Nothing to arrange.');
  });
});

describe('the page script', () => {
  it('is valid and starts without touching anything it should not', () => {
    const page = browser({});
    assert.equal(page.byId('staged-count').textContent, '0');
    assert.equal(page.byId('preview').disabled, true);
    assert.equal(page.byId('staged-empty').hidden, false);
    assert.equal(page.byId('bar-count').textContent, 'No changes yet');
    assert.equal(page.byId('banner').hidden, false, 'the stand-in starts every element visible; the real banner starts hidden in the markup');
  });

  it('shows the details of what you click, fills the title form and reveals it on the diagram', async () => {
    const page = browser({ '/api/element': element });
    await page.select('shop.web');
    await tick();
    assert.equal(page.byId('p-details').innerHTML, '<p>Hello</p>');
    assert.equal(page.byId('edit-target').textContent, 'Changing Shop (container, shop.web)');
    assert.equal(page.byId('edit-hint').textContent, 'Add components inside it.');
    assert.equal(page.byId('edit-hint').hidden, false);
    assert.equal(page.byId('in-title').value, 'Shop');
    assert.equal(page.byId('in-description').value, 'Sells');
    assert.equal(page.byId('forms').hidden, false);
    assert.deepEqual(page.revealed, ['shop.web']);
    assert.match(page.calls[0]!.url, /^\/api\/element\?path=shop\.web$/);
  });

  it('shows the details of something that is not drawn without hunting for it on the diagram', async () => {
    const page = browser({ '/api/element': { json: { ...element.json, anchor: null } } });
    await page.select('contracts.orders-api');
    assert.equal(page.byId('p-details').innerHTML, '<p>Hello</p>');
    assert.deepEqual(page.revealed, []);
    assert.equal(page.byId('toast').textContent, '', 'no scolding');
  });

  it('hides the forms for something imported and says why', async () => {
    const page = browser({ '/api/element': { json: { html: '', readOnly: true } } });
    await page.select('lib.x');
    assert.equal(page.byId('forms').hidden, true);
    assert.equal(page.byId('edit-target').textContent, 'lib.x is imported, so it is read only.');
    assert.equal(page.byId('edit-hint').hidden, true, 'no suggestion for something you cannot change');
    assert.equal(page.byId('in-title').value, '');
  });

  it('says so when the details cannot be loaded', async () => {
    const refused = browser({ '/api/element': { ok: false, json: {} } });
    await refused.select('a');
    assert.equal(refused.byId('toast').textContent, 'Could not load a.');
    const offline = browser({}, { fail: true });
    await offline.select('a');
    assert.equal(offline.byId('toast').textContent, 'Could not load a.');
  });

  it('opens the Edit tab from the details, and shows the element on the diagram again', async () => {
    const page = browser({ '/api/element': element });
    page.click({ '[data-edit]': {} });
    assert.equal(page.byId('p-edit').hidden, false);
    page.click({ '[data-reveal]': { dataset: { target: 'a' } } });
    assert.deepEqual(page.revealed, ['a']);
    page.click({ '[data-reveal]': { dataset: { target: 'nowhere' } } });
    assert.equal(page.byId('toast').textContent, 'That box is not on any view.');
    const bare = browser({});
    bare.window.topologue = undefined;
    bare.click({ '[data-reveal]': { dataset: { target: 'a' } } });
    assert.deepEqual(bare.revealed, []);
  });

  it('asks you to pick something first', () => {
    const page = browser({});
    page.handlers.get('submit')!(page.form('rename', { newId: 'x' }));
    assert.equal(page.byId('toast').textContent, 'Click a box or a list item first.');
    assert.equal(page.byId('staged-count').textContent, '0');
  });

  it('adds a rule and a decision without anything being chosen first', async () => {
    const items: Fake[] = [];
    const page = browser({});
    page.byId('staged').append = (li: Fake) => items.push(li);
    page.handlers.get('submit')!(page.form('addRule', { id: 'owned', title: 'Has an owner', check: 'require element', when: 'lifecycle == production', where: 'owner exists', severity: 'error' }));
    page.handlers.get('submit')!(page.form('addRule', { id: 'plain', title: 'No datastores', check: 'deny relationship', when: '', where: 'target.kind == datastore', severity: 'warning' }));
    page.handlers.get('submit')!(page.form('addDecision', { path: './adr/0001.md', affects: 'shop, shop.web ,' }));
    page.handlers.get('submit')!(page.form('addDecision', { path: './adr/0002.md', affects: '' }));
    assert.equal(page.byId('staged-count').textContent, '4');
    page.byId('t-changes').onclick();
    const saved = JSON.parse(page.session.get('topologue-ui')!) as { staged: unknown[] };
    assert.deepEqual(saved.staged, [
      { op: 'addRule', id: 'owned', title: 'Has an owner', check: 'require element', when: 'lifecycle == production', where: 'owner exists', severity: 'error' },
      { op: 'addRule', id: 'plain', title: 'No datastores', check: 'deny relationship', where: 'target.kind == datastore', severity: 'warning' },
      { op: 'addDecision', path: './adr/0001.md', affects: ['shop', 'shop.web'] },
      { op: 'addDecision', path: './adr/0002.md' },
    ]);
    const words = items.slice(-4).map((li) => li.textContent as string);
    assert.match(words[0]!, /^Add the rule owned \(“Has an owner”\)/);
    assert.match(words[2]!, /^Record the decision \.\/adr\/0001\.md affecting shop, shop\.web/);
    assert.match(words[3]!, /^Record the decision \.\/adr\/0002\.md /);
  });

  it('adds a diagram without anything being chosen first', async () => {
    const page = browser({});
    page.handlers.get('submit')!(page.form('addView', { type: 'container', id: 'shop-inside', title: 'Inside', scope: 'shop' }));
    assert.equal(page.byId('staged-count').textContent, '1');
    assert.equal(page.byId('toast').textContent, 'Added. 1 waiting to be saved.');
    page.handlers.get('submit')!(page.form('addView', { type: 'landscape', id: 'all', title: '', scope: '' }));
    assert.equal(page.byId('staged-count').textContent, '2');
    page.byId('t-changes').onclick();
    const saved = JSON.parse(page.session.get('topologue-ui')!) as { staged: unknown[] };
    assert.deepEqual(saved.staged, [{ op: 'addView', id: 'shop-inside', type: 'container', scope: 'shop', title: 'Inside' }, { op: 'addView', id: 'all', type: 'landscape' }]);
  });

  it('collects changes, checks them on its own, and saves', async () => {
    const page = browser({
      '/api/element': element,
      '/api/preview': { json: { ok: true, version: 'v1', diff: '+a\n-b\n@@ x\n', errors: [], introduced: [], warnings: ['careful'], files: 2 } },
      '/api/save': { json: { ok: true, files: 2 } },
    });
    await page.select('a');
    const submit = page.handlers.get('submit')!;
    submit(page.form('setTitle', { title: ' New ', description: '' }));
    submit(page.form('rename', { newId: 'b' }));
    submit(page.form('addElement', { kind: 'container', id: 'c', title: '' }));
    submit(page.form('addRelationship', { target: 'z', label: 'calls' }, { elements: { async: { checked: true } } }));
    submit(page.form('setProperty', { key: 'owner', value: 'p' }));
    submit(page.form('removeProperty', { key: 'owner' }));
    submit(page.form('removeElement', {}));
    assert.equal(page.byId('staged-count').textContent, '7');
    assert.equal(page.byId('bar-count').textContent, '7 changes waiting');
    assert.equal(page.byId('toast').textContent, 'Added. 7 waiting to be saved.');

    const check = page.timers.at(-1)!;
    await check();
    const preview = page.calls.find((c) => c.url === '/api/preview')!;
    assert.equal(preview.init!.headers!['x-topologue-token'], 'tok');
    assert.deepEqual(JSON.parse(preview.init!.body!).ops, [
      { op: 'setTitle', element: 'a', title: 'New' }, { op: 'rename', element: 'a', newId: 'b' },
      { op: 'addElement', parent: 'a', kind: 'container', id: 'c' }, { op: 'addRelationship', source: 'a', target: 'z', label: 'calls', async: true },
      { op: 'setProperty', element: 'a', key: 'owner', value: 'p' }, { op: 'removeProperty', element: 'a', key: 'owner' }, { op: 'removeElement', element: 'a' },
    ]);
    assert.equal(page.byId('save').disabled, false);
    assert.match(page.byId('note').textContent, /Preview OK: 2 files will change\..*careful/);
    assert.equal(page.byId('note').attributes.role, 'status');

    await page.byId('save').onclick();
    assert.equal(JSON.parse(page.calls.find((c) => c.url === '/api/save')!.init!.body!).version, 'v1');
    assert.equal(page.reloads.length, 1);
    assert.equal(page.session.get('topologue-banner'), 'Saved 7 changes to 2 files.');
    assert.deepEqual(JSON.parse(page.session.get('topologue-ui')!).staged, []);
  });

  it('says "1 change" and "1 file" in the singular', async () => {
    const page = browser({ '/api/element': element, '/api/preview': { json: { ok: true, version: 'v', diff: '', errors: [], introduced: [], warnings: [], files: 1 } }, '/api/save': { json: { ok: true, files: 1 } } });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    assert.equal(page.byId('bar-count').textContent, '1 change waiting');
    await page.byId('preview').onclick();
    assert.match(page.byId('note').textContent, /1 file will change/);
    await page.byId('save').onclick();
    assert.equal(page.session.get('topologue-banner'), 'Saved 1 change to 1 file.');
  });

  it('reports a refused check as an alert, and will not save', async () => {
    const page = browser({
      '/api/element': element,
      '/api/preview': { json: { ok: false, version: 'v', diff: '', errors: ['Unknown element'], introduced: ['bad'], warnings: [], files: 0 } },
    });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    await page.byId('preview').onclick();
    assert.equal(page.byId('save').disabled, true);
    assert.match(page.byId('note').textContent, /Not saved yet: Unknown element; bad/);
    assert.equal(page.byId('note').attributes.role, 'alert');
    assert.match(page.byId('note').className, /bad/);
    await page.byId('save').onclick();
    assert.equal(page.calls.some((c) => c.url === '/api/save'), false, 'save must wait for a good check');
  });

  it('shows what the server says when the request itself is refused, and keeps the changes', async () => {
    const page = browser({ '/api/element': element, '/api/preview': { json: { error: 'Send JSON.' } }, '/api/save': { json: { ok: false, error: 'stale' } } });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    await page.byId('preview').onclick();
    assert.equal(page.byId('note').textContent, 'Send JSON.');
    assert.equal(page.byId('staged-count').textContent, '1');
  });

  it('keeps the changes and says so when the server cannot be reached', async () => {
    const page = browser({ '/api/element': element }, { fail: true });
    page.handlers.get('submit')!(page.form('addElement', { kind: 'system', id: 's', title: '' }));
    await page.byId('preview').onclick();
    assert.match(page.byId('note').textContent, /did not answer.*still here/);
    assert.equal(page.byId('staged-count').textContent, '1');
  });

  it('refuses a stale save and shows the reason', async () => {
    const page = browser({
      '/api/element': element,
      '/api/preview': { json: { ok: true, version: 'v', diff: '', errors: [], introduced: [], warnings: [], files: 1 } },
      '/api/save': { json: { ok: false, errors: ['e1'], introduced: ['e2'] } },
    });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    await page.byId('preview').onclick();
    await page.byId('save').onclick();
    assert.match(page.byId('note').textContent, /Not saved: e1; e2/);
    assert.equal(page.reloads.length, 0);
    const bare = browser({
      '/api/element': element,
      '/api/preview': { json: { ok: true, version: 'v', diff: '', errors: [], introduced: [], warnings: [], files: 1 } },
      '/api/save': { json: { ok: false } },
    });
    await bare.select('a');
    bare.handlers.get('submit')!(bare.form('removeElement', {}));
    await bare.byId('preview').onclick();
    await bare.byId('save').onclick();
    assert.equal(bare.byId('note').textContent, 'Not saved: ');
  });

  it('ignores a check that was overtaken by a newer change', async () => {
    const page = browser({ '/api/element': element, '/api/preview': { json: { ok: true, version: 'v', diff: '', errors: [], introduced: [], warnings: [], files: 1 } } });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    const pending = page.byId('preview').onclick();
    page.byId('discard').onclick();
    await pending;
    assert.equal(page.byId('save').disabled, true);
  });

  it('removes a staged change, or all of them', async () => {
    const page = browser({ '/api/element': element });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    page.byId('discard').onclick();
    assert.equal(page.byId('staged-count').textContent, '0');
    assert.equal(page.byId('staged-empty').hidden, false);
    page.byId('preview').onclick();
    assert.equal(page.calls.filter((c) => c.url === '/api/preview').length, 0, 'nothing to check');
  });

  it('describes each kind of change in words', async () => {
    const kept: string[] = [];
    const items: Fake[] = [];
    const page = browser({ '/api/element': element });
    page.byId('staged').append = (li: Fake) => items.push(li);
    await page.select('a');
    const submit = page.handlers.get('submit')!;
    submit(page.form('setTitle', { title: 'T', description: 'D' }));
    submit(page.form('setTitle', { title: '', description: 'D' }));
    submit(page.form('rename', { newId: 'b' }));
    submit(page.form('addElement', { kind: 'system', id: 's', title: '' }));
    submit(page.form('addRelationship', { target: 'z' }));
    submit(page.form('addRelationship', { target: 'z' }, { elements: { async: { checked: true } } }));
    submit(page.form('setProperty', { key: 'k', value: 'v' }));
    submit(page.form('removeProperty', { key: 'k' }));
    submit(page.form('removeElement', {}));
    kept.push(...items.slice(-9).map((li) => li.textContent as string));
    assert.deepEqual(kept.map((t) => t.trim()), [
      'Set title of a to “T” and its description', 'Set title of a and its description', 'Rename a to b', 'Add system s inside a', 'Connect a -> z', 'Connect a ~> z',
      'Set k of a to v', 'Remove k from a', 'Remove a',
    ]);
  });

  it('undoes the last save, or says why it cannot', async () => {
    const yes = browser({ '/api/undo': { json: { ok: true } } });
    await yes.byId('undo').onclick();
    assert.equal(yes.reloads.length, 1);
    assert.match(yes.session.get('topologue-banner')!, /^Undone/);
    const no = browser({ '/api/undo': { json: { ok: false, error: 'Nothing to undo.' } } });
    await no.byId('banner-undo').onclick();
    assert.equal(no.byId('toast').textContent, 'Nothing to undo.');
    assert.equal(no.byId('note').textContent, 'Nothing to undo.');
    assert.equal(no.byId('note').attributes.role, 'alert');
    assert.equal(no.reloads.length, 0);
  });

  it('shows a banner after saving, with undo, and again after undoing without it', () => {
    const saved = browser({}, { session: { 'topologue-banner': 'Saved 2 changes to 1 file.' } });
    assert.equal(saved.byId('banner').hidden, false);
    assert.equal(saved.byId('banner-text').textContent, 'Saved 2 changes to 1 file.');
    assert.equal(saved.byId('banner-undo').hidden, false);
    assert.equal(saved.session.has('topologue-banner'), false, 'shown once');
    saved.byId('banner-close').onclick();
    assert.equal(saved.byId('banner').hidden, true);
    const undone = browser({}, { session: { 'topologue-banner': 'Undone. Your files are back as they were.' } });
    assert.equal(undone.byId('banner-undo').hidden, true);
  });

  it('switches tabs, with the keys as well', () => {
    const page = browser({});
    page.byId('t-edit').onclick();
    assert.equal(page.byId('p-edit').hidden, false);
    assert.equal(page.byId('p-details').hidden, true);
    assert.equal(page.byId('t-edit').tabIndex, 0);
    assert.equal(page.byId('t-details').tabIndex, -1);
    const keys = page.byId('tabs').listeners.get('keydown')!;
    const press = (key: string, from: string) => {
      let prevented = false;
      keys({ key, target: page.byId(from), preventDefault: () => { prevented = true; } });
      return prevented;
    };
    assert.equal(press('ArrowRight', 't-edit'), true);
    assert.equal(page.byId('p-changes').hidden, false);
    assert.equal(page.byId('t-changes').focused, true);
    press('ArrowLeft', 't-changes');
    assert.equal(page.byId('p-edit').hidden, false);
    press('End', 't-edit');
    assert.equal(page.byId('p-problems').hidden, false);
    press('ArrowRight', 't-problems');
    assert.equal(page.byId('p-details').hidden, false, 'wraps round');
    press('Home', 't-problems');
    assert.equal(press('x', 't-details'), false);
    assert.equal(press('ArrowRight', 'somewhere-else'), false);
  });

  it('shows the picture\'s own panel under the element details, and follows a link to another box', async () => {
    const page = browser({ '/api/element': element });
    assert.deepEqual(page.byId('p-details').placed, [page.byId('details')], 'the picture panel sits right after the details');
    page.window.topologue.described('a');
    await tick();
    assert.equal(page.calls.filter((c) => c.url.startsWith('/api/element')).length, 1, 'another element: its details are fetched');
    await page.select('a');
    const before = page.calls.length;
    page.window.topologue.described('a');
    assert.equal(page.calls.length, before, 'the same element: nothing to fetch');
  });

  it('keeps the selection, the tab, the view, the filter and the changes across a reload', async () => {
    const page = browser({ '/api/element': element, '/api/preview': { json: { ok: true, version: 'v', diff: '', errors: [], introduced: [], warnings: [], files: 1 } } });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    page.byId('t-changes').onclick();
    page.byId('explorer-filter').value = 'shop';
    const saved = JSON.parse(page.session.get('topologue-ui')!) as Record<string, unknown>;
    assert.deepEqual([saved.selected, saved.tab, saved.view], ['a', 't-changes', 2]);
    assert.deepEqual(saved.staged, [{ op: 'removeElement', element: 'a' }]);
    assert.deepEqual(saved.boxes, { 2: [10, 20, 300, 200] }, 'pan and zoom are kept across a reload');

    const again = browser({ '/api/element': element }, { session: { 'topologue-ui': JSON.stringify({ ...saved, filter: 'shop' }) } });
    await tick();
    await tick();
    assert.equal(again.byId('staged-count').textContent, '1');
    assert.equal(again.byId('explorer-filter').value, 'shop');
    assert.equal(again.byId('edit-target').textContent, 'Changing Shop (container, a)');
    assert.equal(again.byId('p-changes').hidden, false);
    assert.ok(again.revealed.includes('view 2'));
    assert.ok(again.revealed.includes('boxes {"2":[10,20,300,200]}'), 'pan and zoom come back');
    assert.equal(again.timers.length, 1, 'the restored changes are checked again');
  });

  it('does not restore a tab number the workspace does not have', async () => {
    const saved = JSON.stringify({ view: 7, staged: [], boxes: {} });
    const fewer = browser({}, { session: { 'topologue-ui': saved }, views: 3 });
    assert.deepEqual(fewer.revealed.filter((r) => r.startsWith('view')), [], 'tab 7 of 3 is ignored instead of throwing in the page');
    const enough = browser({}, { session: { 'topologue-ui': saved }, views: 8 });
    assert.ok(enough.revealed.includes('view 7'));
  });

  it('keeps the saved state to the workspace it was saved in', async () => {
    const other = JSON.stringify({ at: '?workspace=acme-retail', view: 2, selected: 'a', staged: [{ op: 'removeElement', element: 'a' }], filter: 'shop' });
    const moved = browser({ '/api/element': element }, { session: { 'topologue-ui': other }, search: '?workspace=acme-payments' });
    await tick();
    assert.equal(moved.byId('staged-count').textContent, '0', 'changes staged in another workspace are not carried over');
    assert.equal(moved.byId('explorer-filter').value, '');
    assert.deepEqual(moved.revealed.filter((r) => r.startsWith('view')), []);
    const same = browser({ '/api/element': element }, { session: { 'topologue-ui': other }, search: '?workspace=acme-retail' });
    assert.equal(same.byId('staged-count').textContent, '1', 'the same workspace still restores');
  });

  it('survives rubbish in the saved state', async () => {
    const broken = browser({}, { session: { 'topologue-ui': '{nope' } });
    assert.equal(broken.byId('staged-count').textContent, '0');
    const odd = browser({}, { session: { 'topologue-ui': JSON.stringify({ staged: [{ op: 'constructor' }, null, { op: 7 }, { op: 'removeElement', element: 'a' }], filter: 7, tab: 't-problems' }) } });
    assert.equal(odd.byId('staged-count').textContent, '1');
    assert.equal(odd.byId('explorer-filter').value, '');
    assert.equal(odd.byId('p-problems').hidden, false);
    const notList = browser({}, { session: { 'topologue-ui': JSON.stringify({ staged: 'x', view: 0 }) } });
    assert.equal(notList.byId('staged-count').textContent, '0');
  });

  it('warns before leaving with changes that are not saved', async () => {
    const page = browser({ '/api/element': element });
    const leave = page.windowHandlers.get('beforeunload')!;
    const idle = { prevented: false, returnValue: undefined as unknown, preventDefault() { this.prevented = true; } };
    leave(idle);
    assert.equal(idle.prevented, false);
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    const busy = { prevented: false, returnValue: undefined as unknown, preventDefault() { this.prevented = true; } };
    leave(busy);
    assert.equal(busy.prevented, true);
    assert.equal(busy.returnValue, '');
  });

  it('does not warn when the page reloads itself', async () => {
    const page = browser({ '/api/element': element, '/api/undo': { json: { ok: true } } });
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    await page.byId('undo').onclick();
    const event = { prevented: false, preventDefault() { this.prevented = true; } };
    page.windowHandlers.get('beforeunload')!(event);
    assert.equal(event.prevented, false);
  });

  it('reloads when the files change, unless changes are waiting or the tab is hidden', async () => {
    const page = browser({ '/api/version': { json: { version: 'new' } }, '/api/element': element });
    const poll = page.intervals[0]! as () => Promise<void>;
    await poll();
    assert.equal(page.reloads.length, 1);
    await page.select('a');
    page.handlers.get('submit')!(page.form('removeElement', {}));
    await poll();
    assert.equal(page.reloads.length, 1, 'changes are waiting');
    page.byId('discard').onclick();
    const offline = browser({}, { fail: true });
    await (offline.intervals[0]! as () => Promise<void>)();
    assert.equal(offline.reloads.length, 0);
  });

  it('filters the list, opens what holds a match, and says when nothing matches', () => {
    const detail = (): Fake => ({ open: false, attributes: {} as Record<string, string>, querySelector: () => chevron, setAttribute() {} });
    const chevron: Fake = { attributes: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attributes[k] = v; } };
    const parentDetails = detail();
    const parent: Fake = { hidden: false, dataset: { text: 'enterprise' }, querySelectorAll: () => [child], querySelector: () => ({ ...parentDetails, set open(v: boolean) { parentDetails.open = v; }, querySelector: () => chevron, setAttribute() {} }), parentElement: null };
    const child: Fake = { hidden: false, dataset: { text: 'checkout service' }, querySelectorAll: () => [], querySelector: () => null, parentElement: { closest: () => parent } };
    const other: Fake = { hidden: false, dataset: { text: 'billing' }, querySelectorAll: () => [], querySelector: () => null, parentElement: { closest: () => null } };
    const section: Fake = { hidden: false, querySelector: () => (child.hidden ? null : {}) };
    const page = browser({}, { lists: { '#explorer li': [parent, child, other], '#explorer section': [section] } });
    const input = page.byId('explorer').listeners.get('input')!;
    page.byId('explorer-filter').value = ' Checkout ';
    input({ target: { id: 'explorer-filter' } });
    assert.deepEqual([parent.hidden, child.hidden, other.hidden], [false, false, true]);
    assert.equal(parentDetails.open, true);
    assert.equal(chevron.attributes['aria-expanded'], 'true');
    assert.equal(page.byId('filter-count').textContent, '1 found');
    assert.equal(section.hidden, false);
    page.byId('explorer-filter').value = 'zzz';
    input({ target: { id: 'explorer-filter' } });
    assert.deepEqual([parent.hidden, child.hidden, other.hidden], [true, true, true]);
    assert.equal(page.byId('filter-count').textContent, 'Nothing matches.');
    assert.equal(section.hidden, true);
    page.byId('explorer-filter').value = '';
    input({ target: { id: 'explorer-filter' } });
    assert.deepEqual([parent.hidden, child.hidden, other.hidden, section.hidden], [false, false, false, false]);
    assert.equal(page.byId('filter-count').textContent, '');
    input({ target: { id: 'something-else' } });
  });

  it('shows a match whose parent was hidden by an earlier search', () => {
    const parent: Fake = { hidden: true, dataset: { text: 'a' }, querySelectorAll: () => [child], querySelector: () => null, parentElement: null };
    const child: Fake = { hidden: true, dataset: { text: 'target' }, querySelectorAll: () => [], querySelector: () => null, parentElement: { closest: () => parent } };
    const page = browser({}, { lists: { '#explorer li': [parent, child] } });
    page.byId('explorer-filter').value = 'target';
    page.byId('explorer').listeners.get('input')!({ target: { id: 'explorer-filter' } });
    assert.deepEqual([parent.hidden, child.hidden], [false, false]);
  });

  it('opens and closes a fold-out with its button, without selecting anything', () => {
    const chevron: Fake = { attributes: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attributes[k] = v; } };
    const details: Fake = { open: false, querySelector: () => chevron };
    const button = { closest: () => details };
    const page = browser({});
    page.click({ '[data-toggle]': button });
    assert.deepEqual([details.open, chevron.attributes['aria-expanded']], [true, 'true']);
    page.click({ '[data-toggle]': button });
    assert.deepEqual([details.open, chevron.attributes['aria-expanded']], [false, 'false']);
    assert.equal(page.calls.length, 0);
  });

  it('opens and closes every fold-out at once, and the list on a small window', () => {
    const chevron: Fake = { attributes: {} as Record<string, string>, setAttribute(k: string, v: string) { this.attributes[k] = v; } };
    const plain: Fake = { open: false, querySelector: () => null };
    const folds: Fake = { open: false, querySelector: () => chevron };
    const page = browser({}, { lists: { '#explorer details': [plain, folds] } });
    page.byId('expand-all').onclick();
    assert.deepEqual([plain.open, folds.open, chevron.attributes['aria-expanded']], [true, true, 'true']);
    page.byId('collapse-all').onclick();
    assert.deepEqual([plain.open, folds.open], [false, false]);
    page.byId('list-toggle').onclick();
    assert.equal(page.byId('explorer').classes.has('open'), true);
    assert.equal(page.byId('list-toggle').attributes['aria-expanded'], 'true');
    page.byId('list-toggle').onclick();
    assert.equal(page.byId('list-toggle').attributes['aria-expanded'], 'false');
  });

  it('suggests values that fit the property being set', () => {
    const page = browser({});
    const input = page.handlers.get('input')!;
    const field = (name: string, value: string, inForm = true) => ({ target: { name, value, closest: () => (inForm ? {} : null) } });
    input(field('key', 'lifecycle'));
    assert.equal(page.byId('in-value').attributes.list, 'hints-lifecycle');
    input(field('key', ' visibility '));
    assert.equal(page.byId('in-value').attributes.list, 'hints-visibility');
    input(field('key', 'owner'));
    assert.equal(page.byId('in-value').attributes.list, 'owners');
    input(field('key', 'technology'));
    assert.equal(page.byId('in-value').attributes.list, '');
    input(field('key', 'owner', false));
    input({ target: { name: 'other', value: 'owner', closest: () => ({}) } });
    input({ target: null });
    assert.equal(page.byId('in-value').attributes.list, '');
  });

  it('selects a box by clicking or pressing a key on it, but not after dragging', async () => {
    const page = browser({ '/api/element': element });
    const node = { dataset: { path: 'shop.web' } };
    page.handlers.get('keydown')!({ key: 'Enter', target: { closest: () => node } });
    await tick();
    assert.equal(page.calls.at(-1)!.url, '/api/element?path=shop.web');
    page.handlers.get('keydown')!({ key: 'a', target: { closest: () => node } });
    page.handlers.get('keydown')!({ key: 'Enter', target: { closest: () => null } });
    page.handlers.get('keydown')!({ key: 'Enter', target: {} });
    assert.equal(page.calls.length, 1);
  });
});

describe('going up and down the layers in the details panel', () => {
  const model = loadSources({
    '/w/workspace.topo': `workspace w "W" {
}
system web "Web" {
  layer experience
}
system api "Api" {
  layer logic
}
system db "Db" {
  layer data
}
system loose "Loose"
web -> api "calls"
api -> db "reads"
loose -> api "also calls"
`,
  }, '/w/workspace.topo');

  it('says which layer a thing is in, and links to what it reaches below and what reaches it from above', () => {
    const middle = elementHtml(model, 'api')!;
    assert.match(middle, /<dt>Layer<\/dt><dd>Logic \(2 of 3, top is 1\)<\/dd>/);
    assert.match(middle, /<h3>Reaches into the layers below<\/h3><ul class="links"><li><button class="link" data-select="db">Db<\/button><span class="muted"> · Data<\/span>/);
    assert.match(middle, /<h3>Reached from the layers above<\/h3><ul class="links"><li><button class="link" data-select="web">Web<\/button><span class="muted"> · Experience<\/span>/);
    assert.doesNotMatch(/Reached from the layers above[^]*?<\/ul>/.exec(middle)![0], /loose/, 'a thing in no layer is not in the list above');
  });

  it('shows nothing about layers for a thing that is in none', () => {
    const html = elementHtml(model, 'loose')!;
    assert.doesNotMatch(html, /Layer<\/dt>|Reaches into the layers|Reached from the layers/);
    assert.doesNotMatch(elementHtml(model, 'web')!, /Reached from the layers/, 'the top layer has nothing above it');
  });
});
