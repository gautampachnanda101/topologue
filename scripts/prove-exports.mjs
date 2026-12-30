#!/usr/bin/env node
// Proves the exports: writes every example in every format and gives each file to a real tool that reads that format.
// "verified" means the tool accepted the file. A format with no tool here is listed as "not verified", never skipped quietly.
//
//   npm install --no-save --ignore-scripts @backstage/catalog-model@1.10.4 @dbml/core@13.1.1 bpmn-moddle@10.4.0 vega@6.4.3 vega-lite@6.5.0 @viz-js/viz@3.32.0 nomnoml@1.7.0 pdfjs-dist@6.5.438 pngjs@7.0.0 mammoth@1.13.1 ajv@8.20.0 yaml@2.9.1
//   node scripts/prove-exports.mjs [--examples acme-retail,banking] [--json report.json]
//
// The tools are not dependencies of Topologue: they are only installed to run this check.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const option = (name) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : undefined; };
const examples = (option('--examples') ?? readdirSync(join(repo, 'examples')).filter((d) => !d.startsWith('.') && statSync(join(repo, 'examples', d)).isDirectory()).join(',')).split(',');

const bin = join(repo, 'packages/cli/dist/bin.js');
const files = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : [join(dir, e.name)]));
const text = (f) => readFileSync(f, 'utf8');

/** Loads a tool, or says it is missing so the format is reported as not verified. */
const tool = async (name) => { try { return await import(name); } catch { return undefined; } };
const need = (module, name) => { if (!module) throw Object.assign(new Error(`${name} is not installed`), { missing: true }); return module; };

const [catalog, yaml, dbml, bpmn, vega, vegaLite, viz, nomnoml, pdfjs, pngjs, mammoth, ajv] = await Promise.all(
  ['@backstage/catalog-model', 'yaml', '@dbml/core', 'bpmn-moddle', 'vega', 'vega-lite', '@viz-js/viz', 'nomnoml', 'pdfjs-dist/legacy/build/pdf.mjs', 'pngjs', 'mammoth', 'ajv'].map(tool),
);
const dflt = (m) => m?.default ?? m;


/** Where each program lives in the check image and on the CI runner. Fixed, so a program earlier on PATH is never run. */
const PROGRAMS = {
  java: '/usr/bin/java', pdflatex: '/usr/bin/pdflatex', 'rsvg-convert': '/usr/bin/rsvg-convert',
  d2: '/usr/local/bin/d2', goat: '/usr/local/bin/goat', svgbob: '/usr/local/bin/svgbob', structurizr: '/opt/structurizr/structurizr.sh',
  actdiag: '/opt/diag/bin/actdiag', seqdiag: '/opt/diag/bin/seqdiag', blockdiag: '/opt/diag/bin/blockdiag', nwdiag: '/opt/diag/bin/nwdiag',
};
/** Runs a program on a file. A program that is not installed counts as "tool missing", not as a pass. */
const run = (cmd, argv, opts = {}) => {
  const path = PROGRAMS[cmd];
  if (!path || !existsSync(path)) throw Object.assign(new Error(`${cmd} is not installed`), { missing: true });
  // A Java program whose jar file is not there counts as missing too.
  const jar = argv[argv.indexOf('-jar') + 1];
  if (argv.includes('-jar') && !existsSync(jar)) throw Object.assign(new Error(`${jar} is not installed`), { missing: true });
  const r = spawnSync(path, argv, { encoding: 'utf8', timeout: 120000, ...opts });
  // macOS ships a java that only says Java is not installed.
  if (/Unable to locate a Java Runtime/.test(r.stderr ?? '')) throw Object.assign(new Error('Java is not installed'), { missing: true });
  return r;
};
const cli = (name, match, cmd, argv, { stdin, bad, want } = {}) => ({ tool: name, match, check(f) {
  const r = run(cmd, argv(f), stdin ? { input: readFileSync(f) } : {});
  const out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  if (r.status !== 0 || (bad && bad.test(out)) || (want && !want.test(r.stdout ?? ''))) throw new Error(out.trim().split('\n')[0] || `exit ${r.status}`);
} });

/** For each format: the tool that reads it, and a function that throws when the tool rejects a file. */
const CHECKS = {
  backstage: { tool: '@backstage/catalog-model', match: /catalog-info\.yaml$/, async check(f, ctx) {
    const cm = dflt(need(catalog, '@backstage/catalog-model')), { parseAllDocuments } = need(yaml, 'yaml');
    const docs = parseAllDocuments(text(f)).map((d) => d.toJS());
    const policies = [new cm.SchemaValidEntityPolicy(), new cm.FieldFormatEntityPolicy(), new cm.NoForeignRootFieldsEntityPolicy()];
    const known = new Set();
    for (const e of docs) {
      cm.entityEnvelopeSchemaValidator()(e);
      for (const p of policies) if (!(await p.enforce(e))) throw new Error(`${e.kind} ${e.metadata?.name} rejected by ${p.constructor.name}`);
      const ref = cm.stringifyEntityRef(e);
      if (known.has(ref)) throw new Error(`duplicate ${ref}`);
      known.add(ref);
    }
    ctx.catalogs.set(ctx.example, { docs, known, cm });
  } },
  svg: cli('rsvg-convert', /\.svg$/, 'rsvg-convert', (f) => ['-o', join(tmpdir(), 'rsvg-out.png'), f]),
  png: { tool: 'pngjs', match: /\.png$/, check(f) { const { PNG } = dflt(need(pngjs, 'pngjs')); const p = PNG.sync.read(readFileSync(f)); if (!(p.width > 0 && p.height > 0)) throw new Error('empty image'); } },
  pdf: { tool: 'pdf.js', match: /\.pdf$/, async check(f) {
    const doc = await need(pdfjs, 'pdfjs-dist').getDocument({ data: new Uint8Array(readFileSync(f)), verbosity: 0 }).promise;
    if (doc.numPages < 1) throw new Error('no pages'); await doc.getPage(1);
  } },
  docx: { tool: 'mammoth', match: /\.docx$/, async check(f) {
    const r = await dflt(need(mammoth, 'mammoth')).extractRawText({ path: f });
    if (r.messages.some((m) => m.type === 'error')) throw new Error(r.messages[0].message); if (!r.value.trim()) throw new Error('no text');
  } },
  dbml: { tool: '@dbml/core', match: /\.dbml$/, check(f) { dflt(need(dbml, '@dbml/core')).Parser.parse(text(f), 'dbml'); } },
  bpmn: { tool: 'bpmn-moddle', match: /\.bpmn$/, async check(f) {
    const BpmnModdle = need(bpmn, 'bpmn-moddle').BpmnModdle; const { warnings } = await new BpmnModdle().fromXML(text(f));
    if (warnings.length) throw new Error(warnings[0].message);
  } },
  vega: { tool: 'vega', match: /\.vg\.json$/, check(f) { dflt(need(vega, 'vega')).parse(JSON.parse(text(f))); } },
  vegalite: { tool: 'vega-lite', match: /\.vl\.json$/, check(f) { const v = need(vegaLite, 'vega-lite'); dflt(need(vega, 'vega')).parse(v.compile(JSON.parse(text(f))).spec); } },
  graphviz: { tool: '@viz-js/viz', match: /\.dot$/, async check(f) { const v = await need(viz, '@viz-js/viz').instance(); const out = v.renderString(text(f), { format: 'svg' }); if (!out.includes('<svg')) throw new Error('no drawing'); } },
  plantuml: cli('PlantUML', /\.puml$/, 'java', () => ['-jar', '/opt/plantuml.jar', '-failfast2', '-tsvg', '-pipe'], { stdin: true, bad: /Syntax Error|ERROR/ }),
  c4plantuml: cli('PlantUML', /\.c4\.puml$/, 'java', () => ['-jar', '/opt/plantuml.jar', '-failfast2', '-tsvg', '-pipe'], { stdin: true, bad: /Syntax Error|ERROR/ }),
  ditaa: cli('ditaa', /\.ditaa$/, 'java', (f) => ['-jar', '/usr/share/ditaa/ditaa.jar', f, join(tmpdir(), 'ditaa-out.png')]),
  actdiag: cli('actdiag', /\.actdiag$/, 'actdiag', (f) => ['-T', 'svg', '-o', join(tmpdir(), 'diag-out.svg'), f]),
  seqdiag: cli('seqdiag', /\.seqdiag$/, 'seqdiag', (f) => ['-T', 'svg', '-o', join(tmpdir(), 'diag-out.svg'), f]),
  blockdiag: cli('blockdiag', /\.blockdiag$/, 'blockdiag', (f) => ['-T', 'svg', '-o', join(tmpdir(), 'diag-out.svg'), f]),
  nwdiag: cli('nwdiag', /\.nwdiag$/, 'nwdiag', (f) => ['-T', 'svg', '-o', join(tmpdir(), 'diag-out.svg'), f]),
  d2: cli('d2', /\.d2$/, 'd2', (f) => [f, join(tmpdir(), 'd2-out.svg')]),
  goat: cli('goat', /\.goat$/, 'goat', () => [], { stdin: true, want: /<svg/ }),
  svgbob: cli('svgbob', /\.bob$/, 'svgbob', (f) => [f], { want: /<svg/ }),
  structurizr: cli('Structurizr CLI', /workspace\.dsl$/, 'structurizr', (f) => ['validate', '-workspace', f]),
  tikz: cli('pdflatex', /\.tex$/, 'pdflatex', (f) => ['-interaction=nonstopmode', '-halt-on-error', `-output-directory=${tmpdir()}`, f]),
  nomnoml: { tool: 'nomnoml', match: /\.nomnoml$/, check(f) { dflt(need(nomnoml, 'nomnoml')).renderSvg(text(f)); } },
  jsonschema: { tool: 'ajv', match: /schemas\.json$/, check(f) {
    const Ajv = dflt(need(ajv, 'ajv')); const a = new Ajv({ strict: false }); const all = JSON.parse(text(f));
    for (const [name, schema] of Object.entries(all.$defs ?? all)) if (typeof schema === 'object' && !a.validateSchema(schema)) throw new Error(`${name}: ${a.errorsText(a.errors)}`);
  } },
};

/** Why a format is not verified here. Said out loud so nobody reads a missing tick as a pass. */
const WITHOUT = {
  json: 'no external reader: it is Topologue\'s own model',
  html: 'no HTML5 conformance checker run yet',
  markdown: 'no Markdown renderer run yet', notion: 'no Notion import run yet',
  confluence: 'no Confluence site to import into; our tests check that the page is well-formed XML with only elements Confluence takes',
  mermaid: 'needs mermaid-cli and a browser; not run here yet',
  plantuml: 'needs Java and PlantUML', c4plantuml: 'needs Java and PlantUML',
  likec4: 'needs likec4', excalidraw: 'needs Excalidraw to open it',
  umlet: 'needs UMLet (Java)', erd: 'needs the erd program', ditaa: 'needs ditaa (Java)', pikchr: 'needs pikchr', tikz: 'needs a LaTeX install',
  actdiag: 'needs the blockdiag programs', seqdiag: 'needs the blockdiag programs', blockdiag: 'needs the blockdiag programs', nwdiag: 'needs the blockdiag programs',
};

const results = new Map(); // format -> { verified, failed: [], files, missing }
const record = (format) => { if (!results.has(format)) results.set(format, { files: 0, verified: 0, failed: [], missing: false }); return results.get(format); };
const failures = [];

for (const example of examples) {
  const out = mkdtempSync(join(tmpdir(), 'topo-prove-'));
  try {
    const run = spawnSync(process.execPath, [bin, 'export', join(repo, 'examples', example), '--format', 'all', '--out', out], { encoding: 'utf8' });
    if (run.status !== 0) { failures.push(`${example}: export failed: ${run.stderr.split('\n')[0]}`); continue; }
    const ctx = { example, catalogs: new Map() };
    // each folder is a format; manifest.json beside them is not one
    for (const format of readdirSync(out, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name)) {
      const r = record(format), spec = CHECKS[format];
      for (const f of files(join(out, format))) {
        if (!spec || !spec.match.test(f)) continue;
        r.files++;
        try { await spec.check(f, ctx); r.verified++; } catch (e) {
          if (e.missing) r.missing = true; else { r.failed.push(`${example}/${f.slice(out.length + 1)}: ${String(e.message).split('\n')[0].slice(0, 200)}`); failures.push(r.failed.at(-1)); }
        }
      }
    }
  } finally { rmSync(out, { recursive: true, force: true }); }
}

const rows = [...results.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([format, r]) => {
  const spec = CHECKS[format];
  const status = !spec ? 'not verified' : r.missing ? 'not run (tool missing)' : r.failed.length ? 'FAILED' : r.files === 0 ? 'no file to check' : 'verified';
  return { format, status, tool: spec?.tool ?? '', files: r.files, accepted: r.verified, why: spec ? '' : (WITHOUT[format] ?? 'no tool yet') };
});
console.log(`| Format | Status | Tool | Files accepted |\n| --- | --- | --- | --- |`);
for (const r of rows) console.log(`| ${r.format} | ${r.status} | ${r.tool || r.why} | ${r.tool ? `${r.accepted} of ${r.files}` : ''} |`);
console.log(`\n${rows.filter((r) => r.status === 'verified').length} of ${rows.length} formats verified across ${examples.length} examples.`);
if (option('--json')) writeFileSync(option('--json'), JSON.stringify({ examples, rows, failures }, null, 2) + '\n');
if (failures.length) { console.error(`\n${failures.length} file(s) rejected:\n` + failures.slice(0, 40).join('\n')); process.exit(1); }
