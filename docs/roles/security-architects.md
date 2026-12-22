---
title: For security architects
description: Show who can reach what, where the keys live and which rules keep it that way.
---

# For security architects

You need to know what faces the internet, what sits in compliance scope, and whether someone has quietly added a path to the card data.

## What you get

- **A network edge you can read.** DDoS protection, firewall and gateway are drawn in the order traffic meets them, with their own shapes.
- **Scope as tags.** Tag what is in PCI or regulated scope (`tags [pci, regulated]`).
- **Rules that say no.** A `deny` rule can say that only the payments API may reach the card vault. A call that breaks it shows up under **Problems** in the editor.
- **A Security picture.** Every connection that crosses a boundary without encryption, old TLS, algorithms that are not quantum safe and sensitive parts the outside can reach, drawn and listed. See [Check security, runtime and supply chain](../guides/security-and-supply-chain.md).
- **Bills of materials.** `topo import` turns a CycloneDX or SPDX file into a workspace your rules can check.
- **Owners on every system.** Each system names the team that owns it, so a finding has someone to go to.

## Try it

```sh
topo serve examples/security-architecture
```

Add a call from the fraud analyst straight to the payments API, then read the warning in **Problems**.

> **What it doesn't do**
>
> `topo export` doesn't run your rules. Run `topo check` for that: it exits 1 on a broken rule, so a pipeline can stop on it. See [Use it in your pipeline](../guides/pipeline.md).

See also: [Rules and decisions](../concepts/governance.md) · [Who owns what](../concepts/ownership.md)
