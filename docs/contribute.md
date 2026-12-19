---
title: Contribute
description: How to change Topologue and build this site.
---

# Contribute

## Set up

Run `make setup`. It checks your Node.js version (22.8 or newer), installs the dependencies, builds the project and turns on two git hooks: a pre-commit check that builds and tests, and a pre-push check that runs the full 100% coverage gate. `git push --no-verify` skips the push check. `make help` lists every command.

## The rules

Read [AGENTS.md](https://github.com/gautampachnanda101/topologue/blob/main/AGENTS.md). In short:

- 100% test coverage on lines, branches and functions.
- Every feature has an example and documentation.
- A bug gets a failing test first.

Run `make check` before you open a pull request. `make qa` checks that no line runs through a box.

## Licence

Topologue is source-available under the Business Source License 1.1. Read [LICENSE](https://github.com/gautampachnanda101/topologue/blob/main/LICENSE) and [CONTRIBUTING.md](https://github.com/gautampachnanda101/topologue/blob/main/CONTRIBUTING.md) before you send a change.

## Build this site

```sh
pip install -r docs-requirements.txt
mkdocs serve
```

The site is published from `docs-requirements.lock`, which pins every package the build installs, with its hashes. When you change `docs-requirements.txt`, make a new lock: download the packages for Linux and Python 3.11 with `pip download`, and write each package's `==version` and every `--hash=sha256:…` that PyPI lists for it.

`topo language` and `topo agent` print text that is embedded in the program from `docs/dsl.md` and `agent-kit/`. After you change either, run `make kit`; a test fails when the embedded copy is out of date.

The pictures come from `scripts/site-assets.mjs`, which draws them from the examples.

## Build the single-file program

`node scripts/build-binary.mjs` (after `npm run build`) writes `dist/topo`, one executable that needs no Node.js and no packages. It bundles the program with esbuild and copies it into a copy of Node.js with postject. Those two tools are needed only to build it. Install them once with `npm install --save-dev esbuild postject`.

This script has not been run end to end yet, because the tools could not be installed where it was written. Treat the binary as unverified until it has been built and run on each platform.
