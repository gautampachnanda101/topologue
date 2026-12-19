---
title: Several teams, several repositories
description: Bring other workspaces in without owning them.
---

# Several teams, several repositories

Each team can keep its own workspace and import the others.

```topo
workspace company "Company" {
  import platform from "./platform"
  import orders from "./team-orders"
}
```

Things from an import are referred to as `platform.something`. They are marked *imported* in the editor and are read-only: Topologue will not change someone else's files.

The [federated](https://github.com/gautampachnanda101/topologue/tree/main/examples/federated) and [banking](https://github.com/gautampachnanda101/topologue/tree/main/examples/banking) examples show it working.

!!! honest "Local paths only"
    Imports from a local path work. Imports from a git address, and pinning them in a lock file, are planned.
