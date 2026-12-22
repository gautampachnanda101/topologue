---
title: For platform engineers
description: Keep the software catalog and the architecture pictures from drifting apart.
---

# For platform engineers

You run a developer portal such as Backstage. You want every system in the catalog, with the right owner, without typing it twice.

## What you get

- **A catalog file from the model.** `topo export --format backstage` writes `catalog-info.yaml` with domains, systems, components, resources, APIs and groups.
- **Checked by the Backstage library.** Every example's catalog file has been accepted by `@backstage/catalog-model`, and every reference in it resolves.
- **Imported workspaces keep their names.** An imported workspace gets the same names as in its own export, so the catalog links up.
- **One source of truth.** Edit the `.topo` file, export again, commit the result.

- **An Infrastructure picture.** Everything that runs where, with what runs once and what no deployment places marked. See [Check security, runtime and supply chain](../guides/security-and-supply-chain.md).

## Try it

```sh
topo serve examples/banking
```

Export `backstage` for the banking example and register the file in Backstage. Read step 3 of [Use your exports](../guides/use-your-exports.md).

> **What it doesn't do**
>
> Topologue doesn't have a Backstage plugin yet. It writes the catalog file, and you register it yourself.

See also: [Use your exports](../guides/use-your-exports.md)
