---
title: What works today
description: An honest list of what is built, and what is only planned.
---

# What works today

We would rather you know now.

## Built

- The Topo language, with ownership, flows, schemas, deployments, decisions and rules.
- Reading OpenAPI, AsyncAPI and JSON Schema files, read only.
- Views: landscape, context, container, component, flow and deployment, plus API, event, data and decision views.
- 38 export formats, with our own SVG, PNG and PDF writers. 24 are verified in a real tool and 14 are awaiting user feedback (see below).
- The browser editor for `.topo` files.
- Security and Infrastructure pictures, and `topo import` for CycloneDX and SPDX bills of materials in JSON (see [the guide](../guides/security-and-supply-chain.md)). Tested by scripts, not yet checked with real bills from real tools, and not in a real diagram tool.
- Writing bills of materials from the model, a picture of each bill of materials, and a **Compliance** board with red, amber and green for every system, team and organisation, from your rules and data (see [the guide](../guides/compliance.md)). The bills have not been run through a real scanner.
- Backstage import, and Structurizr and LikeC4 export. The Backstage export names the workspace `uuid` in `topologue.dev/workspace` on every entity.
- `topo scan`, which finds the workspaces under a folder and says which lack a uuid or a current export.
- `topo uuid`, and `manifest.json` beside every export folder, which `topo check --against` compares. Tested by scripts; the Backstage plugin that reads them is not built yet.
- Several hundred AWS, Azure and Google Cloud service names, and your own icon folder.

## Not checked yet

- 24 of the 38 formats are verified in a real tool (see [Formats](formats.md)). The other 14 are awaiting user feedback: they are supported, but no real tool has accepted them yet. [Tell us how one worked for you](https://github.com/gautampachnanda101/topologue/issues/new?template=format-feedback.yml).
- The browser editor has been tested by scripts, not yet by many people.
- Performance and size targets have not been measured.

## Planned

- Writing changes back to OpenAPI and AsyncAPI files.
- Comparing versions, and showing the impact of a change.
- Importing other tools' diagrams.
- A `check` command for pipelines.
- An MCP server for AI assistants. The package folder exists but has no code.
- A Backstage plugin.
- Imports from git addresses.
- Official vendor icon packs, and clouds beyond AWS, Azure and Google Cloud.

The full table is in [SPEC.md](https://github.com/gautampachnanda101/topologue/blob/main/SPEC.md).
