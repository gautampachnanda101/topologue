import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { PAGES, START, render, suggest } from '../help.js';
import { run } from '../index.js';
import { styler, wantsColour } from '../style.js';

// No test reads or writes the real home folder of whoever runs them.
process.env.TOPO_HOME = '/nonexistent/topo-home';

const repo = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const retail = join(repo, 'examples/acme-retail');
const topo = (colour: boolean, ...argv: string[]) => {
  let out = '', err = '';
  const code = run(argv, { out: (t) => (out += t), err: (t) => (err += t), colour: { out: colour, err: colour } });
  return { code, out, err };
};
const ESC = '\u001b[';

describe('when to use colour', () => {
  it('never when NO_COLOR is set, even if colour is forced', () => {
    assert.equal(wantsColour({ NO_COLOR: '1', FORCE_COLOR: '1' }, true), false);
  });
  it('FORCE_COLOR turns it on for a pipe, and 0, false or nothing do not force it', () => {
    assert.equal(wantsColour({ FORCE_COLOR: '1' }, false), true);
    assert.equal(wantsColour({ FORCE_COLOR: '0' }, true), false);
    assert.equal(wantsColour({ FORCE_COLOR: 'false' }, true), false);
    assert.equal(wantsColour({ FORCE_COLOR: '' }, true, 'linux'), true);
  });
  it('a dumb terminal and a pipe stay plain', () => {
    assert.equal(wantsColour({ TERM: 'dumb' }, true, 'linux'), false);
    assert.equal(wantsColour({}, false, 'linux'), false);
  });
  it('a terminal gets colour on macOS and Linux', () => {
    assert.equal(wantsColour({ TERM: 'xterm-256color' }, true, 'darwin'), true);
    assert.equal(wantsColour({}, true, 'linux'), true);
  });
  it('on Windows a terminal must say it understands colour', () => {
    assert.equal(wantsColour({}, true, 'win32'), false);
    for (const env of [{ WT_SESSION: 'x' }, { TERM_PROGRAM: 'vscode' }, { ConEmuANSI: 'ON' }, { ANSICON: '1' }, { TERM: 'xterm' }]) assert.equal(wantsColour(env, true, 'win32'), true, JSON.stringify(env));
    assert.equal(wantsColour({ ConEmuANSI: 'OFF' }, true, 'win32'), false);
  });
  it('the real terminal state is read when no one says otherwise', () => {
    assert.equal(typeof wantsColour({}, false), 'boolean');
  });
});

describe('the colours', () => {
  it('wrap text in the codes for bold, dim and four colours, and close them again', () => {
    const on = styler(true);
    assert.equal(on.bold('x'), `${ESC}1mx${ESC}22m`);
    assert.equal(on.dim('x'), `${ESC}2mx${ESC}22m`);
    assert.equal(on.red('x'), `${ESC}31mx${ESC}39m`);
    assert.equal(on.green('x'), `${ESC}32mx${ESC}39m`);
    assert.equal(on.yellow('x'), `${ESC}33mx${ESC}39m`);
    assert.equal(on.cyan('x'), `${ESC}36mx${ESC}39m`);
  });
  it('leave text alone when colour is off', () => {
    const off = styler(false);
    for (const f of [off.bold, off.dim, off.red, off.green, off.yellow, off.cyan]) assert.equal(f('x'), 'x');
  });
});

describe('guided help', () => {
  const commands = Object.keys(PAGES);

  it('has a page for every command in the usage, and no page for one that does not exist', () => {
    const usage = topo(false, '--help').out;
    const named = new Set([...usage.matchAll(/^(?:Usage: | {7})topo ([a-z]+)/gm)].map((m) => m[1]));
    assert.deepEqual([...named].filter((c) => !commands.includes(c!)), [], 'a usage line without a page');
    assert.deepEqual(commands.filter((c) => !named.has(c)), [], 'a page without a usage line');
  });

  it('topo help <command> and topo <command> --help give the same page, with usage, examples and a next step', () => {
    for (const command of commands) {
      const page = topo(false, 'help', command);
      assert.equal(page.code, 0, command);
      assert.equal(topo(false, command, '--help').out, page.out, command);
      assert.ok(page.out.includes(`Usage\n  ${PAGES[command]!.usage}`), command);
      assert.match(page.out, /\nExamples\n {2}topo /, command);
      assert.match(page.out, /\nNext\n {2}\S/, command);
      assert.ok(!page.out.includes(ESC), 'plain when colour is off');
    }
  });

  it('shows options only for commands that have them', () => {
    assert.match(render('export', styler(false)), /\nOptions\n {2}--format, -f/);
    assert.doesNotMatch(render('formats', styler(false)), /\nOptions\n/);
  });

  it('gives examples that name real commands', () => {
    for (const [name, page] of Object.entries(PAGES)) {
      for (const [command] of page.examples) {
        const word = command.replace(/^[A-Z_]+=\S+ /, '').split(/\s+/)[1]!;
        assert.ok(commands.includes(word), `${name}: ${command}`);
      }
    }
    for (const [command] of START) assert.ok(commands.includes(command.split(' ')[1]!), command);
  });

  it('opens with an overview that says where to start', () => {
    for (const argv of [['--help'], ['help']]) {
      const result = topo(false, ...argv);
      assert.equal(result.code, 0);
      assert.match(result.out, /^Usage: topo serve/);
      assert.match(result.out, /\nStart here\n {2}topo examples --out playground\n/);
      assert.match(result.out, /topo help <command>/);
      assert.match(result.out, /NO_COLOR=1/);
    }
    const none = topo(false);
    assert.equal(none.code, 1);
    assert.match(none.err, /^Usage: topo serve/);
  });

  it('suggests the command you probably meant', () => {
    const unknown = topo(false, 'xport');
    assert.equal(unknown.code, 1);
    assert.match(unknown.err, /topo: unknown command 'xport'\. Did you mean 'export'\? Run topo help to see every command\.\n\nUsage:/);
    assert.match(topo(false, 'zzzzzzzz').err, /unknown command 'zzzzzzzz'\. Run topo help/);
    assert.match(topo(false, 'help', 'chek').err, /no help for 'chek'\. Did you mean 'check'\?/);
    assert.match(topo(false, 'help', 'zzzzzzzz').err, /no help for 'zzzzzzzz'\. Run topo help/);
    assert.match(topo(false, 'help', 'check', 'extra').err, /unexpected argument 'extra'/);
    assert.equal(suggest('cc', ['aa', 'bb', 'cc2']), 'cc2');
    assert.equal(suggest('zz', ['aa', 'bb']), 'aa');
    assert.equal(suggest('zz', ['bb', 'aa']), 'aa');
    assert.equal(suggest('zzzzz', ['aa']), undefined);
  });
});

describe('colour in the output', () => {
  it('paints the help when colour is on, and says the same words as when it is off', () => {
    const on = topo(true, 'help', 'export'), off = topo(false, 'help', 'export');
    assert.ok(on.out.includes(`${ESC}1m`));
    assert.equal(on.out.replace(/\u001b\[\d+m/g, ''), off.out);
    const overviewOn = topo(true, '--help').out;
    assert.equal(overviewOn.replace(/\u001b\[\d+m/g, ''), topo(false, '--help').out);
  });

  it('paints a failure, the next step, and the result of a check', () => {
    assert.match(topo(true, 'export', retail).err, new RegExp(`^${ESC.replace('[', '\\[')}31mtopo:${ESC.replace('[', '\\[')}39m export needs --format`));
    assert.ok(topo(true, 'check', retail).out.includes(`${ESC}32mNo problems.${ESC}39m`));
    assert.equal(topo(false, 'check', retail).out, 'No problems.\n');
    const dir = mkdtempSync(join(tmpdir(), 'topo-colour-'));
    try {
      const stale = topo(true, 'check', retail, '--against', dir, '--format', 'dbml');
      assert.ok(stale.out.includes(`${ESC}31mmissing:${ESC}39m`));
      assert.match(topo(true, 'formats', 'nope').err, /\u001b\[31mtopo:/);
      const written = topo(true, 'export', retail, '--format', 'svg', '--out', dir);
      assert.ok(written.err.startsWith(`${ESC}36mNext:${ESC}39m`), written.err);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  it('paints the error and warning counts of a check', () => {
    const dir = mkdtempSync(join(tmpdir(), 'topo-colour-'));
    try {
      for (const [name, text] of [['warned', 'workspace w "W"\nsystem a "A"\nsystem b "B"\na -> b "calls"\nb -> a "calls back"\n'], ['broken', 'workspace w "W"\nsystem a "A"\na -> nowhere "x"\n']] as const) {
        mkdirSync(join(dir, name));
        writeFileSync(join(dir, name, 'workspace.topo'), text);
      }
      const broken = topo(true, 'check', join(dir, 'broken'));
      assert.equal(broken.code, 1);
      assert.match(broken.out, /\u001b\[31m1 error, 1 warning\u001b\[39m/);
      assert.match(topo(true, 'check', join(dir, 'warned')).out, /\u001b\[33m0 errors, 3 warnings\u001b\[39m/);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});

describe('the program decides about colour by itself', () => {
  const bin = join(dirname(fileURLToPath(import.meta.url)), '../bin.js');
  const spawn = (env: Record<string, string>, ...argv: string[]) => spawnSync(process.execPath, [bin, ...argv], { encoding: 'utf8', env: { PATH: process.env.PATH ?? '', ...env } });

  it('stays plain in a pipe, paints when forced, and obeys NO_COLOR', () => {
    assert.ok(!spawn({}, 'help', 'check').stdout.includes(ESC));
    assert.ok(spawn({ FORCE_COLOR: '1' }, 'help', 'check').stdout.includes(ESC));
    assert.ok(!spawn({ FORCE_COLOR: '1', NO_COLOR: '1' }, 'help', 'check').stdout.includes(ESC));
    assert.ok(spawn({ FORCE_COLOR: '1' }, 'export', retail).stderr.includes(ESC), 'errors are painted too');
  });
});

describe('topo version', () => {
  const current = (JSON.parse(readFileSync(join(repo, 'packages/cli/package.json'), 'utf8')) as { version: string }).version;

  it('says the version and what it runs on, for a bug report', () => {
    const result = topo(false, 'version');
    assert.equal(result.code, 0);
    const [first, second, ...rest] = result.out.split('\n');
    assert.equal(first, `topo ${current}`);
    assert.match(second!, new RegExp(`^node ${process.version.replace(/\./g, '\\.')}, ${process.platform} ${process.arch}$`));
    assert.deepEqual(rest, ['']);
  });

  it('is the one line --version prints that a script can read, without the extra line', () => {
    assert.equal(topo(false, '--version').out, `${current}\n`);
    assert.equal(topo(false, '-v').out, `${current}\n`);
  });

  it('has its own help page, and is listed in the usage', () => {
    assert.ok('version' in PAGES);
    assert.equal(topo(false, 'version', '--help').out, topo(false, 'help', 'version').out);
    assert.match(topo(false, '--help').out, /^ {7}topo version$/m);
    assert.equal(topo(false, 'version', 'extra').code, 1);
  });
});

describe('the command list in the overview', () => {
  it('says in one line what each command is for, grouped by when you need it', () => {
    const out = topo(false, '--help').out;
    const section = out.slice(out.indexOf('\nCommands\n'), out.indexOf('\nStart here\n'));
    assert.ok(section.length > 0, 'there is a Commands section before Start here');
    for (const name of Object.keys(PAGES)) assert.match(section, new RegExp(`^ {2}${name} {2,}\\S`, 'm'), `${name} has a line`);
    assert.match(section, /^ {2}icons {2,}the shapes .*shape.*icon/m, 'icons says what it is for');
    assert.ok(section.indexOf('  serve ') < section.indexOf('  icons '), 'the everyday commands come before the reference ones');
  });
});
