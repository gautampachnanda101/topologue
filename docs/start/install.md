---
title: Install Topologue
description: Get Topologue running on your computer in a few minutes.
---

# Install Topologue

You need Node.js and a terminal. That is all. Topologue draws on your own computer and never needs an account or a network connection.

## What you need

- **Node.js 22.8 or newer.** Run `node --version` to check.
- **A copy of the project.** Clone the repository or download it.
- **`make`**, if you have it. It is a shortcut, not a requirement.

## Set it up

Open a terminal in the project folder and run:

```sh
make setup
```

This checks your Node.js version, installs what Topologue needs, builds it, and turns on a pre-commit check that builds and tests before every commit, and a pre-push check that runs the full 100% coverage gate, the same one the pull request runs. It takes a few minutes. `git push --no-verify` skips it.

No `make`? Run the two steps yourself:

```sh
npm ci
npm run build
```

## Check that it works

```sh
npm run topo -- --help
```

You should see a short description of the `export` command and a list of formats. If you do, you are ready.

!!! tip "Try it on a real example straight away"
    ```sh
    make serve
    ```
    This opens a throwaway copy of the examples in your browser, so you can click around and change things without touching the real files.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `node: command not found` | Install Node.js 22.8 or newer from [nodejs.org](https://nodejs.org/). |
| A message about the Node.js version | Switch to 22.8 or newer. Version managers such as asdf and nvm both work. |
| `address already in use` | Another program has port 4321. Add `--port 5000` (or any free port) to the command. |

More fixes are on the [FAQ](../guides/faq.md).

Next: [write your first workspace](first-workspace.md).
