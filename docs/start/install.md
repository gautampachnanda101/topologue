---
title: Install Topologue
description: Get the topo program running on your computer in a few minutes.
---

# Install Topologue

Topologue is one program, `topo`. It draws on your own computer and never needs an account or a network connection. Every guide on this site uses `topo` and nothing else.

## Get the program

!!! honest "No release is published yet"
    The commands below work from the first release, `v0.1.0`, which has not been published yet. Until then you can build the program from its source; [CONTRIBUTING.md](https://github.com/gautampachnanda101/topologue/blob/main/CONTRIBUTING.md) has the steps.

Pick the one that suits your computer.

=== "Homebrew (macOS and Linux)"

    ```sh
    brew install gautampachnanda101/tap/topo
    ```

    This installs one file, `topo`. It needs nothing else, not even Node.js.

=== "Scoop (Windows)"

    ```powershell
    scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket
    scoop install topo
    ```

    This installs one file, `topo.exe`. It needs nothing else, not even Node.js.

=== "npm (any system with Node.js 22.8 or newer)"

    ```sh
    npm install --global @gpachnanda/topologue
    ```

    This installs one script with no other packages.

    To try it without installing anything, run it with npx: `npx @gpachnanda/topologue examples --out playground`. The package has one program, `topo`, so npx runs it.

    Early builds are marked `alpha`, `beta` or `rc`. To try one, run `npm install --global @gpachnanda/topologue@alpha`, or install `topo-alpha` with Homebrew or Scoop, or download it from the GitHub releases page. `topo-alpha` and `topo` both install a program called `topo`, so you can have only one of them at a time.

=== "Download the file"

    Each release on [GitHub](https://github.com/gautampachnanda101/topologue/releases) has one archive for each system: `topo_Darwin_arm64.tar.gz`, `topo_Darwin_x86_64.tar.gz`, `topo_Linux_arm64.tar.gz`, `topo_Linux_x86_64.tar.gz` and `topo_Windows_x86_64.zip`, and a `checksums.txt` file. Unpack the archive and put `topo` somewhere on your path.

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
| `topo: command not found` | Open a new terminal, so your path is read again. If that does not help, check that the folder the installer used is on your path. |
| `address already in use` | Another program has port 4321. Add `--port 5000` (or any free port) to the command. |

`topo home --init` creates `~/.topo`, where `topo` keeps your settings, a copy of the examples and your own workspaces.

More fixes are on the [FAQ](../guides/faq.md).

Next: [write your first workspace](first-workspace.md).
