---
title: Install Topologue
description: Get the topo program running on your computer in a few minutes.
---

# Install Topologue

Topologue is one program, `topo`. It draws on your own computer and never needs an account or a network connection. Every guide here uses `topo` and nothing else.

## Get the program

> **This is an early version.** What you can install today is a pre-release, `0.1.0-alpha`. It works, but expect rough edges, and things will change. There is no stable release yet, so every route below gives you the newest alpha.

Pick one.

### Homebrew (macOS and Linux)

```sh
brew install gautampachnanda101/tap/topo
```

This installs one file, `topo`. You don't need Node.js. To update later, run `brew upgrade topo`.

### Scoop (Windows)

```powershell
scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket
scoop install topo
```

This installs one file, `topo.exe`. You don't need Node.js. To update later, run `scoop update topo`.

### npm (needs Node.js 22.8 or newer)

```sh
npm install --global @gpachnanda/topologue
```

This installs one script and nothing else. To update later, run the same command again.

To try it without installing anything, use npx: `npx @gpachnanda/topologue examples --out playground`. The package has one program, `topo`, so npx runs that.

Early builds are named `alpha`, `beta` or `rc`. Until a stable release exists, a plain install gets the newest one. After that, a plain install gets the stable version, and you can ask for an early build by name, for example `@gpachnanda/topologue@alpha`.

### Download the file

Each release on [GitHub](https://github.com/gautampachnanda101/topologue/releases) has one archive for each system: `topo_Darwin_arm64.tar.gz`, `topo_Darwin_x86_64.tar.gz`, `topo_Linux_arm64.tar.gz`, `topo_Linux_x86_64.tar.gz` and `topo_Windows_x86_64.zip`, plus a `checksums.txt` file. Unpack the archive and put `topo` somewhere on your path.

## Check that it works

```sh
topo --version
topo --help
```

`topo --version` prints the version, which starts with `0.1.0-alpha` for now. `topo --help` lists every command and the formats you can export.

Then try it on an example:

```sh
topo examples --out playground
topo serve playground
```

The first command writes a copy of the twenty-one examples. The second opens them in your browser, where you can click around and change things without touching anything else.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `node: command not found` (npm only) | Install Node.js 22.8 or newer from [nodejs.org](https://nodejs.org/). Homebrew, Scoop and the downloaded file do not need Node.js. |
| A message about the Node.js version (npm only) | Switch to 22.8 or newer. Version managers such as asdf and nvm both work. |
| `topo: command not found` | Open a new terminal, so your path is read again. If that does not help, check that the folder the installer used is on your path. |
| `address already in use` | Another program has port 4321. Add `--port 5000` (or any free port) to the command. |

`topo home --init` creates `~/.topo`, where `topo` keeps your settings, a copy of the examples and your own workspaces.

More fixes are on the [FAQ](../guides/faq.md).

Next: [write your first workspace](first-workspace.md).
