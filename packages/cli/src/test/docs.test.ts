/** Keeps the documentation honest: its examples are read by the real parser, and its lists match the code. */
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { ELEMENT_KINDS, NOTATION_SHAPES, QUIET_SHAPES, SHAPES, allViews, check, loadSources, loadWorkspace, parse, type Statement } from '@topologue/core';
import { EXPORT_FORMATS, exportModel } from '@topologue/interop';
import { parse as parseYaml, parseAllDocuments } from 'yaml';
import { run } from '../index.js';
import { SLOW_EXAMPLES } from './example-suite.js';

// No test reads or writes the real home folder of whoever runs them.
process.env.TOPO_HOME = '/nonexistent/topo-home';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (file: string) => readFileSync(join(repo, file), 'utf8');
const blocks = (file: string, language: string) => [...read(file).matchAll(new RegExp('```' + language + '\\n([\\s\\S]*?)```', 'g'))].map((m) => m[1]!);

const CATALOGUE_LIMIT = 21; // measured when the catalogues were added; the banking API catalogue joins many callers to many APIs

describe('documentation examples', () => {
  for (const file of ['docs/user-guide.md', 'docs/dsl.md', 'docs/guides/security-and-supply-chain.md']) {
    it(`every topo snippet in ${file} parses`, () => {
      const snippets = blocks(file, 'topo');
      assert.ok(snippets.length > 0);
      snippets.forEach((snippet, i) => {
        const errors = parse(snippet, `${file}#${i + 1}`).diagnostics.filter((d) => d.severity === 'error');
        assert.deepEqual(errors, [], `${file} snippet ${i + 1}`);
      });
    });
  }

  it('the user guide names every export format and every option', () => {
    const guide = read('docs/user-guide.md');
    for (const format of EXPORT_FORMATS) assert.ok(guide.includes(`\`${format}\``), `format ${format} is not in the user guide`);
    for (const option of ['--format', '--view', '--out', '--port', '--help']) assert.ok(guide.includes(option), option);
  });

  it('the commands in the user guide and README are real', () => {
    const commands = [...blocks('docs/user-guide.md', 'sh'), ...blocks('README.md', 'sh')].flatMap((b) => b.split('\n')).filter((l) => l.startsWith('topo export') || l.startsWith('topo serve') || l.startsWith('topo check'));
    assert.ok(commands.length > 0);
    for (const command of commands) {
      const argv = command.replace('topo ', '').replace('<format>', 'svg').replace(/<[^>]*>/g, 'x').split(/\s+/);
      let err = '';
      run([...argv.slice(0, 1), '/nowhere', ...argv.slice(2)], { out: () => {}, err: (t) => (err += t) });
      assert.doesNotMatch(err, /unknown (option|format|command)/, command);
    }
  });
});

describe('example coverage', () => {
  const used = { kinds: new Set<string>(), shapes: new Set<string>() };
  const walk = (statements: Statement[]) => {
    for (const st of statements) {
      used.shapes.add(st.type === 'relationship' ? `relationship ${st.arrow}` : st.type === 'element' && st.provides ? 'provides' : st.type);
      if (st.type === 'element') used.kinds.add(st.kind);
      if ('body' in st && st.body) walk(st.body.statements);
    }
  };
  const files = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : e.name.endsWith('.topo') ? [join(dir, e.name)] : []));
  for (const file of files(join(repo, 'examples'))) walk(parse(readFileSync(file, 'utf8')).file.statements);
  for (const doc of ['docs/user-guide.md', 'docs/dsl.md']) for (const snippet of blocks(doc, 'topo')) walk(parse(snippet).file.statements);

  it('shows every element kind in an example', () => {
    assert.deepEqual(ELEMENT_KINDS.filter((k) => !used.kinds.has(k)), []);
  });

  it('shows every statement shape in an example', () => {
    assert.deepEqual(['import', 'element', 'provides', 'field', 'property', 'relationship ->', 'relationship ~>'].filter((s) => !used.shapes.has(s)), []);
  });
});

describe('the lines the examples suggest really break their rules', () => {
  const cases: [string, string, string][] = [
    ['security-architecture', 'analyst -> payments.api "opens the case tool directly"', 'people-go-through-the-edge'],
    ['migration-roadmap', 'statements.renderer -> mainframe.records "reads old records"', 'nothing-new-leans-on-the-old'],
  ];
  for (const [name, line, rule] of cases) {
    it(`${name}: adding "${line}" makes ${rule} report it, and the example says so`, () => {
      const dir = mkdtempSync(join(tmpdir(), 'topo-rule-'));
      try {
        cpSync(join(repo, 'examples', name), dir, { recursive: true });
        const file = join(dir, 'workspace.topo');
        const text = readFileSync(file, 'utf8');
        assert.ok(text.includes(line), 'the comment in the example shows this exact line');
        assert.deepEqual(check(loadWorkspace(dir)), [], 'clean before');
        writeFileSync(file, text + `\n${line}\n`);
        const found = check(loadWorkspace(dir));
        assert.ok(found.some((d) => d.code === `rule:${rule}` && d.severity === 'warning'), found.map((d) => d.code).join(', '));
      } finally { rmSync(dir, { recursive: true, force: true }); }
    });
  }

  it('team-ownership draws its teams, their types and how they work together in a Team topology view', () => {
    const svg = exportModel(loadWorkspace(join(repo, 'examples/team-ownership')), 'svg').files['team-topology.svg']!;
    for (const text of ['Checkout team', 'Developer platform team', 'stream-aligned', 'complicated-subsystem', 'enabling', 'x-as-a-service', 'facilitating', 'collaboration']) assert.ok(svg.includes(text), `the picture says ${text}`);
    assert.match(read('SPEC.md'), /\| FR-39 \| Planned \| Part built: a \*\*Team topology\*\* view/);
  });
});

describe('every example is easy to find', () => {
  const dirs = readdirSync(join(repo, 'examples'), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(repo, 'examples', e.name, 'workspace.topo'))).map((e) => e.name);

  it('is linked in the user guide table and named on the examples page', () => {
    const guide = read('docs/user-guide.md'), page = read('docs/examples.md');
    for (const name of dirs) {
      assert.ok(guide.includes(`](../examples/${name}/workspace.topo)`), `the user guide links ${name}`);
      assert.ok(page.includes('`' + name + '`') || page.includes(`examples/${name}`), `docs/examples.md names ${name}`);
    }
  });

  it('is counted the same everywhere', () => {
    const words = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty', 'twenty-one', 'twenty-two', 'twenty-three', 'twenty-four', 'twenty-five', 'twenty-six', 'twenty-seven'];
    const word = words[dirs.length]!;
    assert.match(read('docs/user-guide.md'), new RegExp(`The \`examples\` folder has ${word} workspaces`));
    assert.match(read('docs/examples.md'), new RegExp(`has ${word} workspaces`));
    assert.match(read('README.md'), new RegExp(`${word} workspaces`));
    assert.match(read('docs/index.md'), new RegExp(`<strong>${dirs.length}</strong>`));
  });

  it('has a role table that names a real example in every row', () => {
    const guide = read('docs/user-guide.md');
    const table = guide.slice(guide.indexOf('| If you are |'), guide.indexOf('| Example | What it shows |'));
    const linked = [...table.matchAll(/\.\.\/examples\/([a-z-]+)\/workspace\.topo/g)].map((m) => m[1]!);
    for (const name of linked) assert.ok(dirs.includes(name), `${name} is an example`);
    assert.deepEqual(dirs.filter((d) => !linked.includes(d) && !['acme-payments', 'banking-platform', 'icon-catalogue'].includes(d)), [], 'every example is in the role table, apart from the ones other examples import or that are catalogues');
  });
});

describe('every example', () => {
  const dirs = readdirSync(join(repo, 'examples'), { withFileTypes: true }).filter((e) => e.isDirectory() && existsSync(join(repo, 'examples', e.name, 'workspace.topo'))).map((e) => e.name);

  it('is found', () => {
    for (const name of ['starter', 'element-kinds', 'acme-retail', 'acme-payments', 'event-driven', 'data-platform', 'api-platform', 'banking', 'banking-platform', 'federated', 'views-gallery', 'cloud-estate', 'icon-gallery', 'icon-catalogue', 'reference-architectures']) assert.ok(dirs.includes(name), name);
  });

  // Loading, checking and exporting each example in every format is most of the time the suite takes, and a test file runs on one
  // core. So the two slowest examples have a file each (examples-<name>.test.ts) and the rest share one (examples-rest.test.ts),
  // and the files run side by side. example-suite.ts is the one place that says what is tested for an example.
  it('has a file that tests each of the slowest examples, and one for all the others', () => {
    for (const name of SLOW_EXAMPLES) {
      assert.ok(dirs.includes(name), `${name} is an example`);
      assert.match(read(`packages/cli/src/test/examples-${name}.test.ts`), new RegExp(`exampleSuite\\(\\(name\\) => name === '${name}'\\)`));
    }
    assert.match(read('packages/cli/src/test/examples-rest.test.ts'), /exampleSuite\(\(name\) => !SLOW_EXAMPLES\.includes\(name\)\)/);
  });

  it('draw every system, container, datastore and person somewhere', () => {
    for (const name of dirs) {
      const model = loadWorkspace(join(repo, 'examples', name));
      const drawn = new Set(allViews(model).flatMap((v) => v.elements.map((e) => e.path)));
      const missing = [...model.elements.values()].filter((e) => (e.group === 'software' || e.group === 'actor') && !e.readOnly && !drawn.has(e.path)).map((e) => `${e.kind} ${e.path}`);
      assert.deepEqual(missing, [], `${name}: nothing draws these`);
    }
  });

  it('together use every kind of view', () => {
    const types = new Set(dirs.flatMap((name) => allViews(loadWorkspace(join(repo, 'examples', name))).map((v) => v.type)));
    assert.deepEqual([...types].sort(), ['component', 'container', 'context', 'deployment', 'dynamic', 'landscape', 'neighbourhood']);
  });
});

describe('shapes, the data model and the event catalogue', () => {
  const names = readdirSync(join(repo, 'examples'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name);
  const models = names.map((name) => loadWorkspace(join(repo, 'examples', name)));

  it('every shape that has an icon is used by an example, and is named in the DSL reference', () => {
    const used = new Set(models.flatMap((m) => [...m.elements.values()].map((e) => e.shape)));
    assert.deepEqual(SHAPES.filter((s) => !QUIET_SHAPES.has(s) && !s.startsWith('rag-') && !used.has(s)), []);
    // The four status shapes are drawn by the Compliance board, not chosen by an author, so no example needs to name them.
    const dsl = read('docs/dsl.md');
    assert.deepEqual(SHAPES.filter((s) => !dsl.includes(`\`${s}\``)), []);
  });

  it('the guide explains shapes, topo icons, the data model and the event catalogue', () => {
    const guide = read('docs/user-guide.md');
    for (const text of ['### Pick a shape', 'topo icons', 'icons --out shapes', 'Data model', 'Event catalogue', 'openapi · orders-api', 'does not include cloud vendors', '**API reference**', '**API catalogue**', '**Rules**', '**Decisions**', 'Comes from', 'icon-gallery', 'dashed boundary']) assert.ok(guide.includes(text), text);
  });

  it('the guide describes what the interactive page really has', () => {
    const guide = read('docs/user-guide.md');
    const page = exportModel(loadWorkspace(join(repo, 'examples/starter')), 'html').files['architecture.html']!;
    for (const [words, markup] of [['small overview at the bottom right of the diagram', 'id="minimap"'], ['**Overview** button hides it', 'id="overview"'], ['number between the zoom buttons', 'id="zoomlevel"'], ['pinch with two fingers', 'onpointercancel'], ['arrow keys move to the nearest box', 'neighbour'], ['your pan and zoom', 'saveBoxes']] as const) {
      assert.ok(guide.includes(words), words);
      assert.ok(page.includes(markup), markup);
    }
  });

  it('acme-retail draws both views from its OpenAPI and AsyncAPI files', () => {
    const files = exportModel(loadWorkspace(join(repo, 'examples/acme-retail')), 'svg').files;
    assert.match(files['data-model.svg']!, /orders-api/);
    assert.match(files['data-model.svg']!, /customerId: uuid \*/);
    assert.match(files['event-catalogue.svg']!, /OrderCreated/);
    assert.match(files['event-catalogue.svg']!, /order\.shipped/);
    assert.match(files['api-reference.svg']!, /Place an order from the basket/);
    assert.match(files['api-reference.svg']!, /POST \/orders/);
    assert.match(files['api-catalogue.svg']!, /served by/);
    assert.match(files['decision-log.svg']!, /ADR 0004/);
    assert.match(files['decision-log.svg']!, /Publish order events to Kafka/);
    assert.match(files['event-catalogue.svg']!, /data from/);
  });

  const crossingsIn = (pick: (name: string) => boolean) => {
    let total = 0;
    for (const model of models) {
      for (const [name, svg] of Object.entries(exportModel(model, 'svg').files)) {
        if (!pick(name)) continue;
        const runs = [...svg.matchAll(/<path d="(M [^"]+)"/g)].flatMap((m, i) => {
          const pts = [...m[1]!.matchAll(/[ML] ([\d.-]+) ([\d.-]+)/g)].map((p) => [+p[1]!, +p[2]!] as const);
          return pts.slice(1).map((b, k) => ({ i, a: pts[k]!, b }));
        });
        for (const p of runs) for (const q of runs) {
          if (p.i >= q.i || (p.a[1] === p.b[1]) === (q.a[1] === q.b[1])) continue;
          const [h, v] = p.a[1] === p.b[1] ? [p, q] : [q, p];
          if (v.a[0] > Math.min(h.a[0], h.b[0]) && v.a[0] < Math.max(h.a[0], h.b[0]) && h.a[1] > Math.min(v.a[1], v.b[1]) && h.a[1] < Math.max(v.a[1], v.b[1])) total++;
        }
      }
    }
    return total;
  };
  const catalogue = (name: string) => /^(api-catalogue|api-reference|event-catalogue|rule-catalogue|team-topology|decision-log|data-model)\.svg$/.test(name);

  it('no example has more crossings than it has now', () => {
    const total = crossingsIn((name) => !catalogue(name));
    assert.ok(total <= 90, `${total} crossings across the examples; it was 82 when this limit was set`);
  });

  it('the catalogues, which join every caller to what it calls, stay under the crossings they have now', () => {
    const total = crossingsIn(catalogue);
    assert.ok(total <= CATALOGUE_LIMIT, `${total} crossings across the catalogues; it was ${CATALOGUE_LIMIT} when this limit was set`);
  });

  it('no example draws a connector through a box', () => {
    for (const [i, model] of models.entries()) {
      for (const [file, svg] of Object.entries(exportModel(model, 'svg').files)) {
        const boxes = [...svg.matchAll(/<g class="node[^>]*>.*?<rect x="([\d.]+)" y="([\d.]+)" width="200" height="([\d.]+)"/g)].map((m) => ({ x: +m[1]!, y: +m[2]!, h: +m[3]! }));
        for (const [, d] of svg.matchAll(/<path d="(M [^"]+)"/g)) {
          const points = [...d!.matchAll(/[ML] ([\d.-]+) ([\d.-]+)/g)].map((p) => [+p[1]!, +p[2]!] as const);
          for (let k = 1; k < points.length; k++) {
            const [a, b] = [points[k - 1]!, points[k]!];
            for (const box of boxes) {
              const through = Math.max(a[0], b[0]) > box.x + 0.5 && Math.min(a[0], b[0]) < box.x + 199.5 && Math.max(a[1], b[1]) > box.y + 0.5 && Math.min(a[1], b[1]) < box.y + box.h - 0.5;
              assert.ok(!through, `${names[i]}/${file}: a connector runs through a box`);
            }
          }
        }
      }
    }
  });
});

describe('the README, the guide and the specification', () => {
  it('only link to files that exist', () => {
    for (const file of ['README.md', 'docs/user-guide.md', 'docs/dsl.md']) {
      for (const [, target] of read(file).matchAll(/\]\((?!https?:|#|mailto:)([^)#\s]+)/g)) {
        assert.ok(existsSync(resolve(repo, dirname(file), target!)), `${file} links to missing ${target}`);
      }
    }
  });

  it('agree on the Node version', () => {
    const pinned = /^nodejs (\d+)\.(\d+)/m.exec(read('.tool-versions'))!;
    assert.ok(Number(pinned[1]) > 22 || (Number(pinned[1]) === 22 && Number(pinned[2]) >= 8), '.tool-versions is older than the coverage tool needs');
    assert.equal((JSON.parse(read('package.json')) as { engines: { node: string } }).engines.node, '>=22.8');
    assert.match(read('README.md'), /22\.8 or later/);
    assert.match(read('docs/start/install.md'), /22\.8 or newer/);
    assert.match(read('AGENTS.md'), /22\.8 or later/);
  });

  it('keeps contributor instructions off the public site', () => {
    const pages = readdirSync(join(repo, 'docs'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`);
    // AGENTS.md is a file the reader writes with `topo agent install`, so the pages that explain that command may name it.
    const setsUpAssistants = ['docs/user-guide.md', 'docs/guides/ai-agents.md', 'docs/reference/cli.md'];
    for (const page of pages) assert.doesNotMatch(read(page), setsUpAssistants.includes(page) ? /pip install|mkdocs|make setup|npm run (build|coverage|e2e)|docs-requirements|pre-push|pre-commit|100% (test )?coverage/ : /pip install|mkdocs|make setup|npm run (build|coverage|e2e)|AGENTS\.md|docs-requirements|pre-push|pre-commit|100% (test )?coverage/, `${page} is for contributors; it belongs in CONTRIBUTING.md`);
    assert.ok(!existsSync(join(repo, 'docs/contribute.md')));
    assert.doesNotMatch(read('mkdocs.yml'), /contribute/i);
  });

  it('only name make targets that exist, and never in the pages an end user reads', () => {
    const makefile = read('Makefile');
    const targets = new Set([...makefile.matchAll(/^([a-z-]+):/gm)].map((m) => m[1]));
    const named = [...['README.md', 'CONTRIBUTING.md'].flatMap((f) => [...read(f).matchAll(/(?:`|^)make ([a-z-]+)/gm)])].map((m) => m[1]!);
    assert.deepEqual(named.filter((t) => !targets.has(t)), []);
    for (const target of ['help', 'setup', 'init', 'check-node', 'install', 'build', 'test', 'coverage', 'check', 'demo', 'serve', 'export', 'clean', 'hooks', 'kit']) assert.ok(targets.has(target), target);
    const contributor = new Set(['README.md']);
    for (const file of [...readdirSync(join(repo, 'docs'), { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`), 'agent-kit/README.md', 'agent-kit/steering.md']) {
      if (contributor.has(file)) continue;
      assert.doesNotMatch(read(file), /`make [a-z-]+|^make [a-z-]+|npm run topo/m, `${file} sends an end user to make or npm run`);
    }
    assert.doesNotMatch(read('README.md').split('## Contributing')[0]!, /`make [a-z]+|^make [a-z]+|npm run topo/m, 'the README tells an end user about make before Contributing');
  });

  it('keep the commands in the README accurate', () => {
    const readme = read('README.md');
    const scripts = (JSON.parse(read('package.json')) as { scripts: Record<string, string> }).scripts;
    for (const [, script] of readme.matchAll(/npm run ([a-z]+)\b/g)) assert.ok(script! in scripts, `npm run ${script}`);
    for (const dir of ['core', 'interop', 'cli', 'mcp']) assert.ok(existsSync(join(repo, 'packages', dir)), dir);
  });

  it('give every requirement a status', () => {
    const spec = read('SPEC.md');
    const defined = new Set([...spec.matchAll(/^\| (FR-\d+) \| (?!Planned|Built|Verified)/gm), ...spec.matchAll(/^- \*\*(NFR-\d+) /gm)].map((m) => m[1]!));
    const statuses = new Map([...spec.matchAll(/^\| (N?FR-\d+) \| (Planned|Built|Verified) \|/gm)].map((m) => [m[1]!, m[2]!]));
    assert.ok(defined.size >= 40, `found only ${defined.size} requirements`);
    assert.deepEqual([...defined].filter((id) => !statuses.has(id)), []);
    assert.deepEqual([...statuses.keys()].filter((id) => !defined.has(id)), []);
  });
});

describe('the browser editor in the guide', () => {
  it('shows a layout file that loads without a warning, and names the button that undoes it', () => {
    for (const doc of ['docs/user-guide.md', 'docs/dsl.md']) {
      const files = blocks(doc, 'json').filter((b) => b.includes('"views"'));
      assert.equal(files.length, 1, `${doc} shows one layout file`);
      const model = loadSources({ '/w/workspace.topo': 'system shop {\n  container web\n  container api\n}\n', '/w/topo.layout.json': files[0]! }, '/w/workspace.topo');
      assert.deepEqual(model.diagnostics.filter((d) => d.code === 'layout-file'), [], doc);
      assert.deepEqual(Object.keys(model.positions ?? {}), ['container-view'], doc);
    }
    for (const doc of ['docs/user-guide.md', 'docs/start/editor.md']) assert.ok(read(doc).includes('**Auto-arrange this diagram**') && read(doc).includes('topo.layout.json'), doc);
    assert.ok(read('docs/dsl.md').includes('`topo.layout.json`'));
    assert.match(read('AGENTS.md'), /topo\.layout\.json/);
  });

  it('says specs are edited elsewhere and reloaded, which the server does', () => {
    assert.match(read('docs/start/editor.md'), /edit them in your own tool, and the page notices the saved file/);
    assert.match(read('docs/user-guide.md'), /edit them in your own tool and the page reloads them when you save/);
  });

  it('names every tab, button and card of the page', async () => {
    const { panelHtml } = await import('../ui.js');
    const { CARDS } = await import('../editor.js');
    const guide = read('docs/user-guide.md');
    const page = panelHtml(loadWorkspace(join(repo, 'examples/starter')), false);
    for (const word of ['Details', 'Edit', 'Problems']) {
      assert.ok(guide.includes(`**${word}**`), `the guide does not name **${word}**`);
      assert.ok(page.includes(word), `the page has no ${word}`);
    }
    for (const word of ['Save to files', 'Discard', 'Undo', 'Redo', 'Autosave', 'Cheat sheet']) {
      assert.ok(guide.includes(`**${word}**`), `the guide does not name **${word}**`);
      assert.ok(page.includes(word), `the page has no ${word}`);
    }
    for (const card of CARDS) {
      assert.ok(guide.includes(`**${card.title}**`), `the guide does not name **${card.title}**`);
      assert.ok(read('docs/start/editor.md').includes(`**${card.title}**`), `the editor page does not name **${card.title}**`);
    }
  });
});

describe('the agent kit', () => {
  const kit = ['agent-kit/README.md', 'agent-kit/steering.md', 'agent-kit/skills/scan-repository/SKILL.md', 'agent-kit/skills/draw-architecture/SKILL.md', 'agent-kit/skills/check-architecture/SKILL.md', 'agent-kit/skills/write-architecture-docs/SKILL.md', 'agent-kit/skills/import-bills/SKILL.md', 'agent-kit/skills/review-compliance/SKILL.md', 'docs/guides/ai-agents.md'];

  it('has every file, and each skill names itself and says when to use it', () => {
    for (const file of kit) assert.ok(existsSync(join(repo, file)), file);
    for (const skill of ['scan-repository', 'draw-architecture', 'check-architecture', 'write-architecture-docs', 'import-bills', 'review-compliance']) {
      const text = read(`agent-kit/skills/${skill}/SKILL.md`);
      assert.match(text, new RegExp(`^---\\nname: ${skill}\\ndescription: [^\\n]*Use when[^\\n]*\\n---`));
    }
    assert.match(read('mkdocs.yml'), /guides\/ai-agents\.md/);
    assert.match(read('docs/user-guide.md'), /agent-kit/);
  });

  it('shows workspaces that load with no problems', () => {
    const snippets = kit.flatMap((file) => blocks(file, 'topo'));
    assert.ok(snippets.length >= 1);
    const dir = mkdtempSync(join(tmpdir(), 'topo-kit-'));
    try {
      for (const [i, snippet] of snippets.entries()) {
        writeFileSync(join(dir, 'workspace.topo'), snippet);
        assert.deepEqual(check(loadWorkspace(dir)).map((d) => d.message), [], `snippet ${i + 1}`);
      }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('only uses commands and options that exist, and the example folders it names', () => {
    const lines = kit.flatMap((file) => blocks(file, 'sh')).flatMap((b) => b.split('\n')).filter((l) => l.startsWith('topo '));
    assert.ok(lines.length >= 5);
    const scratch = mkdtempSync(join(tmpdir(), 'topo-kit-run-'));
    try {
      for (const line of lines) {
        let err = '';
        const words = line.replace('topo ', '').split(/\s+/).map((w) => (w.startsWith('examples/') ? join(repo, w) : w));
        // Anything written goes to a scratch folder, never into the repository.
        const argv = words.map((w, i) => (words[i - 1] === '--out' || words[i - 1] === '--against' ? join(scratch, w) : w));
        // `topo agent install` and `remove` write into the folder they run in, so run them in the scratch folder.
        if (argv[0] === 'agent' && ['install', 'remove'].includes(argv[1] ?? '')) argv.push('--dir', scratch);
        run(argv, { out: () => {}, err: (t) => (err += t) });
        assert.doesNotMatch(err, /unknown (option|format|command|item)|Unknown option|^Usage/, line);
      }
    } finally { rmSync(scratch, { recursive: true, force: true }); }
    for (const left of ['CLAUDE.md', '.claude/skills/draw-architecture', '.topologue', '.cursor', '.kiro', '.windsurf', '.clinerules', '.continue', 'GEMINI.md', '.github/prompts', '.github/copilot-instructions.md']) assert.ok(!existsSync(join(repo, left)), `running the kit's commands must not write ${left} into the repository`);
    assert.doesNotMatch(read('AGENTS.md'), /topologue:begin/, 'nor a block into AGENTS.md');
    for (const folder of kit.flatMap((file) => [...read(file).matchAll(/examples\/([a-z-]+)/g)].map((m) => m[1]!))) assert.ok(existsSync(join(repo, 'examples', folder)), folder);
  });

  it('scans with read-only commands, and never reads secrets', () => {
    const skill = read('agent-kit/skills/scan-repository/SKILL.md');
    const commands = blocks('agent-kit/skills/scan-repository/SKILL.md', 'sh').flatMap((b) => b.split('\n')).filter((l) => l.trim());
    assert.ok(commands.length >= 8);
    for (const line of commands) assert.match(line, /^(git ls-files|topo )/, `${line} is a read-only scan or a Topologue command`);
    assert.doesNotMatch(commands.join('\n'), /\b(rm|mv|curl|wget|chmod|sudo|git (push|commit|checkout|reset|clean))\b|>\s*\S|\bcat\b/, 'nothing writes, deletes or calls out');
    assert.match(skill, /Never open secrets/);
    assert.match(skill, /\.env\*/);
    assert.match(skill, /tags \[inferred\]/);
  });

  it('says how to install topo when it is missing, whichever way it was installed, and how to bring the skills up to date', () => {
    const route = ['brew install gautampachnanda101/tap/topo', 'scoop install topo', 'npm install --global @gpachnanda/topologue'];
    for (const file of kit.filter((f) => f.endsWith('steering.md') || f.endsWith('SKILL.md'))) {
      const text = read(file);
      for (const r of route) assert.ok(text.includes(r), `${file} says ${r}`);
      assert.match(text, /do not install it/, file);
    }
    for (const skill of ['scan-repository', 'draw-architecture', 'check-architecture']) assert.match(read(`agent-kit/skills/${skill}/SKILL.md`), /`topo agent check` says so, and `topo agent install` brings the skills up to date/, skill);
    assert.ok(read('docs/start/install.md').includes('brew install gautampachnanda101/tap/topo'), 'the commands are the ones on the install page');
  });

  it('names no vendor in what the agent reads, so it works with any agent', () => {
    const banned = /claude|anthropic|openai|chatgpt|gpt-|copilot|cursor|gemini|kiro|cline|windsurf|aider/i;
    // The steering and the skills are the same for every assistant. Only the pages that say where `topo agent install` puts them name the assistants.
    for (const file of kit.filter((f) => f.endsWith('steering.md') || f.endsWith('SKILL.md'))) assert.doesNotMatch(read(file), banned, file);
  });
});

describe('the colours of the site', () => {
  const css = read('docs/stylesheets/extra.css');
  const block = (selector: string) => {
    const at = css.indexOf(`${selector} {`);
    assert.ok(at >= 0, `${selector} has a rule`);
    return css.slice(at, css.indexOf('}', at));
  };
  const colour = (rule: string, name: string) => {
    const m = new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`).exec(rule);
    assert.ok(m, `${name} is a hex colour`);
    return m![1]!;
  };
  const light = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i]!, 0);
  const contrast = (a: string, b: string) => { const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x); return (hi! + 0.05) / (lo! + 0.05); };
  const root = block(':root'), paper = block('[data-md-color-scheme="default"]'), ink = block('[data-md-color-scheme="slate"]');

  it('keeps every text colour readable on its background, in both themes (WCAG AA, 4.5 to 1)', () => {
    const pairs: [string, string, string][] = [
      ['paper secondary text', colour(paper, '--md-default-fg-color--light'), colour(paper, '--md-default-bg-color')],
      ['paper links', colour(paper, '--md-typeset-a-color'), colour(paper, '--md-default-bg-color')],
      ['paper accent', colour(paper, '--md-accent-fg-color'), colour(paper, '--md-default-bg-color')],
      ['paper text', colour(paper, '--md-default-fg-color'), colour(paper, '--md-default-bg-color')],
      ['paper code', '#1a3a52', colour(paper, '--md-code-bg-color')],
      ['muted text on paper', colour(root, '--topo-muted'), colour(root, '--topo-paper')],
      ['muted text on the ink caption', colour(ink, '--topo-muted'), colour(root, '--topo-ink-2')],
      ['ink secondary text', colour(ink, '--md-default-fg-color--light'), colour(ink, '--md-default-bg-color')],
      ['ink links', colour(ink, '--md-typeset-a-color'), colour(ink, '--md-default-bg-color')],
      ['ink accent', colour(ink, '--md-accent-fg-color'), colour(ink, '--md-default-bg-color')],
      ['ink text', colour(ink, '--md-default-fg-color'), colour(ink, '--md-default-bg-color')],
      ['ink code', '#e6edf2', colour(ink, '--md-code-bg-color')],
    ];
    for (const [name, fg, bg] of pairs) assert.ok(contrast(fg, bg) >= 4.5, `${name}: ${fg} on ${bg} is ${contrast(fg, bg).toFixed(2)} to 1`);
  });

  it('uses the site colours, not the theme defaults, and draws figure captions on a dark ground in the dark theme', () => {
    const palette = read('mkdocs.yml').match(/palette:[^]*?\n\nextra_css/)![0];
    assert.equal((palette.match(/primary: custom/g) ?? []).length, 2, 'both themes drop the default indigo');
    assert.equal((palette.match(/accent: custom/g) ?? []).length, 2);
    assert.match(css, /\[data-md-color-scheme="slate"\] \.topo-frame figcaption \{[^}]*background: var\(--topo-ink-2\)/, 'a light caption ground would hide the light caption text');
    assert.match(css, /\[data-md-color-scheme="slate"\] \.md-typeset h1[^{]*\{[^}]*color: var\(--md-default-fg-color\)/, 'the page title is not dimmed in the dark theme');
    assert.match(css, /\.topo-numbers span \{[^}]*color: var\(--topo-muted\)/);
  });
});

describe('the workflow files', () => {
  for (const name of readdirSync(join(repo, '.github/workflows')).filter((n) => n.endsWith('.yml'))) {
    it(`${name} is valid YAML, so GitHub will run it`, () => {
      for (const doc of parseAllDocuments(read(`.github/workflows/${name}`))) assert.deepEqual(doc.errors.map((e) => e.message), []);
    });
  }
});

describe('the docs build installs only locked packages', () => {
  it('builds the single-file program in CI and runs it with no Node.js on the path', () => {
    const ci = read('.github/workflows/ci.yml');
    assert.match(ci, /node scripts\/build-binary\.mjs/);
    assert.match(ci, /node scripts\/smoke-binary\.mjs/);
    assert.match(ci, /npm install --no-save --ignore-scripts esbuild@[\d.]+ postject@[\w.-]+/, 'the build tools are pinned and not saved');
    const ciJob = (parseYaml(ci) as { jobs: Record<string, { strategy: { matrix: { os: string[]; node: number[]; include: { os: string; node: string }[] } }; steps: { uses?: string; with?: Record<string, unknown> }[] }> }).jobs.binary!;
    assert.deepEqual(ciJob.strategy.matrix.os, ['ubuntu-latest', 'macos-latest', 'windows-latest']);
    assert.deepEqual(ciJob.strategy.matrix.include, [{ os: 'macos-15-intel', node: '22.24.0' }], 'the Intel Mac program is built and run with the Node.js version macOS accepts');
    assert.equal(ciJob.steps.find((step) => step.uses?.startsWith('actions/setup-node'))!.with!['node-version'], '${{ matrix.node }}', 'the matrix decides the Node.js version');
    assert.match(read('scripts/smoke-binary.mjs'), /once\('exit'[^]*server\.kill\(\);\s*await ended;[^]*maxRetries/, 'the server has ended before its folder is deleted, which Windows needs');
    assert.match(read('scripts/smoke-binary.mjs'), /PATH: process\.platform === 'win32' \? [^:]+ : '\/usr\/bin:\/bin'/);
  });

  it('checks a release tag, makes the program report it, and tells the workflow what kind of release it is', () => {
    const script = join(repo, 'scripts/set-release-version.mjs');
    const version = (JSON.parse(read('packages/cli/package.json')) as { version: string }).version;
    const check = (tag: string) => spawnSync(process.execPath, [script, tag, '--check'], { encoding: 'utf8' });
    assert.equal(check(`v${version}`).stdout, `version=${version}\nprerelease=false\ndisttag=latest\n`);
    assert.equal(check(`v${version}-alpha.1`).stdout, `version=${version}-alpha.1\nprerelease=true\ndisttag=alpha\n`);
    assert.equal(check(`v${version}-rc.2`).stdout, `version=${version}-rc.2\nprerelease=true\ndisttag=rc\n`);
    assert.equal(check(`v${version}-beta`).stdout.split('\n')[2], 'disttag=beta');
    for (const bad of ['', '0.1.0', 'v1', `v${version}-`, `v${version}+x`, `v${version}-1`, `v${version}-Alpha.1`, `v${version}-RC.2`, `v${version}-gamma.1`, 'v9.9.9', 'v9.9.9-alpha.1']) {
      const result = check(bad);
      assert.equal(result.status, 1, bad);
      assert.match(result.stderr, /bad tag|does not match packages\/cli\/package\.json/, bad);
    }
    const bare = spawnSync(process.execPath, [script], { encoding: 'utf8' });
    assert.equal(bare.status, 1, 'no tag at all is refused');
    assert.match(bare.stderr, /bad tag undefined/);
    // Without --check it rewrites the version the program reports, in the file it is given.
    const copy = mkdtempSync(join(tmpdir(), 'topo-release-'));
    try {
      const kit = join(copy, 'kit.ts');
      writeFileSync(kit, `// x\nexport const VERSION = "${version}";\nexport const KIT = {};\n`);
      const run = spawnSync(process.execPath, [script, `v${version}-alpha.3`, '--kit', kit], { encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
      assert.equal(readFileSync(kit, 'utf8'), `// x\nexport const VERSION = "${version}-alpha.3";\nexport const KIT = {};\n`);
      const none = spawnSync(process.execPath, [script, `v${version}`], { encoding: 'utf8' });
      assert.equal(none.status, 1);
      assert.match(none.stderr, /say which file to rewrite: --kit/);
      writeFileSync(kit, '// no version here\n');
      const bad = spawnSync(process.execPath, [script, `v${version}`, '--kit', kit], { encoding: 'utf8' });
      assert.equal(bad.status, 1);
      assert.match(bad.stderr, /has no VERSION/);
    } finally { rmSync(copy, { recursive: true, force: true }); }
  });

  it('releases through GitHub, the Homebrew tap, the Scoop bucket and npm, and the install page says how to use each', () => {
    const release = read('.github/workflows/release.yml');
    const brew = read('packaging/homebrew/topo.rb'), scoop = read('packaging/scoop/topo.json');
    // Every platform in the release has an archive the formula or the manifest names, and the workflow fills every placeholder.
    const labels = [...release.matchAll(/label: (\w+),/g)].map((m) => m[1]!);
    assert.deepEqual(labels, ['Linux_x86_64', 'Linux_arm64', 'Darwin_x86_64', 'Darwin_arm64', 'Windows_x86_64']);
    for (const label of labels.filter((l) => !l.startsWith('Windows'))) assert.ok(brew.includes(`topo_${label}.tar.gz`), label);
    assert.ok(scoop.includes('topo_Windows_x86_64.zip'));
    for (const placeholder of new Set([...brew.matchAll(/__[A-Z0-9_]+__/g), ...scoop.matchAll(/__[A-Z0-9_]+__/g)].map((m) => m[0]))) assert.ok(release.includes(placeholder), `the release workflow never fills ${placeholder}`);
    assert.doesNotThrow(() => JSON.parse(scoop.replaceAll('__', 'x')));
    assert.match(brew, /license "BUSL-1\.1"/);
    assert.match(release, /node scripts\/set-release-version\.mjs "\$TAG"/, 'the tag is checked against the version');
    assert.match(release, /--prerelease/, 'an alpha is a GitHub pre-release');
    // A pre-release is a version, not a second package: the tap and the bucket have one topo, and an alpha is its newest version until a stable one replaces it.
    assert.doesNotMatch(release, /topo-alpha|TopoAlpha|__OTHER__/, 'there is no separate package for a pre-release');
    assert.match(release, /name=topo; class=Topo/);
    assert.doesNotMatch(brew, /conflicts_with|__OTHER__/, 'nothing to conflict with');
    assert.match(brew, /class __CLASS__ < Formula/);
    assert.match(release, /--provenance --tag "\$dist"/, 'a pre-release goes under its own npm tag');
    // While npm holds no stable version, the newest pre-release is what a plain install gets. After a stable one, a pre-release never takes latest from it.
    assert.match(release, /npm view "\$name" versions --json/, 'the workflow asks npm whether a stable version exists');
    assert.match(release, /if \[ "\$stable" = no \]; then dist=latest; fi/, 'only then does a pre-release go under latest');
    assert.match(release, /node scripts\/smoke-binary\.mjs[^]*upload-artifact/, 'each program is smoke-tested before it is attached');
    assert.doesNotMatch(release, /NPM_TOKEN|NODE_AUTH_TOKEN/, 'npm uses trusted publishing, so no token is stored');
    assert.match(release, /id-token: write[^]*npm publish \.\/npm-package --access public --provenance/, 'npm is published with an identity and provenance');
    assert.match(release, /npm 11\.5\.1 or newer/);
    assert.match(release, /HOMEBREW_TAP_GITHUB_TOKEN is not set; skipping the tap/);
    assert.match(release, /SCOOP_BUCKET_GITHUB_TOKEN \|\| secrets\.HOMEBREW_TAP_GITHUB_TOKEN/, 'one token can serve both the tap and the bucket');
    assert.match(release, /SCOOP_BUCKET_GITHUB_TOKEN is not set[^\n]*skipping the bucket/);
    assert.match(release, /dry_run:[^]*default: true/, 'a manual run publishes nothing unless asked');
    const build = (parseYaml(release) as { jobs: Record<string, { strategy: { 'fail-fast': boolean; matrix: { include: { label: string; node: number | string }[] } }; steps: { uses?: string; with?: Record<string, unknown> }[] }> }).jobs.build!;
    assert.equal(build.strategy['fail-fast'], false, 'one platform failing does not hide the others');
    assert.deepEqual(Object.fromEntries(build.strategy.matrix.include.map((entry) => [entry.label, entry.node])), { Linux_x86_64: 24, Linux_arm64: 24, Darwin_x86_64: '22.24.0', Darwin_arm64: 24, Windows_x86_64: 24 }, 'each platform is built with the Node.js version that was proven to run, the Intel Mac one pinned exactly');
    assert.equal(build.steps.find((step) => step.uses?.startsWith('actions/setup-node'))!.with!['node-version'], '${{ matrix.node }}');

    const jobs = (parseYaml(release) as { jobs: Record<string, { if?: string; steps: { name?: string; env?: Record<string, string> }[] }> }).jobs;
    for (const job of ['publish', 'npm']) assert.equal(jobs[job]!.if, undefined, `${job} always runs, so a manual run rehearses it`);
    // Checking out cleans the workspace, which deletes dist/ and the checksums in it. The first release was published with empty checksums because of that.
    const publishSteps = (parseYaml(release) as { jobs: Record<string, { steps: { name?: string; uses?: string }[] }> }).jobs.publish!.steps;
    const at = (match: (st: { name?: string; uses?: string }) => boolean) => publishSteps.findIndex(match);
    assert.ok(at((st) => st.uses?.startsWith('actions/checkout') === true) < at((st) => st.name?.startsWith('Collect the files') === true), 'checkout comes before the checksums are made');
    assert.equal(publishSteps.filter((st) => st.uses?.startsWith('actions/checkout')).length, 1, 'and nothing cleans the workspace afterwards');
    assert.match(release, /grep -Eq 'sha256 ""' "Formula/, 'a formula with an empty checksum stops the release');
    assert.match(release, /grep -Eq '"hash": ""' "bucket/, 'and so does a manifest');
    const rehearsing = "${{ github.event_name == 'workflow_dispatch' && inputs.dry_run }}";
    for (const [job, step] of [['publish', 'Publish the GitHub release'], ['publish', 'Update the Homebrew tap'], ['publish', 'Update the Scoop bucket'], ['npm', 'Publish with provenance']] as const) {
      assert.equal(jobs[job]!.steps.find((s) => s.name?.startsWith(step))!.env!.REHEARSE, rehearsing, `${step} knows when it is a rehearsal`);
    }
    assert.match(release, /gh release create "\$draft" --draft/, 'a rehearsal uploads to a draft release');
    assert.match(release, /trap '[^']*gh release delete[^']*--cleanup-tag[^']*' EXIT/, 'and removes it however the step ends');
    assert.equal((release.match(/git push --dry-run/g) ?? []).length, 2, 'a rehearsal checks the tap and the bucket would accept a push, and pushes nothing');
    assert.match(release, /ruby -c/);
    assert.match(release, /jq -e \. /);
    assert.match(release, /npm publish \.\/npm-package --access public --dry-run --tag/, 'a rehearsal asks npm what it would publish');
    // The npm job signs in with the workflow's own identity. A registry-url on setup-node writes an .npmrc that names a placeholder
    // token, and the publish then fails with a 404 instead of using that identity. The repository that publishes this way works without it.
    const npmJob = (parseYaml(release) as { jobs: Record<string, { steps: { uses?: string; with?: Record<string, unknown> }[] }> }).jobs.npm!;
    const setupNode = npmJob.steps.find((st) => st.uses?.startsWith('actions/setup-node'));
    assert.ok(setupNode, 'the npm job sets up Node.js');
    assert.equal(setupNode!.with?.['registry-url'], undefined, 'no placeholder token is written for npm');
    assert.match(release, /npm publish \.\/npm-package --access public --provenance --tag "\$dist" --registry https:\/\/registry\.npmjs\.org --ignore-scripts/, 'the registry is named, and no script of the package runs');
    assert.match(release, /only a tag, or a manual run with dry_run off, publishes/, 'the workflow says what is and is not published');
    assert.match(release, /gh release edit "\$TAG" --prerelease="\$pre"/, 'a re-run sets the kind of release');
    assert.match(release, /git\/ref\/tags\/\$\{TAG\}[^]*does not exist/, 'a manual run needs a tag that exists');
    assert.equal((release.match(/git diff --cached --quiet/g) ?? []).length, 2, 'the tap and the bucket tell nothing-to-commit from a failed push');
    assert.doesNotMatch(release, /git push \|\|/, 'a rejected push is not reported as success');
    assert.match(release, /::warning::\$name is not on npm yet/, 'a missing first npm version warns and does not fail the release');
    assert.match(release, /needs write access to that repository/, 'a token without access says so');
    assert.match(read('CONTRIBUTING.md'), /--no-flush-bytecode/, 'the flag is explained');
    assert.ok(read('package.json').includes('--no-flush-bytecode'));
    assert.match(read('SPEC.md'), /npx @gpachnanda\/topologue/);
    assert.doesNotMatch(read('SPEC.md'), /npx topologue/);
    assert.match(release, /gautampachnanda101\/homebrew-tap/);
    assert.match(release, /gautampachnanda101\/scoop-bucket/);
    const install = read('docs/start/install.md');
    for (const line of ['brew install gautampachnanda101/tap/topo', 'scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket', 'scoop install topo', 'npm install --global @gpachnanda/topologue']) assert.ok(install.includes(line), line);
    assert.doesNotMatch(install, /topo-alpha/, 'a pre-release is a version of topo, not another package');
    assert.doesNotMatch(install, /No release is published yet|has not been published yet/, 'a pre-release is published');
    assert.match(install, /pre-release/, 'the page says what is published');
    assert.match(install, /topo --version[^]*0\.1\.0-alpha/, 'the page shows what the version looks like');
    assert.ok(install.includes('npx @gpachnanda/topologue examples --out playground'), 'the page says how to run it without installing');
    assert.match(read('scripts/build-binary.mjs'), /bin: \{ topo: 'topo\.cjs' \}/, 'the npm package has one program, so npx knows which to run');
    const builder = read('scripts/build-binary.mjs');
    assert.match(builder, /main: 'topologue\.cjs'/, 'the npm package can be required as a library, which draws from text');
    assert.match(builder, /files: \['topo\.cjs', 'topologue\.cjs', 'LICENSE'\]/, 'and the library is in the package');
    assert.match(read('.github/workflows/release.yml'), /require\('\.\/npm-package'\)[^\n]*render/, 'the workflow checks that the package draws before it publishes');
    assert.match(read('CONTRIBUTING.md'), /Trusted Publisher[^]*no npm token is stored/, 'the release steps say how npm is set up');
    const boot = read('scripts/bootstrap-npm.sh');
    assert.match(boot, /set-release-version\.mjs/, 'the first npm version is built as the workflow builds it');
    assert.match(boot, /build-binary\.mjs --npm/, 'from the same package the workflow publishes');
    assert.match(boot, /--dry-run/, 'it can be tried without publishing');
    assert.match(boot, /npm publish[^\n]*--access public --tag/, 'under the pre-release tag, so a plain install never picks it up');
    assert.doesNotMatch(boot, /--provenance/, 'provenance only works from the workflow, so the first version has none');
    assert.match(read('CONTRIBUTING.md'), /scripts\/bootstrap-npm\.sh/, 'CONTRIBUTING tells you to run it');
  });

  it('pins every package in docs-requirements.txt, with hashes, and the workflow demands them', () => {
    const lock = read('docs-requirements.lock');
    for (const line of read('docs-requirements.txt').split('\n').filter((l) => /==/.test(l))) {
      assert.ok(lock.includes(line.trim() + ' \\\n    --hash=sha256:'), `${line} is locked with hashes`);
    }
    const unhashed = lock.split('\n').filter((l) => /^[a-z0-9-]+==/.test(l) && !l.endsWith('\\'));
    assert.deepEqual(unhashed, []);
    assert.match(read('.github/workflows/docs.yml'), /pip install --require-hashes --only-binary=:all: -r docs-requirements\.lock/);
  });
});

describe('the pre-push hook', () => {
  it('is executable and runs the build and the same coverage gate as the pull request', () => {
    assert.ok((statSync(join(repo, '.githooks/pre-push')).mode & 0o111) !== 0, 'the hook must be executable');
    const text = read('.githooks/pre-push');
    assert.match(text, /^#!\/bin\/sh/);
    assert.match(text, /npm run build/);
    assert.match(text, /npm run coverage/);
    assert.match(read('.github/workflows/ci.yml'), /npm run coverage/, 'CI runs the command the hook runs');
  });

  it('is described where the hooks are switched on', () => {
    assert.match(read('Makefile'), /pre-push/);
    assert.match(read('README.md'), /pre-push hook/);
    assert.match(read('CONTRIBUTING.md'), /pre-push check/);
  });
});

describe('the pre-commit hook', () => {
  const hook = join(repo, '.githooks/pre-commit');

  it('is executable and runs the build and the tests', () => {
    assert.ok((statSync(hook).mode & 0o111) !== 0, 'the hook must be executable');
    const text = read('.githooks/pre-commit');
    assert.match(text, /^#!\/bin\/sh/);
    assert.match(text, /npm run build/);
    assert.match(text, /npm test/);
  });

  it('is switched on by make setup and make hooks', () => {
    const makefile = read('Makefile');
    assert.match(makefile, /^setup: [^#\n]*\bhooks\b/m);
    assert.match(makefile, /git config core\.hooksPath \.githooks/);
    assert.match(read('README.md'), /pre-commit hook/);
  });

  it('stops a commit that holds a secret-looking file, and lets a clean one through to the build', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-hook-'));
    try {
      const git = (...args: string[]) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_SYSTEM: '/dev/null' } });
      git('init', '-q');
      mkdirSync(join(dir, 'bin'));
      writeFileSync(join(dir, 'bin/npm'), '#!/bin/sh\necho "$@" >> "$PWD/npm.log"\n', { mode: 0o755 });
      const run = () => spawnSync(hook, [], { cwd: dir, encoding: 'utf8', env: { ...process.env, PATH: `${join(dir, 'bin')}:${process.env.PATH}` } });

      writeFileSync(join(dir, '.env'), 'X=1\n');
      writeFileSync(join(dir, '.env.example'), 'X=\n');
      git('add', '.env', '.env.example');
      const stopped = run();
      assert.equal(stopped.status, 1);
      assert.match(stopped.stdout, /look like secrets[\s\S]*\.env\n/);
      assert.doesNotMatch(stopped.stdout, /\.env\.example/);
      assert.equal(existsSync(join(dir, 'npm.log')), false, 'nothing runs after a secret is found');

      git('reset', '-q', '.env');
      const passed = run();
      assert.equal(passed.status, 0, passed.stderr);
      assert.deepEqual(readFileSync(join(dir, 'npm.log'), 'utf8').trim().split('\n'), ['run build --silent', 'test --silent']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('every export format says what to do with its files', () => {
  it('has a step in the guide page, in the user guide and in the command', () => {
    const page = read('docs/guides/use-your-exports.md'), guide = read('docs/user-guide.md');
    let said = '';
    run(['formats'], { out: (t) => (said += t), err: () => undefined });
    for (const format of EXPORT_FORMATS) {
      assert.ok(new RegExp('`' + format + '`').test(page), `use-your-exports.md names ${format}`);
      assert.ok(new RegExp('`' + format + '`').test(guide.slice(guide.indexOf('### What to do with the files'))), `the user guide says what to do with ${format}`);
      assert.ok(said.split('\n').some((l) => l.startsWith(format.padEnd(12) + ' ')), `topo formats says it for ${format}`);
    }
  });

  it('is in the site menu and linked from the format pages', () => {
    assert.match(read('mkdocs.yml'), /guides\/use-your-exports\.md/);
    for (const f of ['docs/guides/exports.md', 'docs/reference/formats.md', 'docs/reference/cli.md']) assert.match(read(f), /use-your-exports\.md/, f);
  });

  it('keeps the rule that docs, help and tests change with the code', () => {
    assert.match(read('AGENTS.md'), /`--help` text, `docs\/user-guide\.md` and the public docs site/);
  });
});

describe('notation shapes are documented and shown', () => {
  it('the language reference and the user guide name every one, and an example draws every one', () => {
    const gallery = read('examples/icon-gallery/workspace.topo');
    for (const shape of NOTATION_SHAPES) {
      assert.ok(read('docs/dsl.md').includes(`\`${shape}\``), `${shape} is not in the language reference`);
      assert.ok(read('docs/user-guide.md').includes(`\`${shape}\``), `${shape} is not in the user guide`);
      assert.ok(gallery.includes(`shape ${shape}\n`), `${shape} is not drawn in the icon-gallery example`);
    }
  });
});

describe('the pages read the same on GitHub as on the site', () => {
  // GitHub shows a page as plain Markdown. A tab (=== "x") or a note (!!! kind) is MkDocs-only, and shows up there as stray text with broken code blocks.
  const pages = (dir: string): string[] => readdirSync(join(repo, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : []));
  it('use no tabs and no notes that only the site understands', () => {
    const bad = [...pages('docs'), 'README.md', 'CONTRIBUTING.md'].flatMap((page) => read(page).split('\n').map((line, i) => ({ page, line, n: i + 1 })).filter(({ line }) => /^(=== "|!!! |\?\?\? )/.test(line)).map(({ page, n }) => `${page}:${n}`));
    assert.deepEqual(bad, []);
  });
});

describe('the architecture pages are drawn from the workspace beside them', () => {
  it('has no problems, and the committed pages match a fresh export byte for byte', () => {
    const out = mkdtempSync(join(tmpdir(), 'topo-arch-'));
    try {
      const run = spawnSync(process.execPath, [join(repo, 'packages/cli/dist/bin.js'), 'export', join(repo, 'docs/architecture'), '--format', 'markdown', '--out', out], { encoding: 'utf8' });
      assert.equal(run.status, 0, run.stderr);
      const front = '---\ntitle: How Topologue is built\ndescription: Topologue\'s own architecture, written in Topo and drawn by Topologue.\n---\n\n';
      assert.equal(read('docs/architecture/index.md'), front + readFileSync(join(out, 'architecture.md'), 'utf8'), 'export again, then put the front matter and architecture.md in docs/architecture/index.md');
      for (const image of readdirSync(join(out, 'images'))) {
        assert.equal(readFileSync(join(repo, 'docs/architecture/images', image), 'utf8'), readFileSync(join(out, 'images', image), 'utf8'), image);
      }
      assert.deepEqual(readdirSync(join(repo, 'docs/architecture/images')).sort(), readdirSync(join(out, 'images')).sort());
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
});

describe('the first run is explained', () => {
  it('says that topo serve makes the workspaces folder when there is nothing yet', () => {
    assert.match(read('docs/reference/cli.md'), /first run makes `~\/\.topo\/workspaces`/);
    assert.match(read('docs/user-guide.md'), /first `topo serve` makes that folder/);
  });
});

describe('the guide shows what a new workspace starts as', () => {
  it('prints the file the New workspace form writes, and that file loads without errors', async () => {
    const { newWorkspaceSource } = await import('../serve.js');
    const text = newWorkspaceSource('my-shop', 'My shop');
    assert.ok(read('docs/user-guide.md').includes(text.trimEnd()), 'the guide shows the starter');
    const dir = mkdtempSync(join(tmpdir(), 'topo-starter-'));
    try {
      writeFileSync(join(dir, 'workspace.topo'), text);
      assert.deepEqual(loadWorkspace(dir).diagnostics.filter((d) => d.severity === 'error'), []);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('the team topology guide says how the picture reads', () => {
  it('names the colours and the line styles the picture uses', () => {
    const guide = read('docs/user-guide.md');
    for (const word of ['yellow', 'blue', 'purple', 'pink', 'heavy', 'dotted']) assert.match(guide, new RegExp(`\\b${word}\\b`), word);
  });
});

describe('no page says a command is missing when it exists', () => {
  it('does not say that topo check is missing', () => {
    const pages = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? pages(join(dir, e.name)) : e.name.endsWith('.md') ? [join(dir, e.name)] : []));
    for (const file of pages(join(repo, 'docs'))) {
      assert.doesNotMatch(readFileSync(file, 'utf8'), /no `topo check`|`topo check` (command )?yet|has no command that fails a build/i, file);
    }
  });
});

describe('the front page does not claim more than has been checked', () => {
  it('says how many formats a real tool has accepted next to the count of formats', () => {
    const index = read('docs/index.md');
    const status = read('docs/reference/status.md');
    assert.match(index, /<strong>38<\/strong><span>formats supported[^<]*24 are verified in real tools; 14 are awaiting user feedback/);
    assert.match(status, /24 of the 38 formats are verified in a real tool/);
  });
});

describe('the front page helps a new visitor start', () => {
  const index = read('docs/index.md');
  it('shows the install command from the install page, ready to copy', () => {
    const command = 'brew install gautampachnanda101/tap/topo';
    assert.ok(read('docs/start/install.md').includes(command), 'the install page gives the same command');
    assert.ok(index.includes('```sh\n' + command + '\n```'), 'the front page has it in a code block, which the site gives a copy button');
    assert.ok(index.indexOf(command) < index.indexOf('class="topo-frame"'), 'it comes before the pictures');
  });
  it('links to the other ways to install at headings that exist', () => {
    const install = read('docs/start/install.md');
    for (const heading of ['Scoop (Windows)', 'npm (needs Node.js 22.8 or newer)', 'Download the file']) assert.ok(install.includes(`### ${heading}`), heading);
    for (const anchor of ['scoop-windows', 'npm-needs-nodejs-228-or-newer', 'download-the-file']) assert.ok(index.includes(`start/install/#${anchor}`), anchor);
  });
  it('says plainly that it is a pre-release under BUSL-1.1 and not open source, and links the release notes', () => {
    assert.match(index, /Pre-release[^\n]*alpha/);
    assert.match(index, /BUSL-1\.1/);
    assert.match(index, /not open source/i);
    assert.match(index, /href="https:\/\/github\.com\/gautampachnanda101\/topologue\/releases"/);
    assert.match(read('LICENSE'), /Business Source License/);
  });
  it('shows a picture of the real editor, with a description, and starts from tasks whose pages exist', () => {
    assert.ok(existsSync(join(repo, 'docs/assets/editor.png')));
    assert.match(index, /<img src="assets\/editor\.png" alt="The Topologue editor[^"]{40,}"/);
    assert.match(index, /## Start from what you want to do/);
    const section = index.slice(index.indexOf('## Start from what you want to do'), index.indexOf('## A taste of the language'));
    const links = [...section.matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)].map((m) => m[1]!);
    assert.ok(links.length >= 7);
    for (const link of links) assert.ok(existsSync(join(repo, 'docs', link)), link);
  });
});
