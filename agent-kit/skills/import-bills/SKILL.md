---
name: import-bills
description: Turn a software, hardware or cryptographic bill of materials (CycloneDX or SPDX) into a Topologue workspace, add the rules that decide what is allowed, and say what the bill shows. Use when asked to read an SBOM or CBOM, check licences, vulnerabilities or weak cryptography, or to join a bill to an existing workspace.
---

# Import a bill of materials

Read a bill with the program, never by hand. The program writes the parts, the dependencies and the tags; you add the rules and report what they find.

## 0. Match the program

The language and the commands change between versions. Read them from the program you will run, not from a copy.

```sh
topo --version
topo language
```

Use `topo`. If it is not on the PATH, say so and stop: do not install it and do not try another way to run it. Tell the person how to install it themselves: `brew install gautampachnanda101/tap/topo` (macOS and Linux), `scoop install topo` on Windows (after `scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket`), or `npm install --global @gpachnanda/topologue`. However it was installed, the command is the same. If this skill is older or newer than the program, `topo agent check` says so, and `topo agent install` brings the skills up to date.

## Ground rules

- **Use the bill you were given.** Do not download one, and do not run a scanner to make one. If there is no bill, say so and stop.
- **Do not edit the imported workspace.** It is written by `topo import` and is read again when the bill changes. Put your own elements, owners and rules in a separate workspace that imports it.
- **Never invent a licence, a version or a vulnerability.** If the bill does not say it, the picture does not say it.

## 1. Import

```sh
topo import sbom.json --out supply-chain --owner platform-team
topo import cbom.json --out crypto --owner security
```

It reads CycloneDX as JSON or XML and SPDX as JSON. Add `--depth 1` for direct dependencies only. It refuses to replace a folder unless you add `--force`. Then:

```sh
topo check supply-chain
```

## 2. Join it to a workspace

In the workspace that holds your teams and systems, import the folders you made:

```text
workspace release "Release" {
  version 1
  import software from "./supply-chain"
  import crypto from "./crypto"
}
```

`examples/bills-together` is a working example of both bills in one workspace.

## 3. Write the rules

The import tags each part: `licence-<id>`, `severity-low`, `severity-medium`, `severity-high`, `severity-critical`, `weak-crypto`, `quantum-safe` and `quantum-vulnerable`. A rule over those tags is checked by `topo check`:

```topo
workspace shop "Shop" {
  version 1
}

team shop-team "Shop team" {
  lead "@sam"
}

system orders "Orders" {
  owner shop-team
  container api "Orders API" {
    tags [library, licence-mit]
  }
}

rule no-strong-copyleft "No strong copyleft in what we ship" {
  deny element where tags contains licence-gpl-3-0-only
  severity error
}
```

Ask the person which licences and which severities their policy denies. Do not choose for them. `severity error` stops a build; `severity warning` does not.

## 4. Look at the result

```sh
topo export release --format svg --out pictures
```

The **Bill of materials** picture shows the parts, with the vulnerabilities and licences on each, and the **Compliance** picture says whether each system is red, amber or green and why. The `review-compliance` skill reads that picture.

## 5. Report

Say how many parts were read, which rules you added and why, and what is red or amber, each with the part and the bill it came from. Say what the bill did not contain, for example no vulnerability data. A bill with no vulnerability data does not mean nothing is vulnerable.
