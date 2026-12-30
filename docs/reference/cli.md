---
title: Command line
description: Every command and option.
---

# Command line

Run from the project folder as `topo <command>`. Add `--help` to any command to print the usage and exit.

```sh
topo --help
```

## `export`

```sh
topo export [workspace] --format <format>[,<format>…] [--view <id>] [--out <dir>]
```

- `--format` takes one or more names, or `all`.
- `--view` draws one view.
- `--out` is needed for formats that write files.

With `--out`, export also writes `manifest.json` beside the files. It says which workspace the folder is from (its `id`, its `uuid` and its title), the formats and the SHA-256 of every file written, and the source files the export was made from with a hash of each. It holds no date, so the same workspace always gives the same manifest. A tool that reads the folder, such as a Backstage plugin, uses it to find the workspace and to tell whether the export is out of date. If the workspace has no `uuid`, export suggests `topo uuid`.

## `check`

```sh
topo check [workspace] [--strict] [--against <dir> --format <format>[,<format>…]]
```

Lists the errors and warnings in the workspace, including your `rule` blocks. Exit code 1 on an error, or on a warning with `--strict`. With `--against`, it also exports the formats and fails if a file in the folder is missing or differs, so a pipeline can catch diagrams that are out of date.

With `--against`, `check` also compares `manifest.json`, so a change to a `.topo` file that leaves the pictures the same still shows as out of date. A folder with no manifest is not failed for lacking one.

## `scan`

```sh
topo scan [folder] [--strict]
```

Looks under a folder for every `workspace.topo` and every export folder with a `manifest.json`, the way a catalog looks for `catalog-info.yaml`. For each workspace it prints the id and the uuid, then each export folder and whether it is `current` or `out of date`. It reports as warnings a workspace with no uuid, one with no export, an export that is out of date, and an export whose workspace is not under the folder. It reports as errors a workspace with errors and two workspaces with the same uuid, which a copied folder causes. It exits 1 on an error, or on a warning with `--strict`. It skips folders that start with a dot and `node_modules`, and it writes nothing.

## `uuid`

```sh
topo uuid [workspace]
```

Gives the workspace a `uuid`: a name that never changes, even when you move the folder or rename the workspace. It writes `uuid "<new id>"` into the `workspace` block and prints the id. If the workspace already has one it prints it and changes nothing. It stops without writing when the workspace has errors or has no `workspace` block. Commit the change.

## `formats`

```sh
topo formats [format]
```

Says what to do with the files each format writes. Name a format to see only that one. After `topo export` writes up to three formats it prints the same hint for each, on the error output so the list of files stays clean. See [Use your exports](../guides/use-your-exports.md).

## `help`

```sh
topo help [command]
topo <command> --help
```

`topo help` shows the usage, then every command in one line each, three steps to start with, and where more help is. `topo help export` (or `topo export --help`) shows one page: what the command is for, its options, examples you can copy, and what to do next. If you mistype a command, `topo` suggests the one you probably meant.

## Colour

Help, errors, the `Next:` hints and the result of `topo check` are coloured when the output is a terminal. A pipe or a file gets plain text. Set `NO_COLOR=1` to turn colour off. Set `FORCE_COLOR=1` to keep it when you pipe the output, for example into `less -R`. On Windows, colour shows in Windows Terminal, VS Code, ConEmu and any terminal that sets `TERM`.

## `examples`

```sh
topo examples [name] [--out <dir>]
```

Lists the twenty-seven example workspaces that are inside the program, with their titles. Name one to print its `workspace.topo`. With `--out`, it writes that example, and any example it imports, into a folder. Without a name, `--out` writes all of them. Then `topo serve <dir>` opens them.

## `import`

```sh
topo import <bill> [--out <dir>] [--system <id>] [--depth <n>] [--owner <pod>] [--force]
```

Reads a bill of materials and writes it as a workspace: a system with a box for each part, a connection for each dependency, and tags for licences, known vulnerabilities, weak cryptography, TLS versions and quantum safety that your `rule` blocks can check. It reads CycloneDX as JSON or XML (software, hardware and cryptographic bills) and SPDX as JSON.

Without `--out` it prints the workspace, so you can pipe it. With `--out` it writes `workspace.topo` into that folder, and refuses to replace one that is there unless you add `--force`. `--system` names the system that holds the parts. `--depth` follows dependencies that many steps from the thing the bill describes, where the default keeps every part. `--owner` names a pod or team, so that `topo check` does not warn that the system has no owner.

Exit code 1 if the file cannot be read, is not CycloneDX (JSON or XML) or SPDX JSON, or an option is wrong. The [guide](../guides/security-and-supply-chain.md) says what the tags mean.

## `home`

```sh
topo home [--init]
```

Prints where `topo` keeps its own files: `~/.topo`, or the folder named in the `TOPO_HOME` environment variable. Without `--init` it only looks, and says what is there. With `--init` it creates the folder with a `workspaces` folder for your own workspaces, a copy of the examples in `examples`, and a `config.json`. It never overwrites a file that is already there, and it never holds secrets.

`config.json` can set two things:

```json
{
  "port": 4321,
  "format": "html"
}
```

- **`port`** is the port `topo serve` uses when you do not give `--port`.
- **`format`** is the format `topo export` uses when you do not give `--format`.

Any other setting is an error, so a typo does not go unnoticed. A flag on the command line always beats the file.

With no workspace named, `topo serve` opens the current folder if it holds a workspace. If it does not, it opens the `workspaces` folder in your home folder, as soon as that folder exists, even when it is empty. Only if there is no such folder does it open the examples there, and the examples are a copy to look at: the page does not offer to make new workspaces in them. If there is nothing at all yet, a first run makes `~/.topo/workspaces` for you (and nothing else), says so, and opens the page where you can make your first workspace. If it cannot make the folder, it says why and what to do instead. So after `topo home --init`, or after that first run, `topo serve` opens the same folder from anywhere, and what you make there is found again next time. The page, and the message `topo serve` prints, say which folder new workspaces are saved in.

## `language`

```sh
topo language
```

Prints the Topo language reference that belongs to this program. Write to this, not to a copy from somewhere else, because the language changes between versions.

## `agent`

```sh
topo agent [name] [--out <dir>]
topo agent install|remove|check [--for <assistant>[,…]|all|auto] [--dir <folder>] [--dry-run] [--force]
topo agent assistants
```

With no word, lists the steering and skills for an AI agent. Name one (`steering`, `scan-repository`, `draw-architecture`, `check-architecture`, `write-architecture-docs`, `import-bills` or `review-compliance`) to print it. With `--out`, it writes all of them, the language reference and a `VERSION` file into a folder. They match this program, so run it on the machine where the agent works.

`install` writes them where each assistant reads them: `agents` (AGENTS.md), `claude`, `copilot`, `cursor`, `kiro`, `windsurf`, `cline` and `gemini`. The skills are Agent Skills folders (`.agents/skills/`, `.claude/skills/`, `.kiro/skills/` or `.cline/skills/`) and the rules are a block or a file in the place that assistant reads first. `--for` takes names separated by commas, `all`, or `auto`, the default, which means the assistants the folder already has, or `AGENTS.md` if none. `--dir` is the repository folder (the current one by default). `--dry-run` says what would change and writes nothing. In a file that people also write in, only a block between `<!-- topologue:begin -->` and `<!-- topologue:end -->` is added or replaced. Any other file is rewritten only if it carries the Topologue mark; one of yours with the same name is left alone unless you add `--force`. Running it again changes nothing.

`check` says for each file `current`, `stale` (written by another version of topo) or `missing`, and exits 1 unless all are current. `remove` takes away the blocks and the marked files, gives your own text back as it was, and removes folders left empty. `assistants` lists each assistant and what it gets. See [Use Topologue with an AI agent](../guides/ai-agents.md).

## `version`

```sh
topo version
topo --version
```

`topo version` prints two lines: the version, then what it runs on (Node.js, the system and its chip). Put both in a bug report. `topo --version` (or `-v`) prints only the version number, for a script to read.

Early versions are named `alpha`, `beta` or `rc`. To update, use the way you installed topo: `brew upgrade topo`, `scoop update topo` or `npm install --global @gpachnanda/topologue`.

## `serve`

```sh
topo serve [workspace] [--port <number>]
```

Opens the browser editor on `127.0.0.1`. Default port 4321. In the page you can look at every view, change the workspace by editing its text (with live problems, buttons and cards that write the text for you; nothing is written until you press **Save to files**), drag boxes (kept in `topo.layout.json` beside `workspace.topo`), and press **Auto-arrange this diagram** (in the **Edit** tab) to go back to automatic placement. Saves, including moves, can be undone.

## `icons`

```sh
topo icons [--out <dir>]
```

Lists the shapes you can give a box in a `.topo` file, as the `shape` or `icon` property (`database`, `queue`, `browser` and so on). You only need it while writing a workspace by hand, to find a name. With `--out` it also writes `icons.svg`, a sheet that shows each one.

> **Other commands**
>
> The language reference lists more commands (`fmt`, `import`, `query`, `edit`, `mcp`). They are planned and do not exist yet.
