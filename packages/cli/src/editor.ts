/**
 * The text editor of the page and the buttons that help write it.
 *
 * Everything that decides something is a plain function here, so tests can run it.
 * The page gets the same functions through `toString()`, so the page and the tests cannot drift apart.
 */

/** A thing the diagram offers to add: the label on the button, the card it opens, and what the card starts with. */
export interface Offer {
  card: string;
  label: string;
  preset?: Record<string, string>;
  /** The full path, for a tooltip, when the label uses a title. */
  hint?: string;
}

export interface ViewInfo {
  id: string;
  title: string;
  type: string;
  scope: string | null;
}

/** The buttons for the diagram being looked at. Each diagram type asks for the things that belong in it. */
export function offersFor(view: ViewInfo | undefined, chosen?: { path: string; kind: string }, titles: Record<string, string> = {}): Offer[] {
  const name = (p: string) => titles[p] ?? p;
  const add = (kind: string, label: string, parent?: string): Offer => ({ card: 'element', label, preset: parent ? { kind, parent } : { kind }, ...(parent ? { hint: parent } : {}) });
  const scope = view?.scope ?? undefined;
  const connect: Offer = { card: 'connection', label: 'Connection' };
  let base: Offer[];
  switch (view?.type) {
    case 'container':
      base = scope
        ? [add('container', 'Container in ' + name(scope), scope), add('datastore', 'Datastore', scope), add('queue', 'Queue', scope), add('person', 'Person'), connect]
        : [add('container', 'Container'), connect];
      break;
    case 'component':
      base = [scope ? add('component', 'Component in ' + name(scope), scope) : add('component', 'Component'), connect];
      break;
    case 'context':
      base = [add('person', 'Person'), add('external', 'External system'), connect];
      break;
    case 'dynamic':
      base = [{ card: 'step', label: 'Add a step', preset: scope ? { flow: scope } : {} }];
      break;
    case 'deployment':
      base = [{ card: 'element', label: 'Something deployed', preset: {} }, connect];
      break;
    default:
      base = [add('person', 'Person'), add('system', 'System'), add('external', 'External system'), connect];
  }
  const inside: Offer[] = !chosen ? [] : chosen.kind === 'system'
    ? [add('container', 'Container in ' + name(chosen.path), chosen.path), add('datastore', 'Datastore in ' + name(chosen.path), chosen.path), add('queue', 'Queue in ' + name(chosen.path), chosen.path)]
    : chosen.kind === 'container' ? [add('component', 'Component in ' + name(chosen.path), chosen.path)] : [];
  const from: Offer[] = chosen ? [{ card: 'connection', label: 'Connection from ' + name(chosen.path), preset: { source: chosen.path }, hint: chosen.path }] : [];
  const same = (a: Offer, b: Offer) => a.card === b.card && a.preset?.kind === b.preset?.kind && a.preset?.parent === b.preset?.parent;
  return [...base.filter((o) => !inside.some((i) => same(i, o)) && !(from.length && o.card === 'connection')), ...inside, ...from];
}

export interface Field {
  name: string;
  label: string;
  type: 'text' | 'select' | 'check' | 'pick';
  /** For a pick: where the choices come from. */
  from?: 'elements' | 'scopes' | 'flows' | 'owners' | 'kinds' | 'viewtypes' | 'properties';
  options?: string[];
  required?: boolean;
  hint?: string;
  placeholder?: string;
}

export interface Card {
  key: string;
  title: string;
  intro: string;
  op: string;
  fields: Field[];
  button: string;
}

const ID_HINT = 'Letters, digits, - and _, starting with a letter. It is the short name used in connections, such as shop.web.';

/** The cards. Each one asks for what one kind of change needs, and says what it will write before it writes it. */
export const CARDS: Card[] = [
  {
    key: 'element', title: 'Add a box', op: 'addElement', button: 'Add this box',
    intro: 'A new box for the diagram. Say what kind it is and what to call it.',
    fields: [
      { name: 'kind', label: 'What kind of box', type: 'pick', from: 'kinds', required: true },
      { name: 'title', label: 'Name shown on the box', type: 'text', required: true, placeholder: 'Checkout' },
      { name: 'id', label: 'Short name', type: 'text', required: true, hint: ID_HINT },
      { name: 'parent', label: 'Inside (leave empty for the top level)', type: 'pick', from: 'elements' },
      { name: 'description', label: 'One sentence about it (optional)', type: 'text' },
    ],
  },
  {
    key: 'connection', title: 'Add a connection', op: 'addRelationship', button: 'Add this connection',
    intro: 'A line from one box to another. Say in words what it means, as you would to a colleague.',
    fields: [
      { name: 'source', label: 'From', type: 'pick', from: 'elements', required: true },
      { name: 'target', label: 'To', type: 'pick', from: 'elements', required: true },
      { name: 'label', label: 'What it does, in words', type: 'text', placeholder: 'sends orders to' },
      { name: 'type', label: 'Kind of connection', type: 'select', options: ['uses', 'depends-on', 'part-of', 'owned-by', 'runs-on'], hint: 'uses is the plain arrow. depends-on, part-of, owned-by and runs-on say what the connection means, so diagrams can follow one kind.' },
      { name: 'async', label: 'Asynchronous (messages, events)', type: 'check' },
    ],
  },
  {
    key: 'step', title: 'Add a step', op: 'addRelationship', button: 'Add this step',
    intro: 'The next step of a flow: who talks to whom, and what they say.',
    fields: [
      { name: 'flow', label: 'Flow', type: 'pick', from: 'flows', required: true },
      { name: 'source', label: 'From', type: 'pick', from: 'elements', required: true },
      { name: 'target', label: 'To', type: 'pick', from: 'elements', required: true },
      { name: 'label', label: 'What is said', type: 'text', placeholder: 'asks for the price' },
      { name: 'async', label: 'Asynchronous (messages, events)', type: 'check' },
    ],
  },
  {
    key: 'property', title: 'Add a fact about a box', op: 'setProperty', button: 'Add this fact',
    intro: 'Record who owns it, what technology it uses or how critical it is.',
    fields: [
      { name: 'element', label: 'Which box', type: 'pick', from: 'elements', required: true },
      { name: 'key', label: 'Fact', type: 'pick', from: 'properties', required: true },
      { name: 'value', label: 'Value', type: 'text', required: true, placeholder: 'payments-team' },
    ],
  },
  {
    key: 'view', title: 'Add a diagram', op: 'addView', button: 'Add this diagram',
    intro: 'Another picture of your workspace. Pick its type and the thing it is about. A diagram shows up once there is something in it to draw.',
    fields: [
      { name: 'type', label: 'Type of diagram', type: 'pick', from: 'viewtypes', required: true },
      { name: 'scope', label: 'What it is about', type: 'pick', from: 'scopes' },
      { name: 'title', label: 'Title shown on the tab', type: 'text' },
      { name: 'id', label: 'Short name', type: 'text', required: true, hint: ID_HINT },
      { name: 'direction', label: 'Which way to follow (neighbourhood diagrams)', type: 'select', options: ['both', 'uses', 'used-by'] },
      { name: 'hops', label: 'How many steps (a number, or all)', type: 'text', placeholder: '2' },
      { name: 'follow', label: 'Kinds of connection to follow, separated by commas', type: 'text', placeholder: 'uses, depends-on' },
    ],
  },
  {
    key: 'rule', title: 'Add a rule', op: 'addRule', button: 'Add this rule',
    intro: 'A check your workspace must keep passing. Say what it forbids or requires, and how serious a breach is.',
    fields: [
      { name: 'title', label: 'What the rule says, in a sentence', type: 'text', required: true, placeholder: 'Only the order service reads the orders database' },
      { name: 'id', label: 'Short name', type: 'text', required: true, hint: ID_HINT },
      { name: 'check', label: 'Kind of check', type: 'select', options: ['deny relationship', 'require element'], required: true },
      { name: 'when', label: 'Only when (optional, for require element)', type: 'text', placeholder: 'lifecycle == production' },
      { name: 'where', label: 'Condition', type: 'text', required: true, placeholder: 'target.kind == datastore', hint: 'Compare with ==, !=; use exists, and, or, not, in. For example: source.kind == person and target.kind == datastore.' },
      { name: 'severity', label: 'How serious', type: 'select', options: ['error', 'warning', 'info'], required: true },
    ],
  },
  {
    key: 'decision', title: 'Record a decision', op: 'addDecision', button: 'Record this decision',
    intro: 'Link a decision record, such as an ADR written in Markdown, to the parts of the workspace it affects.',
    fields: [
      { name: 'path', label: 'Path to the decision file', type: 'text', required: true, placeholder: './docs/adr/0001-use-queues.md' },
      { name: 'affects', label: 'What it affects (names separated by commas)', type: 'text', placeholder: 'shop.web, shop.api' },
    ],
  },
  {
    key: 'rename', title: 'Rename a box', op: 'rename', button: 'Rename it',
    intro: 'Change the short name of a box. Every line that points at it is updated for you.',
    fields: [
      { name: 'element', label: 'Which box', type: 'pick', from: 'elements', required: true },
      { name: 'newId', label: 'New short name', type: 'text', required: true, hint: ID_HINT },
    ],
  },
  {
    key: 'remove', title: 'Remove a box', op: 'removeElement', button: 'Remove it',
    intro: 'Takes the box, and everything inside it and connected to it, out of the text. You see exactly which lines go first.',
    fields: [{ name: 'element', label: 'Which box', type: 'pick', from: 'elements', required: true }],
  },
];

/** The facts a box can carry. */
export const PROPERTY_NAMES = ['owner', 'technology', 'lifecycle', 'visibility', 'criticality', 'tags', 'protocol', 'icon', 'shape', 'description'];

/**
 * Turns what a card collected into the operation the server understands.
 * Empty answers are left out, a tick becomes true, and a list is split at its commas.
 */
export function buildOp(card: Card, values: Record<string, string | boolean>): Record<string, unknown> {
  const out: Record<string, unknown> = { op: card.op };
  for (const f of card.fields) {
    const v = values[f.name];
    if (f.type === 'check') {
      if (v === true) out[f.name] = true;
    } else if (typeof v === 'string' && v.trim() !== '') {
      out[f.name] = f.name === 'affects' || f.name === 'follow' ? v.split(',').map((a) => a.trim()).filter(Boolean) : v.trim();
    }
  }
  // How far to follow only means something for a neighbourhood diagram, and uses is what an arrow is without a type.
  if (card.key === 'view' && out.type !== 'neighbourhood') for (const k of ['direction', 'hops', 'follow']) delete out[k];
  if (card.key === 'connection' && out.type === 'uses') delete out.type;
  return out;
}

/** The first problem with what a card collected, in words, or nothing when it can go ahead. */
export function missingFrom(card: Card, values: Record<string, string | boolean>): string | undefined {
  for (const f of card.fields) {
    const v = values[f.name];
    if (f.required && f.type !== 'check' && (typeof v !== 'string' || v.trim() === '')) return `${f.label} is needed.`;
  }
  if (card.key === 'element' || card.key === 'view' || card.key === 'rule' || card.key === 'rename') {
    const id = String(values[card.key === 'rename' ? 'newId' : 'id']).trim();
    if (id !== '' && !/^[A-Za-z_][A-Za-z0-9_-]*$/.test(id)) return 'The short name can only have letters, digits, - and _, and must start with a letter.';
  }
  return undefined;
}

/** A short name for a title that no one else is using: "Web app" becomes web-app, then web-app-2. */
export function slugify(title: string, taken: string[]): string {
  const base = title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^[^a-z]+|-+$/g, '') || 'item';
  let id = base, n = 2;
  while (taken.includes(id)) id = `${base}-${n++}`;
  return id;
}

export interface Problem {
  severity: string;
  code: string;
  message: string;
  line: number;
  column: number;
  endColumn: number;
  endLine?: number;
}

export interface Fix {
  label: string;
  line: number;
  from: number;
  to: number;
  with: string;
}

/** One-click repairs for a problem: the text to put where the problem is, or nothing when there is no safe repair. */
export function fixesFor(problem: Problem, lineText: string, names: string[]): Fix[] {
  const at = { line: problem.line, from: problem.column - 1, to: problem.endColumn - 1 };
  if (problem.code === 'unresolved-reference') {
    const m = /did you mean '([^']+)'/.exec(problem.message);
    return m ? [{ label: `Use ${m[1]!}`, ...at, with: m[1]! }] : [];
  }
  if (problem.code === 'duplicate-id') {
    const word = /^\s*[A-Za-z_-]+\s+([A-Za-z_][A-Za-z0-9_-]*)/.exec(lineText);
    if (!word) return [];
    const id = word[1]!;
    const free = slugify(id, names);
    const start = lineText.indexOf(id);
    return [{ label: `Rename this one to ${free}`, line: problem.line, from: start, to: start + id.length, with: free }];
  }
  if (problem.code === 'unexpected-character') return [{ label: 'Delete the stray character', ...at, with: '' }];
  return [];
}

/** What to say about the line being typed, so a new person knows what comes next. */
export function guideFor(line: string, kinds: string[]): string {
  const t = line.trim();
  if (t === '') return 'Start a line with what you are adding, such as system, person or container. Press Ctrl+Space for the list, or use the buttons above.';
  const word = /^[A-Za-z_-]+/.exec(t)?.[0] ?? '';
  if (t.startsWith('//')) return 'A comment. Topologue ignores it.';
  if (t.includes('->') || t.includes('~>')) return t.includes('~>') ? 'A connection that works by messages: from ~> to "what it does".' : 'A connection: from -> to "what it does". Add the words in quotes so readers know what the line means.';
  if (kinds.includes(word)) {
    const parts = t.split(/\s+/);
    if (parts.length === 1) return `${word}: now its short name, such as ${word} shop "Online shop".`;
    if (parts.length === 2) return 'Now its name in quotes, as it should read on the box.';
    return 'Optional: a sentence in quotes about it, then { } for facts such as owner and technology.';
  }
  if (word === 'owner' || word === 'technology' || word === 'lifecycle' || word === 'visibility') return `${word}: a fact about the box it is inside.`;
  if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(t)) return 'A name on its own starts a connection. Type -> and then where it goes.';
  return 'Keep going. Problems are listed below the text, with the line they are on.';
}

export interface Suggestion {
  /** Where in the line the word being completed starts. */
  from: number;
  items: { text: string; detail: string }[];
}

/** What could come next at the end of the text before the caret, for the little list under the caret. */
export function suggest(before: string, ctx: { kinds: string[]; paths: string[]; owners: string[] }): Suggestion | undefined {
  const m = /([A-Za-z_][A-Za-z0-9_.-]*)$/.exec(before);
  const word = m ? m[1]! : '';
  const from = before.length - word.length;
  const head = before.slice(0, from).trimEnd();
  const pick = (names: string[], detail: string) => names.filter((n) => n.startsWith(word) && n !== word).map((n) => ({ text: n, detail }));
  let items: { text: string; detail: string }[] = [];
  if (head === '') items = [...pick(ctx.kinds, 'a kind of box'), ...pick(ctx.paths, 'start a connection')];
  else if (head.endsWith('->') || head.endsWith('~>')) items = pick(ctx.paths, 'a box');
  else if (/\bowner$/.test(head)) items = pick(ctx.owners, 'a team');
  else if (/\blifecycle$/.test(head)) items = pick(['experimental', 'production', 'deprecated', 'retired'], 'lifecycle');
  else if (/\bvisibility$/.test(head)) items = pick(['public', 'partner', 'internal', 'private'], 'visibility');
  else if (/^[A-Za-z_][A-Za-z0-9_.-]*$/.test(head) && word === '') items = [{ text: '->', detail: 'connects to another box' }, { text: '~>', detail: 'connects by messages' }];
  return items.length ? { from, items: items.slice(0, 8) } : undefined;
}

/** Where a box is written: the line of the file text that begins its declaration, found by its short name. */
export function findDeclaration(text: string, path: string, kinds: string[]): number | undefined {
  const id = path.split('.').at(-1)!;
  const lines = text.split('\n');
  const at = lines.findIndex((l) => {
    const m = /^\s*([A-Za-z_-]+)\s+([A-Za-z_][A-Za-z0-9_-]*)\b/.exec(l);
    return !!m && kinds.includes(m[1]!) && m[2] === id;
  });
  return at < 0 ? undefined : at + 1;
}

/**
 * The text as coloured HTML, one block per line, so the page can lay it under the text box.
 * `marks` gives a class to a line (err, warn, sel, new). Nothing from the text is ever left unescaped.
 */
export function highlightHtml(text: string, kinds: string[], marks: Record<number, string>, squiggles: Record<number, number[][]> = {}, json = false): string {
  const esc = (s: string) => s.replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
  const facts = ['owner', 'technology', 'lifecycle', 'visibility', 'criticality', 'tags', 'protocol', 'icon', 'shape', 'description', 'url', 'type', 'scope', 'severity', 'where', 'when', 'check', 'affects', 'include', 'exclude', 'import', 'async'];
  let inBlock = false;
  return text.split('\n').map((line, i) => {
    let out = '', p = 0;
    const under = squiggles[i + 1] ?? [];
    const put = (cls: string, s: string) => {
      /* A problem underlines exactly the characters it points at, so a token is cut where the underline starts or stops. */
      const cuts = [0, s.length, ...under.flatMap((r) => [r[0]! - p, r[1]! - p])].filter((c) => c >= 0 && c <= s.length).sort((x, y) => x - y);
      for (let k = 0; k + 1 < cuts.length; k++) {
        const a = cuts[k]!, b = cuts[k + 1]!;
        if (a === b) continue;
        const bad = under.some((r) => p + a >= r[0]! && p + a < r[1]!);
        const c = (cls + (bad ? ' sq' : '')).trim();
        out += c ? '<span class="' + c + '">' + esc(s.slice(a, b)) + '</span>' : esc(s.slice(a, b));
      }
    };
    while (p < line.length) {
      const rest = line.slice(p);
      let m: RegExpExecArray | null;
      if (inBlock) {
        const end = rest.indexOf('*/');
        if (end < 0) { put('tc', rest); p = line.length; } else { put('tc', rest.slice(0, end + 2)); p += end + 2; inBlock = false; }
      } else if (!json && rest.startsWith('/*')) {
        inBlock = true;
        const end = rest.indexOf('*/', 2);
        if (end < 0) { put('tc', rest); p = line.length; } else { put('tc', rest.slice(0, end + 2)); p += end + 2; inBlock = false; }
      } else if (!json && rest.startsWith('//')) { put('tc', rest); p = line.length; }
      else if ((m = /^"(?:[^"\\]|\\.)*"?/.exec(rest))) { put(json && /^\s*:/.test(rest.slice(m[0].length)) ? 'tp' : 'ts', m[0]); p += m[0].length; }
      else if ((m = /^\s+/.exec(rest))) { put('', m[0]); p += m[0].length; }
      else if ((m = /^(->|~>)/.exec(rest))) { put('ta', m[0]); p += 2; }
      else if ((m = /^[A-Za-z_][A-Za-z0-9_-]*/.exec(rest))) {
        const w = m[0];
        put(json ? (w === 'true' || w === 'false' || w === 'null' ? 'tk' : 'ti') : kinds.includes(w) || w === 'flow' || w === 'view' || w === 'rule' || w === 'decision' || w === 'workspace' ? 'tk' : facts.includes(w) ? 'tp' : 'ti', w);
        p += w.length;
      }
      else if ((m = /^[0-9][0-9.]*/.exec(rest))) { put('tn', m[0]); p += m[0].length; }
      else { put('tx', rest[0]!); p += 1; }
    }
    const cls = marks[i + 1];
    return '<span class="ln' + (cls ? ' ' + cls : '') + '">' + (out === '' ? ' ' : out) + '</span>';
  }).join('');
}
