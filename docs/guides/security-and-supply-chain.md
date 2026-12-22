---
title: Check security, runtime and supply chain
description: See who can reach what, where software runs and what has no spare, and turn a software or cryptographic bill of materials into a workspace you can check.
---

# Check security, runtime and supply chain

Topologue draws three pictures that answer questions about risk, and one command, `topo import`, that reads a bill of materials. This page shows each one on an example you can open now.

Nothing here needs a new kind of file. The pictures are drawn from the protocol, data, tags, deployments and rules you already write.

## See who can reach what

Open the **Security** tab of a workspace that states a protocol, a kind of data, or a sensitive tag.

```sh
topo serve examples/platform-runtime
```

The picture has:

- **A boundary for each system.** People and outside systems sit apart, outside every boundary.
- **A line label for the protocol and what the line carries**, such as `https · restricted` or `tls 1.3 · pci`. A heavy line has `criticality=high`. A dashed line is asynchronous.
- **A ⚠ and a coloured line** where a connection crosses a boundary without encryption. Red means an error, and amber means something to look at. The words are always there too, so colour is never the only signal.
- **A Findings box**, and a list of findings on each box that a finding is about. Choose a box to read them.

To get a Security tab, write the facts on your connections:

```topo
shopper -> front.web "browses" protocol=https
front.web -> shop.api "calls" protocol=https data=restricted criticality=high
shop.worker -> processor "charges cards" protocol=http data=pci
shop.api -> shop.cache "keeps sessions" protocol="tls 1.0"
```

### What it finds

| Finding | When |
| --- | --- |
| Crosses a boundary over a protocol that does not encrypt | The protocol is one that sends in the clear, such as `http`, `tcp`, `amqp` or `redis`. Always an error. |
| Crosses a boundary and states no protocol | The line carries `data`, or an end is tagged `pci`, `pii` or `secret`. An error if it carries data, a warning if not. A line that carries nothing sensitive is not reported, so a workspace that never mentions protocols is not flooded. |
| Uses SSL, or TLS before 1.2 | Anywhere, inside a boundary too. Write the version in the protocol: `protocol="tls 1.3"`. |
| A sensitive part the outside can reach | Counts the steps from a person or an outside system to a part tagged `pci`, `pii` or `secret`. |
| Not quantum safe | A part tagged `quantum-vulnerable`. A part tagged `quantum-safe` is marked, and not reported. |

A protocol that is neither known to encrypt nor known to send in the clear, such as a message format like `iso20022`, is shown and not judged.

Up to ten connections, every line is drawn. In a larger workspace only the lines that state a protocol or data, or have a finding, are drawn, so the picture stays readable.

These findings are in the picture, not in `topo check`. To make something stop a build, write a `rule` (see [Rules and decisions](../concepts/governance.md)).

## See where everything runs

Open the **Infrastructure** tab of a workspace that has a `deployment` with `run` lines.

```sh
topo serve examples/platform-runtime
```

It draws every deployment in one picture: regions, zones, clusters and nodes as nested boundaries, with the software on each, its copies (`×4`), size and scaling. It adds two things the deployment views do not:

- **Runs once: no spare** is written inside any box that is placed once in the whole workspace, so a single failure takes it down.
- **Not placed anywhere (n)** is one box that lists the software no deployment places.

Software that a managed service runs for you, such as a CDN, shows up under **Not placed anywhere** until you place it. That is a prompt to say where it runs, not an error.

## Turn a bill of materials into a workspace

`topo import` reads a bill of materials and writes it as Topo text. It reads **CycloneDX JSON** (software bills and cryptographic bills) and **SPDX JSON**. It does not read XML.

```sh
topo import examples/software-bill/sbom.cdx.json --out supply-chain --owner platform-team
topo check supply-chain
topo serve supply-chain
```

Run without `--out`, it prints the text so you can pipe it. It will not replace a workspace that is already there unless you add `--force`. `--depth 1` keeps only direct dependencies, and `--system` names the system that holds the parts.

What you get:

- One system, named for what the bill describes, with a box for each part. A library or framework is a `library`, and anything else is a `container`.
- A typed connection for each dependency: `type=depends-on` for dependencies, and `type=uses` for what a certificate, key or protocol is built on.
- Tags a rule can check: `licence-mit`, `vulnerable`, `severity-high`, the vulnerability id, `direct` for what the described thing uses itself, and `weak-crypto`.
- Properties that keep the facts: `x-version`, `x-purl`, `x-licence` and `x-vulnerabilities`.

The first lines of the example workspaces are exactly what `topo import` writes, and a test checks that. What follows is written by hand: a team, rules and a view.

### Rules over a software bill

```topo
rule no-strong-copyleft "No part may use a strong copyleft licence" {
  deny element where tags contains licence-gpl-3-0-only
  severity error
}
rule no-critical-vulnerabilities "No part may have a critical vulnerability" {
  deny element where tags contains severity-critical
  severity error
}
```

`topo check` fails when a part breaks one. The example holds today: its worst vulnerability is `high`. Change the second rule to `severity-high` and the check names the part.

### A cryptographic bill

```sh
topo serve examples/crypto-bill
```

For a cryptographic bill each algorithm, certificate, key and protocol is a box. The description says what the bill says:

- **TLS version.** A protocol reads `protocol tls 1.3`, and is tagged `tls-1-3`. SSL and TLS before 1.2 are tagged `weak-crypto`.
- **Quantum safety.** An algorithm with a NIST quantum security level of 1 or more is tagged `quantum-safe`. Level 0 is `quantum-vulnerable`. A bill that does not say is not guessed at. The **Security** tab marks each, and warns about the vulnerable ones.
- **Weak algorithms.** MD2, MD4, MD5, SHA-1, DES, 3DES, RC2, RC4, Blowfish and RIPEMD-128, or any algorithm below 112 bits of classical security, are tagged `weak-crypto`.

```topo
rule no-weak-crypto "No weak algorithm or protocol may be in use" {
  deny element where tags contains weak-crypto
  severity error
}
```

### What import does not do

- It does not read XML bills, or hardware bills beyond what CycloneDX puts in `components`.
- It does not draw licences grouped or coloured, or link a part to the system that ships it. Write that link yourself.
- It keeps every part unless you give `--depth`. A large bill makes a large workspace.
- It reads a bill. It does not write one yet.

See also: [The command line](../reference/cli.md#import) · [Where it runs](../concepts/deployment.md) · [Rules and decisions](../concepts/governance.md)
