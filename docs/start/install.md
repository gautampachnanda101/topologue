---
title: Install Topologue
description: Get the topo program running on your computer in a few minutes.
---

# Install Topologue

Topologue is one program, `topo`. It draws on your own computer and never needs an account or a network connection. Every guide on this site uses `topo` and nothing else.

## Get the program

A ready-made `topo` file that needs nothing else installed is planned. It is not published yet, so today you build the program once from the project. You need:

- **Node.js 22.8 or newer.** Run `node --version` to check.
- **A copy of the project.** Clone the repository or download it.

Open a terminal in the project folder and run these three commands:

```sh
npm ci
npm run build
npm link -w packages/cli
```

This installs what Topologue needs, builds it, and puts `topo` on your path so it works from any folder.

## Check that it works

```sh
topo --version
topo --help
```

You should see the version, then a short description of every command and a list of formats. If you do, you are ready.

!!! tip "Try it on a real example straight away"
    ```sh
    topo examples --out playground
    topo serve playground
    ```
    The first command writes a copy of the twenty-one examples. The second opens them in your browser. You can click around and change things without touching anything else.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `node: command not found` | Install Node.js 22.8 or newer from [nodejs.org](https://nodejs.org/). |
| A message about the Node.js version | Switch to 22.8 or newer. Version managers such as asdf and nvm both work. |
| `topo: command not found` | Run `npm link -w packages/cli` again from the project folder, then open a new terminal. |
| `address already in use` | Another program has port 4321. Add `--port 5000` (or any free port) to the command. |

More fixes are on the [FAQ](../guides/faq.md). To work on Topologue itself, see [Contribute](../contribute.md).

Next: [write your first workspace](first-workspace.md).
