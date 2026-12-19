---
title: Command line
description: Every command and option.
---

# Command line

Run from the project folder as `npm run topo -- <command>`.

## `export`

```sh
topo export [workspace] --format <format>[,<format>…] [--view <id>] [--out <dir>]
```

- `--format` takes one or more names, or `all`.
- `--view` draws one view.
- `--out` is needed for formats that write files.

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
