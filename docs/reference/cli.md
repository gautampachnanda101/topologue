---
title: Command line
description: Every command and option.
---

# Command line

Run from the project folder as `npm run topo -- <command>`. Add `--help` to any command to print the usage and exit.

```sh
npm run topo -- --help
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

## Make targets

`make setup`, `make serve`, `make check`, `make qa`, `make export`, `make demo`, `make clean`, and `make help` to list them.

!!! honest "Other commands"
    The language reference lists more commands (`check`, `fmt`, `import`, `query`, `edit`, `mcp`). They are planned and do not exist yet.
