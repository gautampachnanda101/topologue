---
title: Contribute
description: How to change Topologue and build this site.
---

# Contribute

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

The pictures come from `scripts/site-assets.mjs`, which draws them from the examples.
