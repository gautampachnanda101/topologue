---
title: Use it in a pipeline
description: Draw your architecture on every build.
---

# Use it in a pipeline

Because exports are deterministic, you can draw on every build and commit or publish the result.

```sh
npm ci
npm run build
npm run topo -- export my-shop --format html,svg,markdown --out public/architecture
```

- Exports fail with a non-zero exit when the description does not resolve, so a broken arrow stops the build.
- The same files give the same bytes, so `git diff` on the output shows real changes.
- Nothing uses the network.

!!! honest "No `topo check` yet"
    Your own rules are not run by `export`. A dedicated check command is planned.
