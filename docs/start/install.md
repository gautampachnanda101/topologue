---
title: Install Topologue
description: Get the topo program running on your computer in a few minutes.
---

# Install Topologue

Topologue is one program, `topo`. It draws on your own computer and never needs an account or a network connection. Every guide on this site uses `topo` and nothing else.

## Get the program

!!! honest "Only a pre-release is published"
    Topologue is at `0.1.0-alpha`. It works, and it is early: expect rough edges and changes between builds. There is no stable `v0.1.0` yet, so the program is called `topo-alpha` in Homebrew and Scoop. Once a stable release exists, `topo` takes its place.

Pick the one that suits your computer.

=== "Homebrew (macOS and Linux)"

    ```sh
    brew install gautampachnanda101/tap/topo-alpha
    ```

    This installs one file, `topo`. It needs nothing else, not even Node.js.

=== "Scoop (Windows)"

    ```powershell
    scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket
    scoop install topo-alpha
    ```

    This installs one file, `topo.exe`. It needs nothing else, not even Node.js.

=== "npm (any system with Node.js 22.8 or newer)"

    ```sh
    npm install --global @gpachnanda/topologue@alpha
    ```

    This installs one script with no other packages.

    To try it without installing anything, run it with npx: `npx @gpachnanda/topologue@alpha examples --out playground`. The package has one program, `topo`, so npx runs it.

=== "Download the file"

    Each release on [GitHub](https://github.com/gautampachnanda101/topologue/releases) has one archive for each system: `topo_Darwin_arm64.tar.gz`, `topo_Darwin_x86_64.tar.gz`, `topo_Linux_arm64.tar.gz`, `topo_Linux_x86_64.tar.gz` and `topo_Windows_x86_64.zip`, and a `checksums.txt` file. Unpack the archive and put `topo` somewhere on your path.

Whichever you choose, you get a program called `topo`. `topo-alpha` and a later stable `topo` both install it, so you can have only one of them at a time.

## Check that it works

```sh
topo --version
topo --help
```

You should see a version that starts with `0.1.0-alpha`, then a short description of every command and a list of formats. If you do, you are ready.

!!! tip "Try it on a real example straight away"
    ```sh
    topo examples --out playground
    topo serve playground
    ```
    The first command writes a copy of the twenty-one examples. The second opens them in your browser. You can click around and change things without touching anything else.

## If something goes wrong

| What you see | What to do |
| --- | --- |
| `node: command not found` (npm only) | Install Node.js 22.8 or newer from [nodejs.org](https://nodejs.org/). Homebrew, Scoop and the downloaded file do not need Node.js. |
| A message about the Node.js version (npm only) | Switch to 22.8 or newer. Version managers such as asdf and nvm both work. |
| `No available formula` or `no manifest` | You asked for `topo`. Use `topo-alpha` until a stable release is published. |
| `topo: command not found` | Open a new terminal, so your path is read again. If that does not help, check that the folder the installer used is on your path. |
| `address already in use` | Another program has port 4321. Add `--port 5000` (or any free port) to the command. |

`topo home --init` creates `~/.topo`, where `topo` keeps your settings, a copy of the examples and your own workspaces.

More fixes are on the [FAQ](../guides/faq.md).

Next: [write your first workspace](first-workspace.md).
