/** `topo agent install`: the steering and the skills end up where each AI assistant reads them, whole, and nothing of yours is lost. */
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { describe, it } from 'node:test';
import { parse as parseYaml } from 'yaml';
import { run } from '../index.js';
import { ASSISTANTS, MARK, SKILLS, choose, detect, install, piecesFor, remove, verify } from '../assistants.js';
import { KIT } from '../kit.js';

process.env.TOPO_HOME = '/nonexistent/topo-home';

const topo = (...argv: string[]) => {
  let out = '', err = '';
  const code = run(argv, { out: (t) => (out += t), err: (t) => (err += t) });
  return { code, out, err };
};
const inTemp = (test: (dir: string) => void) => {
  const dir = mkdtempSync(join(tmpdir(), 'topo-assist-'));
  try { test(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
};
const put = (dir: string, file: string, text: string) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); };
const get = (dir: string, file: string) => readFileSync(join(dir, file), 'utf8');
const files = (dir: string): string[] => readdirSync(dir, { recursive: true, encoding: 'utf8' }).filter((f) => statSync(join(dir, f)).isFile()).sort();
const frontMatter = (text: string) => { const m = /^---\n([\s\S]*?)\n---\n/.exec(text); return m ? (parseYaml(m[1]!) as Record<string, unknown>) : undefined; };

describe('the assistants and what each one gets', () => {
  it('lists every assistant, what it writes, and says how to choose', () => {
    const r = topo('agent', 'assistants');
    assert.equal(r.code, 0);
    for (const id of Object.keys(ASSISTANTS)) assert.match(r.out, new RegExp(`^${id} `, 'm'), id);
    assert.match(r.out, /writes .*\.github\/prompts\//);
    assert.match(r.out, /--for all/);
    assert.match(topo('agent', 'assistants', 'x').err, /unexpected argument 'x'/);
  });

  for (const id of Object.keys(ASSISTANTS)) {
    it(`${id}: the files are whole and in the form that assistant reads, and every skill can be found`, () => inTemp((dir) => {
      const done = install(dir, [id], { dry: false, force: false });
      assert.ok(done.every((d) => d.outcome === 'created'), JSON.stringify(done));
      const text = (path: string) => get(dir, path);
      const pieces = piecesFor(id);
      // The standing rules are in, in full, and always on.
      const rules = KIT['steering.md']!.trimEnd();
      assert.ok(pieces.some((p) => p.content.includes(rules)), 'the steering is written');
      for (const p of pieces) assert.ok(text(p.path).includes(p.kind === 'block' ? '<!-- topologue:begin -->' : MARK), p.path);
      // Every skill is written in full, once, and the assistant can reach it by name.
      for (const skill of SKILLS) {
        const body = /^---\n[\s\S]*?\n---\n+([\s\S]*)$/.exec(KIT[`skills/${skill}/SKILL.md`]!)![1]!;
        const holders = pieces.filter((p) => p.kind === 'owned' && p.content.includes(body));
        assert.equal(holders.length, 1, `${skill} is written once, in full`);
        assert.ok(holders[0]!.path.includes(skill), `${skill} is found by name in its path`);
      }
      // Front matter is valid YAML with what that assistant needs.
      const matter = (suffix: string) => pieces.filter((p) => p.path.endsWith(suffix)).map((p) => frontMatter(text(p.path)));
      if (id === 'claude') for (const m of matter('SKILL.md')) assert.ok(typeof m?.name === 'string' && typeof m.description === 'string', 'name and description');
      if (id === 'copilot') {
        for (const m of matter('.prompt.md')) assert.deepEqual(Object.keys(m!).sort(), ['description', 'mode']);
        assert.equal(matter('.instructions.md')[0]!.applyTo, '**/*.topo');
      }
      if (id === 'cursor') { assert.equal(matter('topologue.mdc')[0]!.alwaysApply, true); for (const m of matter('.mdc').slice(1)) assert.equal(m!.alwaysApply, false); }
      if (id === 'kiro') { assert.equal(matter('topologue.md')[0]!.inclusion, 'always'); for (const m of matter('.md').slice(1)) assert.equal(m!.inclusion, 'manual'); }
      if (id === 'windsurf') { assert.equal(matter('topologue.md')[0]!.trigger, 'always_on'); for (const m of matter('.md').slice(1)) assert.equal(m!.trigger, 'model_decision'); }
      if (id === 'continue') { assert.equal(matter('topologue.md')[0]!.alwaysApply, true); for (const m of matter('.md').slice(1)) assert.equal(m!.alwaysApply, false); }
      // An assistant with no skill folder is told, in the always-on file, where each skill is, and the files are there.
      if (id === 'agents' || id === 'gemini') for (const skill of SKILLS) { assert.ok(text(id === 'agents' ? 'AGENTS.md' : 'GEMINI.md').includes(`.topologue/skills/${skill}.md`)); assert.ok(existsSync(join(dir, `.topologue/skills/${skill}.md`))); }
      assert.deepEqual(verify(dir, [id]).map((d) => d.outcome), pieces.map(() => 'current'));
    }));
  }
});

describe('choosing the assistants', () => {
  it('uses the ones the folder already has, and AGENTS.md when it shows none', () => inTemp((dir) => {
    assert.deepEqual(detect(dir), ['agents']);
    assert.deepEqual(choose(undefined, dir), ['agents']);
    mkdirSync(join(dir, '.cursor')); put(dir, '.github/copilot-instructions.md', 'x'); put(dir, 'CLAUDE.md', 'x'); mkdirSync(join(dir, '.kiro'));
    assert.deepEqual(choose('auto', dir), ['claude', 'copilot', 'cursor', 'kiro']);
  }));

  it('takes names, all, and refuses an unknown one', () => inTemp((dir) => {
    assert.deepEqual(choose('copilot, cursor,copilot', dir), ['copilot', 'cursor']);
    assert.deepEqual(choose('all', dir), Object.keys(ASSISTANTS));
    assert.throws(() => choose('copilot,vim', dir), /unknown assistant 'vim'; choose from agents, claude/);
    assert.match(topo('agent', 'install', '--dir', dir, '--for', 'vim').err, /unknown assistant 'vim'/);
  }));
});

describe('topo agent install', () => {
  it('sets up what the folder already uses, says so, and says what to do next', () => inTemp((dir) => {
    mkdirSync(join(dir, '.cursor'));
    const r = topo('agent', 'install', '--dir', dir);
    assert.equal(r.code, 0, r.err);
    assert.match(r.err, /Setting up: Cursor \(found in this folder\)/);
    assert.match(r.out, /^created\s+\.cursor\/rules\/topologue\.mdc$/m);
    assert.match(r.err, /Done\. They match topo \d+\.\d+\.\d+\. Next: open the repository in your assistant/);
    assert.ok(!existsSync(join(dir, 'AGENTS.md')));
  }));

  it('when you name the assistants it does not say it looked, and one run does several', () => inTemp((dir) => {
    const r = topo('agent', 'install', '--dir', dir, '--for', 'copilot,claude');
    assert.equal(r.code, 0, r.err);
    assert.match(r.err, /Setting up: GitHub Copilot, Claude Code\n/);
    assert.ok(existsSync(join(dir, '.github/prompts/draw-architecture.prompt.md')));
    assert.ok(existsSync(join(dir, '.claude/skills/draw-architecture/SKILL.md')));
  }));

  it('keeps your own text, adds its block after it, and puts the block back in the same place when run again', () => inTemp((dir) => {
    put(dir, 'AGENTS.md', '# Rules\n\nBe kind.\n');
    install(dir, ['agents'], { dry: false, force: false });
    const once = get(dir, 'AGENTS.md');
    assert.ok(once.startsWith('# Rules\n\nBe kind.\n\n<!-- topologue:begin -->'));
    // Someone adds text above and below, then a newer program replaces only the block.
    put(dir, 'AGENTS.md', 'Top.\n\n' + once.replace('Be kind.', 'Be very kind.') + '\nBottom.\n');
    const again = install(dir, ['agents'], { dry: false, force: false });
    assert.equal(again[0]!.outcome, 'unchanged');
    put(dir, 'AGENTS.md', get(dir, 'AGENTS.md').replace(/Use this as standing instructions/, 'OLD standing instructions'));
    assert.equal(install(dir, ['agents'], { dry: false, force: false })[0]!.outcome, 'updated');
    const after = get(dir, 'AGENTS.md');
    assert.ok(after.startsWith('Top.\n\n# Rules\n\nBe very kind.\n'));
    assert.ok(after.endsWith('<!-- topologue:end -->\n\nBottom.\n'));
    assert.ok(!after.includes('OLD standing'));
    assert.equal(after.split('topologue:begin').length, 2, 'one block');
  }));

  it('leaves a file of yours that has the same name as one of ours, unless you say --force', () => inTemp((dir) => {
    put(dir, '.cursor/rules/topologue.mdc', 'my own rule\n');
    const r = topo('agent', 'install', '--dir', dir, '--for', 'cursor');
    assert.equal(r.code, 1);
    assert.match(r.out, /^blocked\s+\.cursor\/rules\/topologue\.mdc {2}\(a file of yours is already here; use --force to replace it\)$/m);
    assert.match(r.err, /Some files were left alone/);
    assert.equal(get(dir, '.cursor/rules/topologue.mdc'), 'my own rule\n');
    assert.ok(existsSync(join(dir, '.cursor/rules/topologue-draw-architecture.mdc')), 'the rest is written');
    const forced = topo('agent', 'install', '--dir', dir, '--for', 'cursor', '--force');
    assert.equal(forced.code, 0, forced.err);
    assert.ok(get(dir, '.cursor/rules/topologue.mdc').includes(MARK));
  }));

  it('--dry-run says what would change and writes nothing', () => inTemp((dir) => {
    const r = topo('agent', 'install', '--dir', dir, '--for', 'all', '--dry-run');
    assert.equal(r.code, 0, r.err);
    assert.match(r.err, /Would write for: AGENTS\.md, Claude Code/);
    assert.match(r.out, /^would be created\s+AGENTS\.md$/m);
    assert.deepEqual(readdirSync(dir), []);
    install(dir, ['claude'], { dry: false, force: false });
    assert.match(topo('agent', 'install', '--dir', dir, '--for', 'claude', '--dry-run').out, /^unchanged\s+CLAUDE\.md$/m);
  }));

  it('refuses a stray word', () => assert.match(topo('agent', 'install', 'extra').err, /unexpected argument 'extra'/));
});

describe('topo agent check', () => {
  it('says each file is current, or missing, or out of date, and fails unless all are current', () => inTemp((dir) => {
    install(dir, ['claude', 'cursor'], { dry: false, force: false });
    const ok = topo('agent', 'check', '--dir', dir);
    assert.equal(ok.code, 0, ok.err);
    assert.match(ok.err, /Checking: Claude Code, Cursor \(found in this folder\)/);
    assert.match(ok.err, /Everything is in place and matches this version of topo\./);
    put(dir, '.claude/skills/draw-architecture/SKILL.md', get(dir, '.claude/skills/draw-architecture/SKILL.md') + 'edited\n');
    rmSync(join(dir, '.cursor/rules/topologue.mdc'));
    put(dir, '.cursor/rules/topologue-scan-repository.mdc', 'not from topo\n');
    put(dir, 'CLAUDE.md', 'no block here\n');
    const bad = topo('agent', 'check', '--dir', dir);
    assert.equal(bad.code, 1);
    assert.match(bad.out, /^stale\s+\.claude\/skills\/draw-architecture\/SKILL\.md {2}\(it differs from this version of topo; run topo agent install again\)$/m);
    assert.match(bad.out, /^missing\s+\.cursor\/rules\/topologue\.mdc {2}\(run topo agent install\)$/m);
    assert.match(bad.out, /^missing\s+\.cursor\/rules\/topologue-scan-repository\.mdc {2}\(this file is not from topo\)$/m);
    assert.match(bad.out, /^missing\s+CLAUDE\.md {2}\(the Topologue block is not in this file\)$/m);
    assert.doesNotMatch(bad.err, /Everything is in place/);
  }));
});

describe('topo agent remove', () => {
  it('takes away its own files and block, gives your file back as it was, and tidies empty folders', () => inTemp((dir) => {
    put(dir, 'CLAUDE.md', '# Mine\n\nkeep me\n');
    install(dir, ['claude', 'agents', 'copilot'], { dry: false, force: false });
    put(dir, '.claude/skills/other/SKILL.md', 'someone else\n');
    put(dir, '.github/prompts/mine.prompt.md', 'mine\n');
    const r = topo('agent', 'remove', '--dir', dir, '--for', 'claude,agents,copilot');
    assert.equal(r.code, 0, r.err);
    assert.match(r.err, /Removing from: Claude Code, AGENTS\.md, GitHub Copilot\n/);
    assert.equal(get(dir, 'CLAUDE.md'), '# Mine\n\nkeep me\n');
    assert.deepEqual(files(dir), ['.claude/skills/other/SKILL.md', '.github/prompts/mine.prompt.md', 'CLAUDE.md']);
    assert.ok(!existsSync(join(dir, '.topologue')), 'the empty folders are gone');
    assert.ok(!existsSync(join(dir, 'AGENTS.md')), 'a file that held only our block is gone');
  }));

  it('does not remove a file that is not ours, says what is missing, and with --dry-run removes nothing', () => inTemp((dir) => {
    put(dir, '.cursor/rules/topologue.mdc', 'my own rule\n');
    put(dir, 'AGENTS.md', 'no block\n');
    const r = remove(dir, ['cursor', 'agents'], { dry: false });
    assert.equal(r.find((d) => d.path === '.cursor/rules/topologue.mdc')!.outcome, 'kept');
    assert.equal(r.find((d) => d.path === 'AGENTS.md')!.outcome, 'missing');
    assert.equal(r.find((d) => d.path === '.cursor/rules/topologue-draw-architecture.mdc')!.outcome, 'missing');
    assert.equal(get(dir, '.cursor/rules/topologue.mdc'), 'my own rule\n');
    install(dir, ['claude'], { dry: false, force: false });
    const dry = topo('agent', 'remove', '--dir', dir, '--for', 'claude', '--dry-run');
    assert.match(dry.out, /^would be removed\s+\.claude\/skills\/draw-architecture\/SKILL\.md$/m);
    assert.ok(existsSync(join(dir, '.claude/skills/draw-architecture/SKILL.md')));
    assert.equal(topo('agent', 'remove', '--dir', dir, '--for', 'claude').code, 0);
  }));
});

describe('the help says what the command does', () => {
  it('names install, check, remove, assistants and the options in topo help agent and in the overview', () => {
    const page = topo('help', 'agent').out;
    for (const word of ['install', 'remove', 'check', 'assistants', '--for', '--dir', '--dry-run', '--force', 'GitHub Copilot', 'AGENTS.md']) assert.ok(page.includes(word), word);
    assert.match(topo('--help').out, /topo agent install\|remove\|check/);
  });
});
