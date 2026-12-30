/** The help pages: one for each command, with what it is for, its options, examples and what to do next. */
import { type Style } from './style.js';

export interface Page {
  usage: string;
  about: string;
  options?: [string, string][];
  examples: [string, string][];
  next: string;
}

export const PAGES: Record<string, Page> = {
  serve: {
    usage: 'topo serve [workspace] [--port <number>]',
    about: 'Opens the browser editor on your own computer, at http://127.0.0.1:<port>/. You can look at every view and change the workspace by editing its text, with colours, live problems and buttons that write the text for you; Save to files writes your .topo files, and nothing is written before that. Drag a box to move it (Shift and an arrow key does the same); the places are kept in topo.layout.json beside workspace.topo, and Auto-arrange this diagram, in the Edit tab, puts it back to automatic placement. Give it a folder of workspaces and the page has a selector to switch between them, and a New workspace button to make another.\n\nWith no workspace named it opens the current folder if it holds one, then your workspaces folder in the home folder (as soon as it exists, even if empty), then the examples there, which are only for looking at (see topo help home). On a first run, with none of these, it makes the workspaces folder and opens a page to make your first workspace. New workspaces are saved in the folder being served; the page and this command say which.',
    options: [['[workspace]', 'a folder with workspace.topo, or a folder of workspaces (default: this folder)'], ['--port, -p', 'the port to listen on (default 4321, or the port in config.json)']],
    examples: [['topo serve', 'open this folder, or your home folder'], ['topo serve examples/banking', 'open one workspace'], ['topo serve playground --port 5000', 'open a folder of workspaces on another port']],
    next: 'Press Ctrl+C to stop. Use topo export to write the pictures and documents.',
  },
  export: {
    usage: 'topo export [workspace] --format <format>[,<format>…] [--view <id>] [--out <dir>]',
    about: 'Writes the workspace as pictures, documents or diagram files. One format that makes a single text file prints it, so you can pipe it. Anything else needs --out, and several formats each get their own folder.',
    options: [['--format, -f', 'one or more formats separated by commas, or all (topo formats lists them)'], ['--view', 'export one view only'], ['--out, -o', 'the folder to write to']],
    examples: [['topo export --format html --out output', 'one page with a tab for every view'], ['topo export --format svg,pdf --out output', 'two formats, each in its own folder'], ['topo export --format mermaid --view containers --out output', 'one view as Mermaid'], ['topo export examples/acme-retail --format dbml', 'print a text format to the screen']],
    next: 'After a format is written, topo prints what to do with it. topo formats says it for all of them.',
  },
  check: {
    usage: 'topo check [workspace] [--strict] [--against <dir> --format <format>[,<format>…]]',
    about: 'Lists the errors and warnings in a workspace, including your rule blocks. It exits 1 on an error, or on a warning with --strict, so a pipeline can stop on it. With --against it also exports the formats and fails if a file in the folder is missing or differs, so committed diagrams cannot go out of date.',
    options: [['--strict', 'treat a warning as a failure'], ['--against', 'a folder of exported files to compare with'], ['--format, -f', 'which formats to compare (needed with --against)']],
    examples: [['topo check', 'check this folder'], ['topo check --strict', 'fail on warnings too'], ['topo check --against diagrams --format svg', 'fail if diagrams/svg is out of date']],
    next: 'Fix what it lists, then run it again. topo export rewrites the diagrams.',
  },
  scan: {
    usage: 'topo scan [folder] [--strict]',
    about: 'Looks under a folder, the way a catalog looks for catalog-info.yaml, for every workspace.topo and every export folder with a manifest.json. For each workspace it says its id and uuid, and whether it has an export and whether the export is current. It reports a workspace with errors, one with no uuid, one with no export, an export that is out of date, and two workspaces that share a uuid (a copied folder keeps it). It exits 1 on an error, or on a warning with --strict. It writes nothing.',
    options: [['--strict', 'treat a warning as a failure']],
    examples: [['topo scan', 'scan from this folder'], ['topo scan ~/code/shop --strict', 'fail on warnings too']],
    next: 'Fix what it lists: topo uuid, then topo export.',
  },
  uuid: {
    usage: 'topo uuid [workspace]',
    about: 'Gives the workspace a uuid: a name that never changes, even when you move the folder or rename the workspace. Tools such as the Backstage plugin find your exported diagrams by it. It writes uuid "<new id>" into the workspace block. If the workspace already has one, it prints it and changes nothing.',
    examples: [['topo uuid', 'give this folder\'s workspace a uuid'], ['topo uuid shop', 'the same for the workspace in shop']],
    next: 'Commit the change. Then topo export writes the uuid into manifest.json.',
  },
  formats: {
    usage: 'topo formats [format]',
    about: 'Says what to do with the files each export format writes: how to open it, or where to import it.',
    examples: [['topo formats', 'every format, one line each'], ['topo formats mermaid', 'the steps for one format']],
    next: 'The full steps are in the guide: topo help export shows how to write one.',
  },
  examples: {
    usage: 'topo examples [name] [--out <dir>]',
    about: 'The example workspaces that come inside this program, from a starter of eight things to a whole bank. With no name it lists them with their titles. Name one to print its workspace.topo. With --out it writes the example, and any example it imports, into a folder.',
    options: [['[name]', 'one example'], ['--out, -o', 'write into this folder instead of printing (without a name, all of them)']],
    examples: [['topo examples', 'list them'], ['topo examples starter', 'print the starter'], ['topo examples --out playground', 'write all of them'], ['topo examples acme-retail --out playground', 'write one, with what it imports']],
    next: 'Open what you wrote with topo serve <folder>.',
  },
  import: {
    usage: 'topo import <bill> [--out <dir>] [--system <id>] [--depth <n>] [--owner <pod>] [--force]',
    about: 'Reads a bill of materials and writes it as a workspace: a system with one box for each part, a connection for each dependency, and tags for licences, known vulnerabilities and weak cryptography that your rule blocks can check. It reads CycloneDX as JSON or XML (software, hardware and cryptographic bills) and SPDX as JSON. SPDX in RDF/XML or tag-value form is not read. The workspace is the source: draw it with topo export, and write a bill back out with topo export --format cyclonedx, spdx or cyclonedx-xml. Without --out it prints the text, so you can pipe it.',
    options: [['<bill>', 'the bill of materials to read: a .json or .xml file'], ['--out, -o', 'a folder to write workspace.topo into (it refuses to replace one unless you add --force)'], ['--system', 'the id of the system that holds the parts (default: the name of the thing the bill describes)'], ['--depth', 'follow dependencies this many steps from the thing the bill describes (default: all)'], ['--owner', 'the path of a pod or team that owns the system, such as platform-team'], ['--force', 'replace an existing workspace.topo']],
    examples: [['topo import sbom.json --out supply-chain', 'a workspace of the parts and their dependencies'], ['topo import cbom.json --out crypto --owner security', 'a cryptographic bill, owned by a team'], ['topo import bom.xml --out supply-chain', 'a CycloneDX bill in its XML form'], ['topo import sbom.json --depth 1 > direct.topo', 'direct dependencies only, printed']],
    next: 'Run topo check on the folder, then topo serve to look at it. Add rule blocks to deny a licence, a vulnerable part or weak cryptography.',
  },
  home: {
    usage: 'topo home [--init]',
    about: 'Where topo keeps its own files: ~/.topo, or the folder in the TOPO_HOME environment variable. It holds config.json (the settings port and format), a copy of the examples and a folder for your own workspaces. It never holds secrets. Without --init it only looks. With --init it creates the folder and never overwrites a file already there.',
    options: [['--init', 'create the folder']],
    examples: [['topo home', 'show where it is and what is in it'], ['topo home --init', 'create it'], ['TOPO_HOME=/work/topo topo home', 'use another folder (on Windows: set TOPO_HOME first)']],
    next: 'Put a workspace in the workspaces folder, then run topo serve from any folder.',
  },
  language: {
    usage: 'topo language',
    about: 'Prints the Topo language reference that belongs to this program. It changes between versions, so write to this and not to a copy from somewhere else.',
    examples: [['topo language', 'print the reference'], ['topo language | less', 'read it a page at a time']],
    next: 'topo examples shows the language in use.',
  },
  agent: {
    usage: 'topo agent [name] [--out <dir>]  |  topo agent install|remove|check [--for <assistant>[,…]|all|auto] [--dir <folder>] [--dry-run] [--force]  |  topo agent assistants',
    about: 'The steering and skills that let an AI assistant draw with Topologue, exactly as they belong to this version. install puts them where each assistant reads them (GitHub Copilot, Claude Code, Cursor, Kiro, Windsurf, Cline, Gemini and any tool that reads AGENTS.md): the skills as Agent Skills folders and the rules in the file each one reads first, and never touches text of yours outside its own marked block. check says whether they are all there and current, remove takes them away, and assistants lists what each one gets. With no word it lists the pieces; name one to print it; --out writes them all to a folder, with the language reference and a VERSION file, for a remote machine.',
    options: [['install | remove | check', 'set up, take away, or verify the files for the assistants'], ['assistants', 'list the assistants and what each one gets'], ['--for', 'which assistants: names separated by commas, all, or auto (the default: the ones this folder already has, or AGENTS.md if none)'], ['--dir', 'the repository folder; the default is the current one'], ['--dry-run', 'say what would change and write nothing'], ['--force', 'replace a file of yours that has the same name as one of ours'], ['[name]', 'steering, scan-repository, draw-architecture, check-architecture, write-architecture-docs, import-bills or review-compliance'], ['--out, -o', 'write everything into this folder']],
    examples: [['topo agent install', 'set up the assistants this repository already uses'], ['topo agent install --for copilot,cursor', 'set up two by name'], ['topo agent install --for all --dry-run', 'see every file it would write'], ['topo agent check', 'check that they are in place and current'], ['topo agent remove', 'take them away again'], ['topo agent scan-repository', 'print one skill']],
    next: 'Open the repository in your assistant and ask it to scan the repository and draw its architecture.',
  },
  version: {
    usage: 'topo version',
    about: 'Says which version of topo this is and what it runs on: the version, Node.js and the system. Put it in a bug report. For a script, topo --version prints only the version number.',
    examples: [['topo version', 'two lines: the version, then what it runs on'], ['topo version | head -1', 'just the first line']],
    next: 'Early versions are named alpha, beta or rc. To update, use the way you installed it: brew upgrade topo, scoop update topo, or npm install --global @gpachnanda/topologue.',
  },
  icons: {
    usage: 'topo icons [--out <dir>]',
    about: 'Lists the shapes you can give a box in a .topo file, as the shape or icon property, such as database, queue or browser. You only need it while writing a workspace by hand, to find a name. With --out it also writes icons.svg, a sheet that shows each one.',
    options: [['--out, -o', 'write icons.svg into this folder']],
    examples: [['topo icons', 'list the shapes'], ['topo icons --out shapes', 'write the sheet']],
    next: 'Use a shape name in your workspace with the shape property.',
  },
};

/** Start-here steps, for the top of the overview. */
export const START: [string, string][] = [
  ['topo examples --out playground', 'copy the examples'],
  ['topo serve playground', 'open them in your browser'],
  ['topo export playground/starter --format html --out output', 'write one page you can send to anyone'],
];

/** The page for one command, as text. */
export function render(name: string, s: Style): string {
  const page = PAGES[name]!;
  const lines = [s.bold(`topo ${name}`) + ' ' + s.dim('\u2014') + ' ' + page.about.split('\n')[0]!.split('. ')[0]!.replace(/\.$/, ''), '', s.bold('Usage'), `  ${s.cyan(page.usage)}`, '', ...page.about.split('\n')];
  if (page.options) lines.push('', s.bold('Options'), ...page.options.map(([flag, text]) => `  ${s.cyan(flag.padEnd(14))} ${text}`));
  lines.push('', s.bold('Examples'), ...page.examples.flatMap(([command, what]) => [`  ${s.cyan(command)}`, `      ${s.dim(what)}`]));
  lines.push('', s.bold('Next'), `  ${page.next}`, '', s.dim('Every command: topo --help.   One command: topo help <command>.'));
  return lines.join('\n') + '\n';
}

/** The closest command name to what was typed, if one is near enough to be a typing slip. */
export function suggest(word: string, names: string[]): string | undefined {
  const distance = (a: string, b: string): number => {
    let row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      row = next;
    }
    return row[b.length]!;
  };
  const scored = names.map((n) => [n, distance(word, n)] as const).sort((x, y) => x[1] - y[1] || (x[0] < y[0] ? -1 : 1));
  return scored[0]![1] <= 2 ? scored[0]![0] : undefined;
}
