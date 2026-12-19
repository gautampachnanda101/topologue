---
title: Use it in a pipeline
description: Check your architecture and redraw it on every build.
---

# Use it in a pipeline

Because exports are deterministic, you can check and draw on every build, then commit or publish the result. Install `topo` on the build machine first; [Install Topologue](../start/install.md) says how.

```sh
topo check my-shop --strict
topo export my-shop --format html,svg,markdown --out public/architecture
```

- `topo check` exits 1 on an error, or on a warning with `--strict`, so a broken arrow or a broken rule stops the build.
- `topo export` also fails when the description does not resolve.
- The same files give the same bytes, so `git diff` on the output shows real changes.
- Nothing uses the network.

## Fail when committed diagrams are out of date

If you keep the exported diagrams in git, let the build compare them with the workspace:

```sh
topo check my-shop --against docs/diagrams --format svg,markdown
```

It says which files are missing or out of date, and exits 1. Run `topo export` again to rewrite them.
