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

## `check`

```sh
topo check [workspace] [--strict] [--against <dir> --format <format>[,<format>…]]
```

Lists the errors and warnings in the workspace, including your `rule` blocks. Exit code 1 on an error, or on a warning with `--strict`. With `--against`, it also exports the formats and fails if a file in the folder is missing or differs, so a pipeline can catch diagrams that are out of date.

## `formats`

```sh
topo formats [format]
```

Says what to do with the files each format writes. Name a format to see only that one. After `topo export` writes up to three formats it prints the same hint for each, on the error output so the list of files stays clean. See [Use your exports](../guides/use-your-exports.md).

## `language`

```sh
topo language
```

Prints the Topo language reference that belongs to this program. Write to this, not to a copy from somewhere else, because the language changes between versions.

## `agent`

```sh
topo agent [name] [--out <dir>]
```

Lists the steering and skills for an AI agent. Name one (`steering`, `scan-repository`, `draw-architecture` or `check-architecture`) to print it. With `--out`, it writes all of them, the language reference and a `VERSION` file into a folder. They match this program, so run it on the machine where the agent works. See [Use Topologue with an AI agent](../guides/ai-agents.md).

## `--version`

```sh
topo --version
```

Prints the version of this program.

## `serve`

```sh
topo serve [workspace] [--port <number>]
```

Opens the browser editor on `127.0.0.1`. Default port 4321.

## `icons`

```sh
topo icons [--out <dir>]
```

Lists the built-in shapes, or writes them to a folder.

!!! honest "Other commands"
    The language reference lists more commands (`fmt`, `import`, `query`, `edit`, `mcp`). They are planned and do not exist yet.
