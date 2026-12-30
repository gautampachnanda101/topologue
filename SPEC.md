# Topologue — Product & Technical Specification

**Status:** Draft v0.4 — refocused on spec ↔ visual (supersedes v0.3)
**Owner:** @gautampachnanda101
**Name:** Topologue (`topologue`; CLI `topo`; language Topo, `.topo` files)

> **Scope in one line:** Topologue turns API and schema specs into visuals, and turns visual edits back into specs. Everything in this document serves one of those two directions, or delivers them into the tools teams already use (AI assistants, Backstage, diagram tools).
>
> **Naming-collision note:** `govuk-one-login/tech-docs` is an instance of the **GOV.UK Tech Docs Template** (a Middleman/Ruby static site generator), not Backstage. Backstage's own "TechDocs" plugin is unrelated. Section 15 covers the GOV.UK theme; Section 12 covers Backstage.

## 1. Problem

API contracts (OpenAPI, AsyncAPI, JSON Schema) are graph-shaped: shared types, `$ref`s, polymorphism, recursion, producers and consumers. But teams work with them in two disconnected ways:

1. **Reading them as trees or text.** Viewers such as Swagger UI, Redoc and Scalar render schemas as expandable trees, so "what uses this type?" and "what breaks if I change it?" mean manual searching.
2. **Redrawing them by hand.** For design reviews and architecture docs, people redraw the same types and services in draw.io, Lucidchart, Miro or a C4 tool. Those diagrams aren't connected to the spec, so they go stale, and changes agreed on a whiteboard have to be retyped into YAML.

Nothing keeps the spec and the picture of the spec in sync in **both directions**.

## 2. Vision

**Topologue is a two-way bridge between specs and visuals.**

- **Spec → visual:** any OpenAPI, AsyncAPI or JSON Schema document (or many at once) becomes an interactive schema graph, a C4 architecture view, or a file for any diagram tool, always generated from the spec and never drawn by hand.
- **Visual → spec:** editing the graph, editing an exported diagram, importing someone else's diagram, or asking an AI assistant produces a **validated, minimal, format-preserving change to the spec files**, shown as a diff before anything is written.

Both directions are available on three **first-class surfaces** with identical capabilities: the **visual app** (browser, VS Code, JetBrains), **AI assistants** (MCP), and **Backstage**. Diagram tools (draw.io, Lucidchart, Miro, Visio, Excalidraw, Mermaid, PlantUML, Structurizr, LikeC4) are supported in both directions from the start.

## 3. Goals

- **G1 Spec → visual.** Render OpenAPI 3.0/3.1, AsyncAPI 2.x/3.x and JSON Schema (draft-07, 2019-09, 2020-12) as one interactive schema graph, including cross-document links.
- **G2 Visual → spec.** Every edit made visually becomes a validated, minimal, format-preserving patch to the source files, with a diff and impact preview before saving.
- **G3 Diagram tools, both directions.** Export to and import from draw.io, Visio (and through it Lucidchart and Miro), Excalidraw, Mermaid, PlantUML, Structurizr and LikeC4 from the first releases. These languages are covered too (Section 7.1): Nomnoml, UMlet, DBML, Erd, BPMN, ActDiag, SeqDiag, BlockDiag, NwDiag, Pikchr, TikZ, Ditaa, Svgbob, GoAT, Vega, Vega-Lite, Lini, PacketDiag, Bytefield, RackDiag, Symbolator, WaveDrom and WireViz.
- **G4 C4, derived and editable.** C4 views generated from specs and the Backstage catalog, zoomable down to individual schema fields, with visual edits flowing back to specs or an overrides file.
- **G5 AI assistants as first-class.** Every capability in both directions is available in every mainstream AI assistant through one self-contained MCP package, in the same release as the visual app.
- **G6 Backstage, self-contained.** One Backstage plugin that needs no other plugins.
- **G7 Better than every competitor on these axes**, proven by published benchmarks (Section 17).
- **G8 Accessible by default.** WCAG 2.2 AA, with a non-visual equivalent of every visual action, and an optional GOV.UK Design System theme.
- **G9 Many diagram types, many architectures.** Beyond the schema graph and C4: ER, class, sequence, event-flow, state, deployment, dependency-matrix and API-surface views, all derived from the same model. They work for microservices, event-driven, CQRS/event-sourced, gateway/BFF, serverless, modular-monolith and data-pipeline architectures (Section 13.2–13.3).
- **G10 Architecture decisions, visualised.** Read existing ADR Markdown files, show them as timelines and decision graphs, attach them to the services and schemas they affect, and draft new ADRs from proposed spec changes (Section 13.4).
- **G11 Recognisable diagrams.** A built-in library of standard software shapes plus AWS, Azure, Google Cloud, Kubernetes and technology icon packs in every view and export, mapped to each diagram tool's own icon libraries (Section 13.5).

## 4. Non-goals

These are deliberately out of scope because they're neither spec → visual nor visual → spec:

- **Try-it-out HTTP clients, API playgrounds, mock servers, contract testing.** (Removed in v0.4.)
- **Docs-site features:** narrative MDX pages, SEO, hosted docs CMS (Mintlify, ReadMe, Redocly territory).
- **SDK or code generation.**
- **Hosted SaaS** accounts, billing and collaboration. Everything runs locally or self-hosted.
- **Linting rules and governance.** We show results from existing linters such as Spectral; we don't own rules.
- **Freeform whiteboarding.** Topologue edits things that map to a spec. It isn't a general drawing tool.
- **A general Markdown docs site.** ADRs are read and visualised as architecture records; other Markdown isn't rendered as a site.
- **ArchiMate/UML enterprise modelling, XML Schema/WSDL/SOAP.**
- **A GOV.UK reskin of the whole Backstage shell.** Only Topologue' own screens get the theme.

## 5. Users

| Persona | Spec → visual need | Visual → spec need |
|---|---|---|
| **Spec author / backend engineer** | See the real shape of a large spec; find usages; see the impact of a change before merging | Design and refactor schemas visually (add fields, rename with all `$ref`s updated, extract shared types) without hand-editing YAML |
| **Architect / tech lead** | Up-to-date C4 and schema diagrams for reviews, generated rather than drawn | Sketch a change in a diagram tool or on the graph and turn it into a spec change |
| **Developer using an AI assistant** | Ask "what uses `Customer`?" and get an exact, sourced answer plus the graph in the chat | Ask "add a `loyaltyTier` enum to `Customer` and use it in `order.created`" and get a reviewable spec diff |
| **Backstage platform engineer** | Every API in the catalog shown visually, plus derived C4 views, with no extra plugins | Engineers propose spec changes from the catalog page |
| **Public sector / GOV.UK team** | Accessible, GOV.UK-styled visuals | The same editing flow, fully keyboard and screen-reader operable |

## 6. Competitive landscape and how we win

### 6.1 Who does what today (November 2026)

| Tool | Spec → visual | Visual → spec | Diagram tools | C4 | AI (MCP) | Backstage |
|---|---|---|---|---|---|---|
| Scalar, Redoc/Redocly, Swagger UI, Stoplight Elements | ◐ tree-based reference views (Scalar and Redocly also accept AsyncAPI) | ❌ | ❌ | ❌ | ◐ (Scalar Agent) | ◐ via `api-docs` |
| **Stoplight Studio** (SmartBear) | ◐ | ◐ **form-based** visual editor for OpenAPI and JSON Schema | ❌ | ❌ | ❌ | ❌ |
| **Apicurio Studio** | ◐ | ◐ form-based designer for OpenAPI/AsyncAPI; reported deprecated in favour of Apicurio Registry's design features | ❌ | ❌ | ❌ | ❌ |
| Apidog | ◐ | ◐ form-based designer, bundled with testing | ❌ | ❌ | ? | ❌ |
| Swagger Editor, AsyncAPI Studio | ◐ preview | ❌ text editing only | ❌ | ❌ | ❌ | ❌ |
| JSON Schema Studio, jsonschema-diagram | ✅ graph, single JSON Schema | ❌ | ❌ | ❌ | ❌ | ❌ |
| EventCatalog | ◐ service and event graph | ❌ | ❌ | ◐ | ◐ | ❌ |
| Structurizr | ✅ C4 from a hand-written DSL (cloud service shut down 30 Sep 2026) | n/a (no specs) | ◐ exports | ✅ | ❌ | ❌ |
| IcePanel | ✅ C4, hand-modelled | n/a | ◐ | ✅ | ✅ | ❌ |
| LikeC4 | ✅ C4 from a hand-written DSL | n/a | ◐ | ✅ | ✅ | ❌ |
| log4brains, adr-tools, Backstage ADR plugin | ◐ ADRs as a site/list, not linked to the model | ◐ CLI templates | ❌ | ❌ | ❌ | ◐ (plugin) |
| draw.io, Lucidchart, Miro | ❌ (manual drawing) | ❌ | ✅ | ◐ shape libraries | ◐ | ❌ |

### 6.2 The gaps

1. **Visual editors are forms, not visuals.** Stoplight, Apicurio and Apidog edit a spec through form panels. None of them let you edit the *graph*: draw a reference, see a rename ripple through 40 `$ref`s, extract a shared type.
2. **Nobody round-trips with diagram tools.** Every diagram of an API in draw.io or Lucid is a dead copy.
3. **C4 tools model by hand.** Structurizr, IcePanel and LikeC4 models drift from the specs, and stop at "component", one level above the contracts.
4. **AI support is read-only chat over text.** No tool lets an assistant propose a *validated, structured* spec change and show it visually.

### 6.3 Where Topologue wins (each tied to a requirement and a benchmark)

| # | Axis | How | Requirement |
|---|---|---|---|
| 1 | Understanding a spec | Interactive graph across every document and format, with find usages, N-hop isolation and change impact | FR-1 to FR-8 |
| 2 | Editing a spec | Graph-native editing that produces minimal, format-preserving, validated diffs, with workspace-wide refactors | FR-9 to FR-14 |
| 3 | Diagram tools | Lossless round-trip of our own exports; best-effort import of anyone's diagrams; Visio as the bridge to Lucid and Miro | FR-15 to FR-19 |
| 4 | Architecture | C4 derived from specs and catalog, drill-down to fields, edits flow back | FR-20 to FR-23 |
| 5 | AI | Same read **and write** capabilities in every certified assistant, with the graph rendered in the chat | FR-24 to FR-26 |
| 6 | Backstage | One plugin, nothing else to install | FR-27, FR-28 |
| 7 | Accessibility | Every visual action has a keyboard and screen-reader equivalent | NFR-2 |

### 6.4 Parity bar (where we must match, not win)

| Capability | Benchmark | Parity bar |
|---|---|---|
| Form-style editing for people who prefer it | Stoplight Studio | Property panel with type, format, enum, required, description and examples for any node |
| Reference readability | Redoc | Classic tree view of any schema (also the accessible equivalent of the graph) |
| C4 notation and multiple views | Structurizr | C4-standard shapes and labels, saved views over one model, automatic legend |
| Flows | IcePanel | Numbered, step-through flows across levels |
| Diagram fidelity | Hand-made draw.io diagrams | Exports that need no manual tidy-up for graphs under 100 nodes |

## 7. Supported formats

**Specs (read and write):** OpenAPI 3.0.x and 3.1.x; JSON Schema draft-07, 2019-09 and 2020-12; AsyncAPI 2.6 and 3.x. OpenAPI 2.0 is read-only, and visual edits to it offer an upgrade to 3.x first. AsyncAPI payloads in Avro or Protobuf render as typed nodes where a converter exists, and as an opaque payload node otherwise; they're read-only in v1.

**Diagrams:**

| Format | Export (spec → visual) | Import (visual → spec) |
|---|---|---|
| `.drawio` (mxGraph XML) | ✅ layout, styles, metadata | ✅ lossless for our exports; best-effort for others |
| `.vsdx` (Visio; the bridge to **Lucidchart** and **Miro**, which both import and export it) | ✅ | ✅ lossless where shape data survives the round trip, best-effort otherwise |
| `.excalidraw` | ✅ | ✅ best-effort |
| Mermaid (`classDiagram`, `flowchart`, C4) | ✅ | ✅ `classDiagram` → schemas; C4 → architecture model |
| PlantUML (class, C4-PlantUML) | ✅ | ✅ class → schemas; C4 → architecture model |
| Structurizr DSL / JSON, LikeC4 | ✅ | ✅ architecture model |
| Mermaid `sequenceDiagram`, PlantUML sequence | ✅ (sequence views) | ✅ best-effort → flows in the overrides file |
| Mermaid `erDiagram` | ✅ (ER views) | ✅ best-effort → schemas |
| **ADR Markdown** (MADR 2–4, Nygard, adr-tools, log4brains, Y-statements; with or without front matter) | ✅ timelines, decision graphs, badges | ✅ create/update ADRs, format-preserving |
| D2, Graphviz DOT, GraphML | ✅ | ❌ (export only) |
| SVG, PNG, PDF | ✅ drawn by Topologue itself, with accessible SVG titles | ❌ |
| Interactive HTML (one self-contained file) | ✅ view tabs, zoom, pan, search, connection tracing, light and dark | ❌ |
| Word (`.docx`), Markdown | ✅ one document with every view and a text list of its connections | ❌ |
| Confluence (storage format plus image attachments), Notion (Markdown with Mermaid) | ✅ files to import; publishing through their APIs is not included | ❌ |
| Lucid Standard Import JSON, Miro REST API | ✅ opt-in push with the user's own token | via `.vsdx` |

Roadmap formats (GraphQL SDL, Protobuf, Avro as standalone inputs) only after v1, and only if usage data asks for them.

### 7.1 Additional diagram languages

These 23 languages are required in addition to the formats in the table above. All of them must render: a diagram written by hand in that language displays in Topologue. Model views export as SVG, drawn by Topologue itself (FR-36). Drawing hand-written diagrams in these languages is not built. **Export** means Topologue generates that language from the model. None of them can be imported.

| Language | Export from the model | Export status |
|---|---|---|
| Nomnoml | Class, C4 | Built, not yet checked in a renderer |
| UMlet | Class | Built, not yet checked in a renderer |
| DBML | ER | Built, not yet checked in a renderer |
| Erd | ER | Built, not yet checked in a renderer |
| BPMN | Flows | Built, not yet checked in a renderer |
| ActDiag | Flows, with swimlanes by team | Built, not yet checked in a renderer |
| SeqDiag | Sequence | Built, not yet checked in a renderer |
| BlockDiag | C4 container and component | Built, not yet checked in a renderer |
| NwDiag | Deployment | Built, not yet checked in a renderer |
| Pikchr | C4 and flows | Built, not yet checked in a renderer |
| TikZ | Any graph view | Built, not yet checked in a renderer |
| Ditaa | C4 and flows, as ASCII art | Built, not yet checked in a renderer |
| Svgbob | C4 and flows, as ASCII art | Built, not yet checked in a renderer |
| GoAT | C4 and flows, as ASCII art | Built, not yet checked in a renderer |
| Vega | Dependency matrix, schema-reuse heatmap | Built, not yet checked in a renderer |
| Vega-Lite | Dependency matrix, schema-reuse heatmap | Built, not yet checked in a renderer |
| Lini | None (not yet assessed) | Not applicable |
| PacketDiag | None (the model has no byte layouts) | Not applicable |
| Bytefield | None (the model has no byte layouts) | Not applicable |
| RackDiag | None (the model has no rack positions) | Not applicable |
| Symbolator | None (hardware components) | Not applicable |
| WaveDrom | None (hardware timing) | Not applicable |
| WireViz | None (physical wiring) | Not applicable |

## 8. Architecture

```
  Spec files (YAML/JSON, multi-file)        Diagram files / C4 models / AI proposals
          │  ▲                                          │  ▲
   parse  │  │ format-preserving patch          import  │  │ export
          ▼  │                                          ▼  │
  ┌──────────────────────────────────────────────────────────────────┐
  │ Unified Schema Graph (IR) + Source Map (node ↔ file + CST range) │
  └──────────────────────────────────────────────────────────────────┘
          │                                 ▲
   query  ▼                                 │ edit operations (typed, validated)
  ┌──────────────────────────────────────────────────────────────────┐
  │ core: query · diff/impact · edit-ops · validate · layout · export │
  │ ONE implementation shared by every surface                        │
  └──────────────────────────────────────────────────────────────────┘
          │                         │                         │
  ┌───────▼────────┐      ┌─────────▼────────┐      ┌─────────▼────────┐
  │ Visual app      │      │ AI surface (MCP)  │      │ Backstage plugin  │
  │ web, VS Code,   │      │ every certified   │      │ entity tab, C4,   │
  │ JetBrains       │      │ assistant         │      │ workspace graph   │
  └────────────────┘      └──────────────────┘      └──────────────────┘
```

### 8.1 The IR

- **Node kinds:** `Document`, `Operation`, `Channel`, `Message`, `Schema`, `Property`, `Parameter`, `SecurityScheme`, `Server`, `Tag`; architecture kinds `Person`, `SoftwareSystem`, `Container`, `Component`, `DeploymentNode`; decision kind `Decision` (ADR) with `Option` children; `State` and `Flow`/`FlowStep` for state and sequence views.
- **Edge kinds:** `references` (`$ref`), `hasProperty`, `items`, `additionalProperties`, `composes` (sub-kind `allOf` / `oneOf` / `anyOf` / `not`, plus `discriminator` mapping), `conditional` (`if`/`then`/`else`), `produces` / `consumes`, `belongsTo`, `exposes`, `uses`, `ownedBy`, `deployedOn`, `transitionsTo`, `step`; decision edges `supersedes`, `amends`, `relatesTo` and `affects` (Decision → any node).
- **Inline schemas** are nodes with a synthetic, stable ID derived from their JSON pointer, collapsed into their parent by default. This keeps graphs readable and lets "extract to component" be a single edit operation.
- **Source map:** every node records its file and exact range in the concrete syntax tree (CST). Visual → spec depends on this.
- **Provenance:** every derived node (especially C4 elements) records which source produced it.
- **IR is versioned.** It's part of the public contract for the MCP server and plugins.

### 8.2 Visual → spec: how edits become spec changes

This is the hardest part of the product, so the design is explicit:

1. **Every edit is a typed operation**, never free text: `addProperty`, `removeProperty`, `renameNode`, `setType`, `setRequired`, `setEnum`, `addReference`, `extractToComponent`, `inlineComponent`, `addSchema`, `addOperation`, `addChannel`, `addMessage`, `setDescription`, and so on. The visual app, diagram import and AI tools all produce the same operations.
2. **Operations are validated** before they're applied: the result must be a valid document for its format and version, with no unresolved `$ref`s and no unintended breaking changes unless the user accepts them.
3. **Operations are applied as minimal patches to the CST**, not by re-serialising the document. Comments, key order, quoting style, blank lines, anchors and file layout are preserved. Refactors such as renames update every `$ref` across every loaded file.
4. **Every change is previewed** as a unified text diff, a highlighted graph and an impact summary (affected operations, channels, containers and teams; breaking or not) before anything is written.
5. **Writes go where the user chooses:** local files (VS Code/JetBrains extensions, CLI dev server, or the browser File System Access API), or a git branch and pull request through the user's own git or SCM credentials. Nothing is ever written silently.
6. **Undo/redo** works on operations, across sessions within a workspace.

**Round-trip guarantee:** parse → IR → write with no edits produces byte-identical files. This is tested on a public corpus of real specs on every commit (NFR-3).

### 8.3 Packages

```
packages/
  core-ir/            # IR types, source map, graph algorithms (refs, cycles, usages)
  core/               # query, diff/impact, edit operations, validation, layout (elkjs)
  writer/             # CST-preserving YAML/JSON patcher (the visual → spec engine)
  parser-openapi/     # OpenAPI 3.0/3.1 (+2.0 read-only) ↔ IR
  parser-asyncapi/    # AsyncAPI 2.6/3.x ↔ IR
  parser-jsonschema/  # JSON Schema ↔ IR (shared by the OpenAPI 3.1 and AsyncAPI parsers)
  diagrams/           # export AND import: drawio, vsdx, excalidraw, mermaid, plantuml, structurizr, likec4, d2, dot, graphml, svg/png/pdf
  c4/                 # C4 model derivation, overrides file, C4 edit operations
  views/              # Derived diagram types: ER, class, sequence, event flow, state, deployment, DSM, API surface (Section 13.2)
  adr/                # ADR discovery, parsing (MADR/Nygard/adr-tools/log4brains), linking, format-preserving writes (Section 13.4)
  ui/                 # graph view, tree view, editor panels (React), plus Web Component wrapper
  app/                # standalone local app and CLI dev server
  cli/                # topo view | edit | export | import | diff | check | fmt | query
  mcp/                # MCP server: npm package + standalone binary
  host-packages/      # VS Code extension, JetBrains plugin, connector manifests
  backstage-plugin/   # self-contained Backstage plugin
  theme-govuk/        # optional GOV.UK Design System theme
```

### 8.4 Technology choices

TypeScript throughout. React for the UI, wrapped as a Web Component for embedding. `elkjs` for deterministic layered layout. React Flow for graph rendering up to about 500 visible nodes; above that, clustering and isolation keep the visible set small, so a second renderer isn't needed in v1. `@hyperjump/json-schema` for JSON Schema, `@asyncapi/parser` for AsyncAPI. A CST-preserving YAML library (such as `yaml`'s Document API) as the base of `writer`.

**Before Phase 1, write an ADR** on reusing parts of JSON Schema Studio (same stack: React Flow + Hyperjump) instead of building the graph layer from scratch.

## 9. Functional requirements

### Spec → visual

| ID | Requirement |
|---|---|
| FR-1 | Load one or many spec files (path, URL, git ref, paste) into a workspace and render an interactive schema graph within 2s for documents under 500 KB on the reference laptop (NFR-1). |
| FR-2 | **Zoom and pan are built into every graph and diagram view** (schema graph, diff, editor, C4, in-chat AI graph, Backstage tab): mouse wheel, trackpad pinch, touch, on-screen +/− buttons and keyboard (`+`, `−`, `0` to reset, arrow keys to pan); zoom to fit, zoom to selection, and a minimap with a draggable viewport. Zoom is **semantic** (Section 11.1), not just magnification. The zoom level and position are kept per view, included in shareable links, and respected by "export current view" (FR-15). Then: click a node to focus it and highlight its neighbours; expand/collapse properties inline; hover or focus an edge to name the relationship; isolate an N-hop neighbourhood. |
| FR-3 | Search (⌘K) across all loaded documents focuses matching nodes; "Find all usages" lists every operation, channel and schema that uses a node. |
| FR-4 | `oneOf`/`anyOf`/`allOf` render as explicit branch/merge nodes; cycles render as a back edge, never infinite recursion. |
| FR-5 | Shared schemas across documents (for example `Order` in a REST API and an `order.created` event) resolve to one node, using `$id`, explicit aliases, or a confirmed structural match (Open Question 1). |
| FR-6 | Toggle any schema between graph view and classic tree view without losing selection. The tree view doubles as the accessible equivalent (NFR-2). |
| FR-7 | **Diff and impact:** compare two versions (files or git refs) and show changed nodes, transitively affected operations/channels, and flagged breaking changes on the graph. Also available as JSON/Markdown from the CLI for CI comments. |
| FR-8 | Parse and validation errors are shown on the graph and in a list, with file, line and JSON pointer. |

### Visual → spec

| ID | Requirement |
|---|---|
| FR-9 | **Graph editing:** add/remove/rename schemas and properties; set type, format, enum, required, description and examples; draw an edge to create a `$ref`; create composition (`allOf`/`oneOf`); add operations, channels and messages. Every action has a keyboard and menu equivalent (no drag-only actions). |
| FR-10 | **Refactors:** rename with all references updated across the workspace; extract an inline schema to a shared component; inline a component; move a schema between files. |
| FR-11 | **Preview before write:** each change shows a unified text diff per file, the validation result, and an impact summary (FR-7) before it can be saved. |
| FR-12 | **Format preservation:** writes change only the bytes the edit requires. Comments, key order, quoting, formatting and file splits are preserved (Section 8.2). |
| FR-13 | **Saving:** to local files, or to a new git branch with an optional pull request, using the user's own credentials. Undo/redo across the session. |
| FR-14 | **Form panel:** every node also has a Stoplight-style property form for people who prefer forms to the graph. It produces the same edit operations. |

### Diagram tools, both directions

| ID | Requirement |
|---|---|
| FR-15 | **Export** the current view (filters, isolation, expanded state, diff highlighting) to every format in Section 7, keeping layout, a consistent visual language, a legend, and per-shape metadata (IR node ID, source file, JSON pointer, spec version). |
| FR-16 | **Deterministic exports:** stable IDs and ordering so committed diagrams diff cleanly; `topo check` fails CI when a committed diagram no longer matches its spec. |
| FR-17 | **Lossless round-trip import:** a diagram exported by Topologue and then edited in draw.io, Visio, Lucidchart or Miro (via `.vsdx`) is re-imported by matching shape metadata. Renamed boxes, added or removed property rows, new and deleted connectors become edit operations (FR-11 preview). If the spec has changed since export, a three-way merge flags conflicts. Layout changes made in the tool are kept for the next export. |
| FR-18 | **Best-effort import of any diagram:** Mermaid `classDiagram`, PlantUML class, `.drawio`, `.vsdx` and `.excalidraw` drawn by anyone are mapped to a **draft** (boxes → schemas, rows → properties, arrows → references, inheritance → `allOf`). Each element shows a confidence level, and unmapped items (unknown types, ambiguous arrows) are listed for the user to resolve. Nothing is merged without review. |
| FR-19 | **Opt-in push** to Lucidchart (Standard Import) and Miro (REST API), using the user's own token, creating a new document or board. |
| FR-35 | **Additional diagram languages:** every language in Section 7.1 renders, and every language with a listed view exports from the model, under the same determinism rules as FR-16. Where a language can't express something in a view, the export reports what was approximated or dropped. |
| FR-36 | **Native rendering:** Topologue renders diagrams itself, with no rendering server and no network access. Model views are drawn by its own renderer. Hand-written diagrams in the languages of Section 7.1 are drawn by libraries bundled with Topologue. |
| FR-37 | **Architecture layers and drill:** `layer <name>` puts an element, and what is inside it, in a layer. An Architecture layers view draws a band for each layer, top to bottom, and selecting a box follows its connectors up and down. From any box the reader can go down into what it holds and up to what it is part of, in the view that draws it. |
| FR-38 | **Bills of materials:** read a software, hardware or cryptographic bill of materials (CycloneDX JSON or XML, SPDX JSON), draw it, and write one back out (CycloneDX JSON and XML, SPDX JSON): the component dependency graph, licences grouped and coloured, known vulnerabilities on the components they affect, and for a cryptographic bill the algorithms, keys and certificates. A component links to the system that ships it. Rules can flag a banned algorithm, a restricted licence, or a vulnerable component in a high-criticality system. No new runtime dependency: the XML form is read and written by a small reader in the program. The user approved XML on 2026-12-23. SPDX in RDF/XML or tag-value form is out of scope. |
| FR-39 | **Team topology:** model teams the way Team Topologies does: a team `type` (stream-aligned, platform, enabling, complicated-subsystem), the interaction between two teams (collaboration, X-as-a-service, facilitating), and a team API (what it owns, how to reach it, the mode it expects). A Team topology view draws the teams, coloured by type, with the interactions between them and the systems each owns. Rules flag the usual traps, such as a platform team that is a bottleneck or a system with two owners. |
| FR-40 | **Design review against goals:** a workspace states goals (for example availability or cost), and rule packs named after the pillars (resilience, security, cost, performance) check the design against them. Findings are ranked, say why they matter, and propose the `.topo` change that fixes them. This runs on the design alone and needs no cloud account or outside service. |
| FR-41 | **One self-contained program with a home folder:** `topo` ships as a single executable that needs nothing installed (no Node.js, no packages) and carries the language reference, the examples and the agent kit inside it. It keeps its settings, a copy of the examples and the user's workspaces in a home folder, `~/.topo` (overridden by `TOPO_HOME`), created on first use and never holding secrets. | Should |
| FR-42 | **Security picture:** a picture of who can reach what: a boundary for each system, the protocol and the data on each connection, and findings for a connection that crosses a boundary without encryption, for SSL or TLS before 1.2, for a sensitive part the outside can reach, and for an algorithm that is not quantum safe. Drawn from what the workspace already states. |
| FR-43 | **Infrastructure picture:** every deployment in one picture, with what runs only once marked, and the software that no deployment places listed. |
| FR-44 | **Set up AI assistants:** `topo agent install` writes the steering and the skills where each assistant reads them (eight today, listed by `topo agent assistants`, including the shared `AGENTS.md`), with the skills as Agent Skills folders, finds the ones a repository uses, never changes a person's text outside its own block, and can check and remove what it wrote. |
| FR-46 | **Compliance view with a RAG status:** a **Compliance** picture, and a table in the document exports, that say for every system, and for every team, pod and organisation that owns systems, whether it is **red**, **amber** or **green**, and why, using only what the workspace already holds. (1) **Status per system:** red when a `rule` with severity `error` is broken by the system or by a part inside it, or a part is tagged `weak-crypto` or has a high or critical vulnerability (the tags `topo import` writes from a bill of materials); amber when a rule with severity `warning` is broken, a part has a medium or low vulnerability, or the system has no owner; green when something was checked and nothing is wrong; **not checked** (grey, never green) when the workspace has no rule and the system holds no data that says anything. A rule with severity `info` changes nothing. The worst status of the parts is the status of the whole, so one red part makes its system red. (2) **Evidence:** every red and amber names the rule or the data that caused it and the part it is on, in the picture and in the table; a status with no reason is a defect. (3) **Roll-up:** the same statuses for each team, pod and organisation, by owner, as the worst of the systems it owns, with the reasons. (4) **Where it is seen:** a board in the editor and in the picture formats that draw the other catalogues (SVG, PNG, PDF, HTML), a table in the Markdown, Confluence, Notion and Word documents, and a `topologue.dev/compliance` annotation (and `topologue.dev/compliance-why`) on the System and Group entities in the Backstage export. `topo check` and its exit code are unchanged: the colours explain the results that exist and make no new ones. (5) **Words, icons and colour:** every box says RED, AMBER, GREEN or NOT CHECKED, and has an icon of its own shape (octagon with a cross, triangle, ring with a tick, ring with a dash) so it can be told apart without colour. (5b) **Linked data:** the panel of a system, team, pod or organisation lists every part that a software or cryptographic bill described, including parts that are fine, with what the bill said and the imported bill it came from, and each line opens the part; the document tables repeat it. (5a) **Drill-down:** choosing a box opens a panel with why it has its status (each reason opens the part it is on), the rules it breaks (each opens the rule), its owner, what was checked, and for a team or organisation the systems it owns, worst first. (6) **Deterministic:** the date is never read, so a certificate that is close to its end is not amber until a rule says so; the same workspace always gives the same picture. (7) **Not in this release:** controls from a framework (PCI DSS, SOC 2) and a status written by hand. A later release may tag rules with the control they check. |

### Architecture (C4)

| ID | Requirement |
|---|---|
| FR-20 | **Derived C4 views** (System Context, Container, Component, dynamic) from the Backstage catalog (`System`, `Component`, `API`, `providesApi`/`consumesApi`, `dependsOn`, `ownedBy`), AsyncAPI `send`/`receive`, OpenAPI `servers`, and an optional `topologue.c4.yaml` overrides file. Every element shows its provenance. |
| FR-21 | **Zoom from C4 to contracts:** drill from any container into its API operations, channels and schema graph. |
| FR-22 | **C4 edits flow back:** adding or changing an element or relationship writes to the overrides file. Adding an event or API relationship offers to create an AsyncAPI channel or OpenAPI operation stub in the right spec. Same preview rules as FR-11. |
| FR-23 | **C4 interop:** import Structurizr DSL/JSON and LikeC4 models (merged with derived elements, with conflicts flagged) and export to Structurizr DSL, LikeC4, C4-PlantUML, Mermaid C4, `.drawio` and `.vsdx`. Cross-level impact projects FR-7 diffs onto containers and owning teams. |

### Diagram types, architectures and decisions

| ID | Requirement |
|---|---|
| FR-29 | **Diagram types:** every view in Section 13.2 is derived from the same IR, shares zoom, search, selection, theme and export, and can be switched to from any selected node ("show this as: ER · sequence · event flow · …"). Where Section 13.2 marks a view as editable, edits produce the same typed operations as FR-9. |
| FR-30 | **Architecture styles:** the system recognises the styles in Section 13.3 from the model (for example a broker with many producers, an edge gateway, command/event pairs) and applies a matching layout preset and grouping, overridable per view. The demo and test corpus include one workspace for each style. |
| FR-31 | **Read ADRs:** discover ADR files (`docs/adr`, `doc/architecture/decisions`, `adr/`, or a configured glob) in any format listed in Section 7. Parse number, title, status, date, deciders, context, options (with pros and cons), decision, consequences and links. Malformed ADRs are listed with reasons, never dropped. |
| FR-32 | **Visualise ADRs:** decision timeline, decision graph (supersedes/amends/relates chains), option comparison matrix, and ADR badges on every C4 element, operation and schema they affect. A "Why is it like this?" panel on any node lists its decisions. |
| FR-33 | **Link ADRs to the model:** explicit `affects:` front matter, plus suggested links from mentions of known names (service, API, schema, channel). Suggestions need one-click confirmation, which is written back to the ADR's front matter. |
| FR-34 | **ADRs from visual changes:** from any proposed edit or diff (FR-7, FR-11), "Draft ADR" creates a new ADR in the repository's existing format and numbering. Context is pre-filled from the diff, consequences from the impact analysis, and `affects:` from the changed nodes. Changing an ADR's status, or linking one ADR as superseding another, updates the Markdown with minimal, format-preserving edits (same rules as FR-12). |

### AI assistants (first-class)

| ID | Requirement |
|---|---|
| FR-24 | The `mcp` package exposes every capability above as MCP tools (Section 11.2), read **and** write, as one self-contained install with no other plugins, accounts or API keys. |
| FR-25 | **Write tools never write directly.** `propose_edit` returns operations, a diff, validation and impact, and renders the change on the graph. `apply_edit` writes only after explicit user confirmation in the host. |
| FR-26 | Every host on the certified list (Section 11.3) passes the conformance suite on every release. Where the host supports interactive MCP UI (MCP Apps), the live graph renders in the conversation; elsewhere, Mermaid plus a link to the local viewer. |

### Backstage

| ID | Requirement |
|---|---|
| FR-27 | `backstage-plugin` renders `kind: API` entities (`spec.type` `openapi`, `asyncapi`, `jsonschema`) as an entity tab, a catalog-wide schema graph page, and derived C4 views on system pages, **with no other Backstage plugin installed**. New frontend system: no code changes; legacy system: under 10 lines. |
| FR-28 | "Propose change" from Backstage opens the same editor and produces a branch and pull request against the entity's source location, using Backstage's existing SCM integration configuration. Where that isn't configured, it downloads a patch instead. |

## 10. Non-functional requirements

- **NFR-1 Performance:** 1,000-operation spec renders in under 5s on the reference laptop (defined in the benchmark repository); ≥30fps pan/zoom with up to 500 visible nodes; edit preview (diff + validation + impact) in under 300 ms for a 1 MB spec.
- **NFR-2 Accessibility:** WCAG 2.2 AA everywhere, including 2.5.7 (no drag-only actions), 2.5.8 (target size) and 2.4.11 (focus not obscured). Every graph and diagram action has a keyboard and list-based equivalent. axe-core blocks merges; a manual NVDA/VoiceOver pass is a release gate from Phase 1 onwards.
- **NFR-3 Round-trip correctness:** no-op parse → write is byte-identical on 100% of the test corpus. Export → import with no edits produces zero operations. Both run in CI on every commit.
- **NFR-4 Local-first:** everything works offline against local files. No Topologue backend exists or is needed.
- **NFR-5 Surface parity:** every capability is implemented once in `core` and exposed in the visual app, MCP and Backstage in the same release. A feature on only one surface blocks the release.
- **NFR-6 Zero external plugin dependencies:** no Topologue package needs another plugin, extension, MCP server or service. CI installs each package into a clean host to prove it.
- **NFR-7 Security:** spec and diagram content is untrusted input. It's sanitised when rendered and marked as data in AI tool output. Write operations always need user confirmation. Tokens for Lucid, Miro or SCM are never logged or included in output. Bundled renderers can't read files or fetch URLs.
- **NFR-8 Licensing:** all packages are released under the Business Source License 1.1. It is source-available, not open source. It keeps the option to charge for commercial use or to close later versions. Each version converts to Apache-2.0 on its Change Date.
- **NFR-9 Backstage compatibility:** tested against the last 6 monthly Backstage releases on both frontend systems, using only documented extension points.

### Status of each requirement

The status is **Planned**, **Built** or **Verified**. *Built* means code, tests, an example and user documentation all exist. *Verified* means the real tool or renderer accepted the output. A part-built requirement stays *Planned*, and the last column says what exists. `packages/cli/src/test/docs.test.ts` fails if a requirement is missing from this table.

| ID | Status | What exists today |
|---|---|---|
| FR-1 | Planned | Part built: Topo workspaces load OpenAPI, AsyncAPI and JSON Schema files, list their members, and read their schemas (fields, `$ref` inside one file, `allOf`) and AsyncAPI events (2.x and 3.x). The workspace draws a **Data model**, an **Event catalogue** (with the datastore behind each publisher and a lit chain from source to consumers), an **API reference** (one box per operation, Swagger-style), an **API catalogue** (callers, API, serving container, datastore) and a **Rules** view from them, in every picture format and in the browser editor. Not built: references between files, `oneOf`/`anyOf`, polymorphism, recursion, Avro and Protobuf payloads, request parameters and security schemes, drawing a `state` (it has no transitions in the language), and any timing (NFR-1) or browser check of these views. |
| FR-2 | Planned | Part built: the interactive HTML export has zoom and pan, a zoom readout, a minimap you can click and drag, two-finger pinch zoom, and arrow-key movement between boxes. Pan and zoom survive a reload in the browser editor. Not built: zoom to selection, semantic zoom, links that include the view position. Tested with scripted stubs; it has not been opened in a browser. |
| FR-3 | Planned | Part built: the interactive HTML export has search. Same caveat as FR-2. No find-all-usages. |
| FR-4 | Planned | Nothing built. |
| FR-5 | Planned | Nothing built. |
| FR-6 | Planned | Nothing built. |
| FR-7 | Planned | Part built: a unified text diff of edits. No model diff or impact analysis. |
| FR-8 | Planned | Part built: Topo errors carry file and character span. No spec files, line numbers or JSON pointers. |
| FR-9 | Planned | Part built: typed edit operations on Topo sources (`applyEdits`), and `topo serve`, a browser editor with an explorer, details, problems and a New workspace form in a folder of workspaces. Editing is text-first: a coloured text editor with live problems (line, column, underline, one-click fixes), suggestions, buttons that change with the diagram type and the chosen box, cards that show the exact text they will write (box, connection, flow step, fact, diagram, rule, decision, rename, remove), first-run questions for an empty workspace, one undo history over typing, cards and fixes, Save, Discard, an Autosave toggle, a warning before leaving unsaved text, recovery of unsaved text, and the picture redrawn in place; for Topo sources. Its server, pure functions and page script have unit tests, and the whole flow was driven in a real browser to model a food-delivery platform from an empty workspace; the Playwright suite for the new editor, resizing boxes, click-two-boxes-to-connect and the wizards are not built yet. Boxes can be dragged (or moved with Shift and the arrow keys) and put back with Auto-arrange this diagram; the places are kept in `topo.layout.json` beside the workspace, which exports that draw diagrams also read. OpenAPI and AsyncAPI files are not edited in the tool, by decision: they are loaded, and the page reloads when one changes on disk (tested). |
| FR-10 | Planned | Part built: rename with references updated, in Topo sources only. |
| FR-11 | Planned | Part built: every edit returns a unified diff, and `topo serve` shows it, coloured, with any new errors before it writes, for several changes at once. No impact summary. |
| FR-12 | Planned | Part built: Topo edits change only the bytes needed and the formatter keeps comments. Nothing for OpenAPI or AsyncAPI files. |
| FR-13 | Planned | Nothing built. |
| FR-14 | Planned | Part built: the `topo serve` Edit tab has a form for each edit operation (title, rename, add, connect, set or remove a property, remove), for Topo sources only. |
| FR-15 | Planned | Part built: `topo export` writes every view of a workspace in every format. No current-view state, filters or diff highlighting. Real tools have accepted 24 formats on all 21 examples (`scripts/prove-exports.mjs`; the first twelve run in CI, the rest in the `scripts/verify` container image, which CI does not run yet): backstage (catalog-model), bpmn (bpmn-moddle), svg (rsvg-convert), dbml (@dbml/core), docx (mammoth), graphviz (@viz-js/viz), jsonschema (ajv), nomnoml, pdf (pdf.js), png (pngjs), vega, vegalite, plantuml and c4plantuml (PlantUML), d2, ditaa, goat, svgbob, structurizr (Structurizr CLI), tikz (pdflatex), and blockdiag, seqdiag, actdiag and nwdiag. The other 11 of the 35 supported formats are awaiting user feedback and are not verified. |
| FR-16 | Planned | Part built: exports are deterministic and tested. `topo check` lists errors and warnings (including rules) and fails on an error, or a warning with `--strict`; with `--against <dir> --format …` it fails when committed diagrams are missing or differ from a fresh export. Tests cover each case. Not yet run inside a real CI service. |
| FR-17 | Planned | Nothing built. |
| FR-18 | Planned | Part built: Backstage catalog YAML imports into Topo. No diagram import. |
| FR-19 | Planned | Nothing built. |
| FR-35 | Planned | Part built: 16 of the 23 languages export from the model (the other 7 are not applicable). Hand-written diagrams are not rendered. Exports are not checked in the real tools. |
| FR-36 | Planned | Part built: the model's views are drawn by Topologue's own SVG, PNG and PDF writers with no network. Hand-written diagrams are not drawn. |
| FR-37 | Built | Code in `layers.ts`, `graph.ts` (`layerView`, `levels`) and the page script. Tests cover the layers, the view, the details panel and browser tests of going down and up: buttons, keys, double-click, the ▾ badge, the trail of links, the came-from marker and the address bar. Example: `reference-architectures`. User guide and `docs/dsl.md` describe it. Not checked in any outside tool. |
| FR-38 | Built | `topo import` reads CycloneDX as JSON or XML (software, hardware and cryptographic) and SPDX JSON and writes a workspace: parts, typed dependencies, and tags for licences, vulnerabilities, weak cryptography, TLS versions, quantum safety and hardware that rules can check (`bom.ts`, `bomxml.ts`, `xml.ts`; the XML reader refuses a DOCTYPE and custom entities). A **Bill of materials** picture (`billview.ts`) groups parts by licence, colours them by licence family or quantum standing, marks vulnerable parts and draws what ships the system. `topo export --format cyclonedx, spdx or cyclonedx-xml` writes a bill from a system that holds parts (`bomwrite.ts`), deterministically, with no date; tests read each written file back and get the same workspace. Examples: `software-bill` (JSON, XML and SPDX files), `crypto-bill`, `hardware-bill`. Tests cover each file and the examples. Not tried on bills from real tools, and the written files are not checked in a scanner. A written bill records the model, not what was built. SPDX cannot hold cryptographic assets (the export says so). Not read: SPDX in RDF/XML or tag-value form, nested CycloneDX components. |
| FR-42 | Built | a **Security** picture (`posture.ts`, `securityMap` in `graph.ts`): boundaries, protocol and data on each line, findings for unencrypted crossings, old TLS, sensitive parts the outside can reach and parts that are not quantum safe. Tested; example: `platform-runtime`, `security-architecture`, `crypto-bill`. Not tried by a person or a screen reader. The findings are not in `topo check`. |
| FR-43 | Built | an **Infrastructure** picture (`infrastructureMap`): every deployment in one picture, what runs once, and the software no deployment places. Tested; example: `platform-runtime`. Not tried by a person or a screen reader. |
| FR-44 | Built | `packages/cli/src/assistants.ts`; `topo agent install|remove|check|assistants`. Tests check each assistant's files for whole content, that every skill meets the Agent Skills specification (the same checks as the agent-skills repository's own test, which also passes on the output), and the form of each rules file, plus idempotence, user text kept, dry run, check and remove. One assistant was seen to list the skills it wrote; no other assistant has been run against the files, so this is not verified. |
| FR-46 | Built | `packages/interop/src/compliance.ts`: `compliance()` (the standings) and `compliancePicture()` (the board, registered with the other catalogues); the table in `documents.ts`; the annotations in `backstage.ts`. Tests in `compliance.test.ts` check hand-written expected statuses for rules of each severity, vulnerabilities, weak cryptography, a missing owner, not checked, the roll-up and the exports. Example: `compliance-status`. Not tried against a real Backstage; no framework controls. |
| FR-39 | Planned | Part built: a **Team topology** view draws each `team`, its type (from its tags: stream-aligned, platform, enabling, complicated-subsystem), the systems it owns, and the relationships written between teams, coloured by team type (as in the Team Topologies books) with collaboration drawn heavy and facilitating dotted, in every picture format and the browser editor. Tests and the `team-ownership` example cover it. Not built: a team API (what it owns and how to reach it), checks on interaction words, and rules for the usual traps. Not checked in a browser by hand. |
| FR-40 | Planned | Part built: `deny` rules and problems checks run on the model. No goals, no pillar rule packs, no ranked findings. |
| FR-41 | Built | The language reference, the examples and the agent kit are inside the program (`topo language`, `topo examples`, `topo agent`). `scripts/build-binary.mjs` builds one executable, and CI builds it on Linux and macOS and runs it with no Node.js on the path. `topo home --init` creates the `~/.topo` home folder (settings, examples, workspaces), and `topo serve` and `topo export` read it. `.github/workflows/release.yml` builds the program on five platforms (Linux and macOS on x86_64 and arm64, and Windows x86_64) and, from a version tag, attaches them to a GitHub release and updates the Homebrew tap, the Scoop bucket and npm where the tokens are set. It has not been run: no release exists, and the Windows build has not been run at all. Not yet verified outside CI. |
| FR-20 | Planned | Part built: C4-style views are computed from a Topo model, and a Backstage catalog imports into Topo. Views are not derived from a live catalog. |
| FR-21 | Planned | Part built: from an API in the catalogue, choose an operation, then its schema, and back up (FR-37 covers going down and up between levels). No continuous zoom canvas. |
| FR-22 | Planned | Part built: edit operations on Topo sources. No overrides file. |
| FR-23 | Planned | Part built: Structurizr and LikeC4 export. No import, and not checked in those tools. |
| FR-24 | Planned | `packages/mcp` has no source yet. |
| FR-25 | Planned | `packages/mcp` has no source yet. |
| FR-26 | Planned | `packages/mcp` has no source yet. |
| FR-27 | Planned | Nothing built. |
| FR-28 | Planned | Nothing built. |
| FR-29 | Planned | Part built: landscape, context, container, component, dynamic, deployment and neighbourhood views (built: a neighbourhood view follows typed connections, `uses`, `depends-on`, `part-of`, `owned-by` and `runs-on`, a set number of steps from one element; the interactive page can also draw one on the spot around the chosen box, redraw it as the direction, steps and kinds change, step it with `[` and `]`, centre it on another box with `c` (a trail above it lists the boxes centred on, with Back) and close it with Esc, and it is not saved; tested by unit and browser tests, including keyboard use and the light and dark themes, not yet by a person using it on their own workspace or with a screen reader). The other types in Section 13.2 are not. |
| FR-30 | Planned | Part built: a view's `preset` is read and stored. Nothing recognises or applies a style. |
| FR-31 | Planned | Part built: a `decision` element reads title and status from one Markdown file. No discovery or other ADR formats. |
| FR-32 | Planned | Nothing built. |
| FR-33 | Planned | Part built: `affects` links a decision to elements. No suggested links. |
| FR-34 | Planned | Nothing built. |
| NFR-1 | Planned | Not measured. |
| NFR-2 | Planned | Not measured. |
| NFR-3 | Planned | Part built: the formatter is idempotent on the examples. Byte-identical no-op writes are not tested. |
| NFR-4 | Planned | Part built: the exports use no network. `topo serve` listens on 127.0.0.1 only and makes no outgoing connection. No test enforces the absence of outgoing calls. |
| NFR-5 | Planned | One surface exists (the CLI). |
| NFR-6 | Planned | Not tested. |
| NFR-7 | Planned | Part built: every export escapes spec and workspace text, and edits refuse input that would inject statements. Tested for the formats built. |
| NFR-8 | Built | `LICENSE` (Business Source License 1.1) and `CONTRIBUTING.md` are in the repository. Not reviewed by a lawyer. |
| NFR-9 | Planned | Nothing built. |

## 11. Surfaces

### 11.1 Visual app

- **Layout:** left, workspace tree (documents → operations/channels/schemas); centre, graph or tree view; right, context panel (details, form editor, diff preview).
- **Modes:** *Explore* (read only) and *Edit* (operations enabled, live diff panel). Switching to Edit never changes what's on screen.

#### Zoom model (semantic zoom)

Zoom is the main way to move between overview and detail, so it changes *what* is shown, not just how big it is:

| Zoom level | Schema graph shows | C4 / architecture shows |
|---|---|---|
| Far | Clusters by document, tag or owner, with node counts; only cross-cluster edges | System Context |
| Overview | Node names and kind shapes; edges without labels | Containers |
| Working (default) | Names plus required/key properties; edge labels on hover/focus | Components and the APIs each one exposes |
| Close | Every property with type, format, required and enum; all edge labels | The contract graph inside a component (FR-21) |

- **One continuous canvas.** Zooming into a C4 container runs smoothly into its operations and schemas, and zooming out returns to the architecture. This is how FR-21 works, rather than a separate page.
- **Stable anchors.** Zooming keeps the point under the cursor, or the focused node for keyboard zoom, fixed on screen. Detail fades in and out at each level without the layout jumping.
- **Readable at every level.** Labels never render below 11px. Labels that would be too small are hidden and the cluster is shown instead.
- **Editing works at any zoom.** Edit actions are available from Working level upwards; at Far and Overview, selecting a node offers "zoom to edit".
- **Accessibility.** All zoom and pan works without a pointer (WCAG 2.5.7). It's announced to screen readers ("Zoom 150%, showing properties"). Browser zoom and reflow to 400% keep working (WCAG 1.4.4, 1.4.10), and reduced-motion users get instant transitions.
- **Performance.** Zooming and panning stay at ≥30fps (NFR-1), because semantic levels cut how much is drawn at low zoom.
- **Delivery:** the local app (`npx @gpachnanda/topologue`), a VS Code extension and a JetBrains plugin that open any spec file as a visual editor next to the text, and a Web Component for embedding.

### 11.2 AI assistants (MCP)

One MCP server, shipped as an npm package and a standalone binary, over stdio and Streamable HTTP, fully offline. Thin host packages (a VS Code extension, a JetBrains plugin, connector manifests and generated configuration for any MCP client) contain the same server. No single assistant or vendor is required.

| Tool | Direction | Purpose |
|---|---|---|
| `load_spec`, `search`, `get_node`, `find_usages`, `neighbourhood` | read | Explore the graph, with source locations in every answer |
| `diff` | read | Semantic diff and impact between versions |
| `render_graph`, `c4_view` | spec → visual | Interactive view in the chat (MCP Apps) or Mermaid fallback |
| `export_diagram` | spec → visual | Any export format from Section 7 |
| `propose_edit` | visual → spec | Typed operations in → diff, validation, impact and highlighted graph out. Writes nothing |
| `import_diagram` | visual → spec | Diagram file or text → draft operations with confidence levels |
| `render_view` | spec → visual | Any diagram type from Section 13.2 for a node or scope |
| `list_decisions`, `decisions_for` | read | ADRs overall, or those affecting a given node, with status and links |
| `draft_adr` | visual → spec | ADR draft from a diff or proposal, in the repo's format. Writes nothing |
| `apply_edit` | **write** | Applies a proposal (spec, overrides file or ADR) after host-level confirmation |

**Whiteboard photos and screenshots:** the host's own model reads the image and calls `propose_edit` with structured operations. Topologue validates and previews them. This keeps image understanding in the assistant and correctness in Topologue.

### 11.3 Certified hosts

"Works in every AI assistant" means **every host on the certified list passes the conformance suite on each release**, installing only the Topologue package. The suite asks scripted read questions and makes scripted edits, checking results against the IR and the resulting files. The list of certified hosts is kept in the repository, is vendor-neutral, and is reviewed quarterly. Hosts without MCP use the CLI (`--json`) and are not counted as certified.

## 12. Backstage

**Status: planned.** The plugin is built in the `backstage-plugins` repository, as `@gpachnanda/plugin-topologue` with a `-backend` and a `-common` package, under the Apache-2.0 licence. It reads only what `topo export` writes and commits: it never runs `topo`, and it contains no code from this repository, so the licences stay apart.

It finds a workspace by the `topologue.dev/workspace` annotation, which is the workspace `uuid` and never changes, then reads `manifest.json` from the export folder. The manifest records a hash of the source, so the plugin can say when an export is out of date, or say it cannot tell. The built parts today are `topo uuid`, `manifest.json`, the `topologue.dev/workspace` annotation and the manifest check in `topo check --against`. The entity tab, the system card and the gallery are not built.

## 13. Architecture views: C4, diagram types and decisions

### 13.1 C4

The C4 tools (Structurizr, IcePanel, LikeC4) are model-based but **hand-modelled**, so they drift, and they stop one level above the contracts. Topologue derives the model from what teams already maintain (FR-20), lets users zoom straight through to schema fields (FR-21), and writes visual edits back to the overrides file or to spec stubs (FR-22). Structurizr and LikeC4 models can be imported and exported (FR-23). That gives Structurizr cloud users, whose service shut down on 30 September 2026, a free, self-hosted path that stays in sync with their specs.

### 13.2 Diagram types

Every view below is generated from the one model, so a change in a spec, the overrides file or an ADR updates all of them. All share semantic zoom, search, theme, accessibility equivalents and export.

| View | Derived from | Best for | Editable (visual → spec) |
|---|---|---|---|
| Schema graph | All specs | Understanding types and usages | ✅ schemas, properties, refs |
| ER / data model (crow's-foot) | Schemas: required, arrays, refs, `x-` key hints | Data modellers, DB-minded reviewers | ✅ entities, attributes, relationships |
| Class diagram (UML style) | Schemas, `allOf` inheritance, `discriminator` | OO-minded developers | ✅ same operations as the schema graph |
| API surface map | Operations by tag/path, methods matrix | "What does this API offer?" at a glance | ✅ add/rename operations |
| Sequence diagram | C4 flows: AsyncAPI `send`/`receive`, catalog `consumesApi`, `flows:` in the overrides file | One use case end to end | ✅ steps → overrides `flows:`, channel/operation stubs |
| Event flow / choreography (swimlanes by team) | AsyncAPI producers, channels, consumers | Event-driven systems | ✅ add channel, producer, consumer |
| State diagram | `status`-style enums plus `x-topologue-transitions`, or event names on a channel (`OrderCreated` → `OrderShipped`) as **suggestions** only | Lifecycles (order, payment) | ✅ states and transitions → enum + extension |
| C4 System Landscape, Context, Container, Component, Dynamic | Section 13.1 | Architecture reviews | ✅ (FR-22) |
| C4 Deployment | OpenAPI/AsyncAPI `servers`, environment tags, overrides `deployment:` | Ops, environments | ✅ → overrides `deployment:` |
| Dependency matrix (DSM) and schema-reuse heatmap | Catalog relations, `$ref` usage | Spotting coupling and shared-type hotspots | ❌ read only |
| Decision timeline and decision graph | ADRs (13.4) | "How did we get here?" | ✅ status, supersedes, new ADR |
| **C4 Code level** | Schemas, `allOf`, `discriminator` (the class view, scoped to one component) | Completes all four C4 levels | ✅ as the class diagram |
| **C4 filtered and supplementary views** | Any C4 level filtered by tag, org, pod, lifecycle or visibility | "Only PCI systems", "only what pod X owns" | ✅ as the base level |
| **DDD context map** | Domains and systems as bounded contexts; relationships tagged `pattern` (`partnership`, `customer-supplier`, `conformist`, `acl`, `ohs`, `published-language`, `shared-kernel`) | Domain-driven design, org boundaries | ✅ patterns → relationship properties |
| **Data-flow diagram with trust boundaries** | Relationships with `data` classification, deployment zones and `visibility` as boundaries | Threat modelling (STRIDE) and data protection reviews | ✅ classifications and boundaries |
| **Infrastructure / cloud view** | `deployment` tree (region, zone, cluster, node, database, function) with `run` placements | Ops, cost and resilience reviews | ✅ → `deployment` blocks |
| **Integration landscape** | Every contract and its consumers across all orgs, with agreements | Platform and integration teams | ❌ read only |
| **Layered view** | `x-layer` tags or a preset (presentation, application, domain, infrastructure) | Classic layered architecture reviews | ✅ layer tags |
| **Capability map** | `capability` tags on systems, grouped by domain | Business and enterprise architecture | ✅ capability tags |
| **Team topology** | Pods, the elements they own, and dependencies between pods | Org design, Conway's-law checks | ❌ read only |
| Change timeline | Git history of the specs | "What changed over time?" | ❌ read only |

**Switching views keeps context.** The selected node, the zoom target and any diff overlay carry over between views. Every view can be exported in every format that makes sense for it (sequence → Mermaid/PlantUML sequence, ER → Mermaid `erDiagram`, and so on).

### 13.3 Architecture styles

Topologue has to look right for the architectures teams actually run, not only request/response microservices. Each style gets a layout preset, sensible default views and a demo workspace that's also part of the test corpus:

| Style | What Topologue recognises | Default views and layout |
|---|---|---|
| REST microservices | Many OpenAPI documents, catalog `providesApi`/`consumesApi` | Container view, dependency matrix |
| API gateway / BFF | One edge API whose operations fan out to internal APIs | Gateway at the edge, fan-out lanes |
| Event-driven choreography | Broker channels with several producers and consumers | Event flow with team swimlanes, broker in the centre |
| CQRS / event sourcing | Command operations paired with events, read-model schemas | Command side and query side split, with the event store between |
| Serverless / webhooks | Many single-operation APIs, callback/webhook definitions (OpenAPI `webhooks`, `callbacks`) | Trigger → function → resource flow |
| Modular monolith | One deployable with internal JSON Schema contracts between modules | Component view inside one container |
| Data pipeline / streaming | AsyncAPI channels with Avro/JSON payloads chained topic to topic | Left-to-right pipeline, schema evolution per topic |
| Hexagonal (ports and adapters) | Overrides tagging components as ports or adapters | Core in the centre, adapters around it |

Detection only suggests a preset; the user can always choose another, and the choice is saved per view.

### 13.4 Architecture decision records (ADRs)

**Why:** ADRs explain *why* the architecture and contracts look the way they do, but they sit as Markdown files nobody connects to the system. Tools such as log4brains and adr-tools publish or manage them. Structurizr, IcePanel and a community Backstage plugin can display them. None of them link a decision to the exact services, operations and schemas it affects, or turn a proposed change into a decision record.

**Reading (spec → visual):**

- Auto-discovers ADR folders in every loaded repository, plus a configurable glob. It reads MADR 2–4, Nygard, adr-tools, log4brains and Y-statement styles, with or without YAML front matter.
- Extracts number, title, status, date, deciders, context, options with pros and cons, decision outcome, consequences and links (`Supersedes`, `Superseded by`, `Amends`, `Relates to`). Each becomes a `Decision` node in the IR, with a source map like any spec.
- Links decisions to the model through `affects:` front matter, or through suggested matches of known names in the text, which the user confirms (FR-33).

**Visualising:**

- **Decision timeline:** decisions over time, coloured *and* labelled by status (proposed, accepted, deprecated, superseded, rejected), filterable by area or team.
- **Decision graph:** supersede and amend chains, so the current decision on any topic is obvious.
- **Option matrix:** for MADR-style ADRs, options against decision drivers, with pros and cons.
- **Badges everywhere:** C4 elements, operations, channels and schemas show how many decisions affect them. "Why is it like this?" opens them in a side panel.
- **Decision coverage:** containers and shared schemas with no recorded decisions are highlighted, as an optional lens.
- **Change awareness:** when a diff touches nodes linked to an accepted ADR, the impact panel lists those ADRs, so reviewers know which decision the change may contradict.

**Writing (visual → spec):**

- "Draft ADR" from any proposed edit or diff (FR-34): the next number, the repository's own template and style, context from the diff, consequences from the impact analysis, `affects:` from the changed nodes.
- Changing status, or drawing a "supersedes" link between two ADRs on the decision graph, updates both Markdown files with minimal edits (same preview rules as FR-11).

**Surfaces:** in the visual app, in MCP (`list_decisions`, `decisions_for`, `draft_adr`), and in Backstage as a "Decisions" tab on entities and systems. The Backstage tab reads the same files and doesn't need the community ADR plugin. If that plugin is installed, both work side by side.

### 13.5 Shapes and icons

> **Status:** part built. Topologue's own icon set (106 shapes, drawn as coloured tiles in ten families), the `shape` property, the `unknown-shape` warning and `topo icons` are built and drawn in SVG, PNG, PDF and the interactive page. `icon pack:name` is built for `aws`, `azure`, `gcp`, `k8s` and `tech`: several hundred cloud service names map to the nearest of Topologue's own shapes, and any other service of those clouds gets a shape from the words in its name or a plain cloud. The drawings are Topologue's own, not the vendors' artwork. Vendors' official icon files, custom packs, `topo icons add`, `topo.lock` and mappings to other tools' icon libraries (draw.io, Lucid, Miro) are planned and do not exist.

Architecture diagrams are only useful if people recognise what's on them. Topologue supports a standard library of software shapes and the major cloud icon sets, in every view, export and surface.

**Built-in shape library** (drawn by Topologue, Apache-2.0, works offline, adapts to light/dark and to the GOV.UK theme):

| Category | Shapes |
|---|---|
| People and clients | person, team, browser / web app, mobile app, desktop app, CLI, IoT device, AI agent |
| Compute | service, container, function (serverless), batch job, scheduler / cron, worker, VM |
| Data | database (cylinder), cache, data warehouse, data lake, object storage / bucket, file, search index, ML model, vector store |
| Messaging | queue, topic / stream, event bus, webhook, email, SMS / push |
| Networking and edge | load balancer, API gateway, CDN, DNS, firewall / WAF, VPN, service mesh |
| Security and operations | identity provider, secrets vault, key management, monitoring, logging, tracing, CI/CD pipeline |
| Boundaries | system boundary, cloud account, region, availability zone, VPC / VNet, subnet, Kubernetes cluster / namespace, trust boundary, org / domain / pod |
| C4 | person, software system, container, component, external (dashed), plus the database and queue variants |

**Icon packs:**

| Pack | Source | Licence handling |
|---|---|---|
| `aws` | AWS Architecture Icons | Used under AWS's published terms for architecture diagrams. Installed as an optional pack, not bundled in the core |
| `azure` | Microsoft Azure Architecture Icons | Microsoft's terms for architecture diagrams; optional pack |
| `gcp` | Google Cloud icons | Google's published terms; optional pack |
| `k8s` | Kubernetes icons (CNCF) | CC-BY-4.0; attribution included in exports |
| `tech` | Technology and brand logos (Simple Icons) | CC0; trademarks belong to their owners |
| custom | An organisation's own SVGs (`icons/` folder plus a manifest) | The organisation's own |

- **In the model:** `icon aws:lambda` and `shape queue` properties on any element (see docs/dsl.md §3.4). With no explicit icon, Topologue suggests one from `technology` ("PostgreSQL" → `tech:postgresql`, "Lambda" → `aws:lambda`). Suggestions are shown, never applied silently.
- **Packs stay outside the core.** `topo icons add aws` downloads a pack from its official source into the workspace or a shared cache and records its version and licence in `topo.lock`. Air-gapped installs point at an internal mirror.
- **Exports use the target's own libraries where they exist,** so files stay small and editable: draw.io (`mxgraph.aws4.*`, `mxgraph.azure.*`, `mxgraph.gcp2.*`, `mxgraph.kubernetes.*`), LikeC4 (`aws:`, `azure:`, `gcp:`, `tech:` icons), Mermaid architecture diagrams (Iconify pack names), Structurizr (theme URLs) and Visio (embedded SVG). For other targets, or when no mapping exists, the SVG is embedded with its licence note.
- **Accessibility:** icons always come with the element's name and kind in text. An icon is never the only way to tell what something is (WCAG 1.1.1, 1.4.1), and every icon has a text alternative in the list view.
- **Visual → spec:** choosing a shape or icon in the editor writes the `icon` or `shape` property with a minimal edit. Importing a draw.io or Visio diagram maps known stencil names back to pack icons and kinds (for example `mxgraph.aws4.lambda` → `container` with `icon aws:lambda`, `shape function`).

## 14. Diagram tools

Spec → visual exports carry layout, styling, a legend and per-shape metadata. Visual → spec imports are either **lossless** (our own exports, matched by metadata) or **best-effort drafts** (anyone's diagrams, with confidence levels and a resolution list). `.vsdx` is the bridge to Lucidchart and Miro, because both import and export it, while Lucid only imports `.drawio` files saved by draw.io itself and Miro's draw.io import isn't available through its API.

**Fidelity testing:** every format has a schema validation test, a headless render where one exists (for example draw.io desktop's CLI), golden-image comparison, and round-trip tests (NFR-3). Lucidchart and Miro round-trips through `.vsdx` are checked by hand at each minor release, because neither has a headless importer.

## 15. Themes and the GOV.UK option

### 15.1 Default theme

The default theme matches the [homebrew-tap site](https://gautampachnanda101.github.io/homebrew-tap/), so Topologue looks like part of the same family of tools. The canonical tokens are in [design/tokens.css](design/tokens.css).

- **Light and dark, both first-class.** It follows the OS setting (`prefers-color-scheme`) by default. A header toggle overrides it, is remembered, and is shared across the app, VS Code/JetBrains views, the in-chat AI graph and the Backstage plugin. In Backstage, the plugin follows Backstage's own light/dark setting. Exports (SVG/PNG/PDF, `.drawio`, `.vsdx`) offer light or dark, defaulting to light for print.
- **Palette:** warm paper background (`#f4f1ea`) in light and deep slate (`#10171c`) in dark; an ink header (`#101c24`); gold accents (`#c8a64b` on ink and dark surfaces, deep gold `#8b6915` on paper).
- **Type:** Space Grotesk for text, IBM Plex Mono for code, eyebrow labels and numbered items. Both fonts are OFL-licensed and bundled with the product, never loaded from a CDN (NFR-4, NFR-6).
- **Shape:** editorial and square. No rounded corners; hairline borders and rules instead of shadowed cards. Code, YAML and diff panes use the site's terminal-block style.
- **Graph:** node and edge kinds have dedicated colour tokens for each theme, and also differ by shape and line style, so colour is never the only signal (WCAG 1.4.1).
- **Accessibility adjustments to the site palette:** muted text is darkened in light mode and lightened in dark mode to reach 4.5:1. Light gold is never used as text or focus colour on paper, because it only reaches 2.07:1 there. Every token pair is checked for contrast in CI.

### 15.2 GOV.UK option

`theme-govuk` is optional and applies GOV.UK Frontend tokens, markup and ARIA patterns to Topologue' own screens: header, phase banner, breadcrumbs, contents nav, GOV.UK-style form controls in the editor, error summaries for validation. The crown, the GOV.UK logotype and the GDS Transport font are opt-in assets for genuine GOV.UK services only; the default is a neutral header and `arial, sans-serif`.

## 16. Prototype-first delivery and roadmap

**Gate 0: prototypes before building.** No production code is written until working, clickable prototypes of the key flows have been reviewed and approved: graph exploration, visual editing with live diff, diagram export and import, the C4 views, AI chat with propose/apply, the Backstage tab, and the GOV.UK theme. The prototypes live in `mockups/`. Findings from reviewing them feed back into this spec before Phase 0 starts.

| Phase | Release | Spec → visual | Visual → spec | Surfaces |
|---|---|---|---|---|
| **0** | v0.1 | IR + source map; OpenAPI 3.x and JSON Schema; graph and tree views (FR-1–4, FR-6, FR-8); Mermaid, `.drawio`, SVG export | `writer` with the round-trip guarantee (NFR-3); no user-facing editing yet | Local app; VS Code preview; MCP read tools |
| **1** | v0.3 | Diff and impact (FR-7); `.vsdx`, PlantUML, Excalidraw export; deterministic exports and `check` (FR-16); native rendering (FR-36); D2 and GraphViz export | Graph editing, refactors, preview, save (FR-9–14) | MCP `propose_edit`/`apply_edit` on the certified hosts; accessibility manual gate begins |
| **2** | v0.5 | AsyncAPI; cross-document linking (FR-5); ER, class and API surface views (FR-29); **read and visualise ADRs** (FR-31–33) | Lossless round-trip import (FR-17); Mermaid/PlantUML class import (FR-18) | JetBrains; hosted connectors; `import_diagram` |
| **3** | v0.8 | Derived C4 (FR-20, FR-21); C4 export; sequence, event-flow and state views; architecture-style presets (FR-30); remaining flow, sequence and C4 exports in Section 7.1 | C4 edits flow back (FR-22); Structurizr/LikeC4 import (FR-23); draft ADRs from changes and edit ADR status/links (FR-34); sequence/ER import from Mermaid; best-effort `.drawio`/`.vsdx`/`.excalidraw` import (FR-18) | Backstage plugin (FR-27, FR-28) |
| **4** | v1.0 | Lucid/Miro push (FR-19); performance at scale (NFR-1); deployment view, DSM, change timeline; all Section 7.1 exports complete (FR-35) | Cross-level impact on C4 | Full certified host list (FR-26); `theme-govuk`; published benchmarks (Section 17) |

Every phase ships to all surfaces available at that point (NFR-5). Each phase starts with prototypes of its new flows, under the same rule as Gate 0.

## 17. Success metrics and benchmarks

**Correctness (release-blocking):**

- No-op round-trip byte-identical on 100% of the corpus; export → import with no edits produces zero operations.
- Lossless round-trip import correctly recovers 100% of scripted edits in the test suite.
- Best-effort import: at least 90% of elements mapped correctly on the public diagram test set, and 100% of unmapped items reported (never silently dropped).
- AI conformance: at least 98% of scripted questions answered correctly with sources, and 100% of scripted edits producing the expected diff, on every certified host.
- Zero critical/serious axe-core violations.

**Head-to-head (published each release, reproducible, using public specs such as Stripe, GitHub REST and AsyncAPI examples):**

| Task | Compared with | Target |
|---|---|---|
| "Find every operation that returns `Customer`" | Scalar, Redoc, Swagger UI | ≥2× faster median completion (moderated study, n ≥ 8) |
| "Add a required field, rename a shared schema, extract an inline object" | Stoplight Studio, Apicurio, hand-editing YAML | ≥2× faster, with zero invalid intermediate files |
| "Update the architecture diagram after this spec change" | draw.io/Lucid by hand, Structurizr, LikeC4 | Zero manual steps (regenerated), against minutes of manual work |
| "Turn this whiteboard/diagram into a spec draft" | Manual transcription | ≥5× faster to a valid draft |
| Unintended bytes changed per edit | Stoplight Studio, Apicurio (re-serialise) | Zero |

**Adoption:**

- Install to first visual: under 2 minutes in the app and in any certified AI assistant; under 10 minutes for Backstage on the new frontend system.
- Share of sessions that use visual → spec editing at least once (target: 25% by v1.0). This is measured only with opt-in telemetry, consistent with NFR-4.

## 18. Risks and mitigations

| Risk | Why it matters | Mitigation |
|---|---|---|
| Format-preserving writes are hard (multi-file `$ref`s, YAML anchors, unusual formatting) | Visual → spec is worthless if it mangles files | Build `writer` first (Phase 0) behind the byte-identical round-trip test on a large real corpus; fall back to "show diff, don't write" for constructs we can't patch safely |
| Best-effort import of other people's diagrams is ambiguous | Wrong guesses erode trust | Always produce a draft with confidence levels and a resolution list; never auto-merge |
| Lucid and Miro change their VSDX behaviour | Round-trip silently degrades | Manual round-trip check every minor release; metadata also embedded as visible text labels as a fallback match key |
| AI host fragmentation and MCP feature differences (for example MCP Apps support) | "Works everywhere" becomes untrue | Certified list with a conformance suite; Mermaid fallback for hosts without interactive UI |
| Backstage frontend-system churn | Plugin breaks on upgrade | Test the last 6 releases on both systems; documented extension points only |
| Scope creep back into a docs platform | Dilutes the two-way focus | Non-goals list (Section 4); every new feature must name its direction (spec → visual or visual → spec) |

## 19. Open questions

1. **Cross-document identity (FR-5):** `$id`, explicit aliases, structural match, or a combination? What happens when two "same" schemas differ slightly: merge, link as similar, or flag a conflict?
2. **Default view:** graph or tree on first open?
3. **Edit conflicts:** when the spec changes on disk while the visual editor has unsaved changes, rebase automatically or ask?
4. **Licence:** decided: Business Source License 1.1. Still open: lawyer review, and the commercial terms.
5. **Stub generation (FR-22):** which spec file and location do generated AsyncAPI/OpenAPI stubs go into by default?
6. **Prototype review:** who signs off Gate 0, and against which criteria?

## 20. Removed in v0.4 (from v0.3)

Removed so the product stays focused on spec ↔ visual:

- Try-it-out HTTP client, code snippets, AsyncAPI WebSocket playground (old FR-6, FR-7, FR-21, `try_request`).
- Live example validation and example generation as standalone features (old `validate_instance`, `generate_example`). Examples are still editable as part of a schema.
- Docs-site parity with Mintlify/Redoc: narrative pages, SEO, static docs sites.
- Hosted SaaS tier.
- `backstage-theme-govuk` (GOV.UK reskin of the whole Backstage shell).
- The Section 6 parity rows for try-it-out, narrative docs and SEO.

Changed: "no spec editing through diagrams" and "no spec authoring" are reversed. Visual → spec is now half of the product.
