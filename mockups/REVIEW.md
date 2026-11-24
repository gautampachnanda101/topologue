# Prototype review checklist

Open any file by double-clicking it (everything works offline). Start with `index.html`, the feature gallery, once it exists. Check every page in **both light and dark** (header toggle) and try **zoom** (wheel, pinch, `+` / `−` / `0`, Fit, minimap).

Status: ⏳ in progress · ✅ ready to review · 📝 reviewed (add notes below each)

## A. Core: spec → visual and visual → spec

| # | Prototype | Status | What to check |
|---|---|---|---|
| 01 | [index.html](index.html) | ⏳ | Feature gallery: does every feature have a demo, and do the deep links open the right state? |
| 02 | [workspace.html](workspace.html) | ✅ | Schema graph, semantic zoom levels, focus and neighbours, graph ↔ tree toggle, sample workspace switcher |
| 03 | [visual-edit.html](visual-edit.html) | ⏳ | Add a property, draw a `$ref`, rename (updates N refs), extract to component; live YAML diff keeps comments; undo/redo; save / PR dialogs |
| 04 | [search-usages.html](search-usages.html) | ⏳ | ⌘K search across documents; "Find all usages" |
| 05 | [diff-impact.html](diff-impact.html) | ⏳ | v1 → v2 diff on the graph, breaking changes, "show only affected", CI comment preview, ADRs the change may contradict |
| 06 | [export.html](export.html) | ⏳ | Every format; Mermaid / `.drawio` / SVG downloads open correctly in their tools; `check` failing on a stale diagram |
| 07 | [diagram-import.html](diagram-import.html) | ⏳ | Round-trip import with a 3-way conflict; Mermaid class/sequence/ER, PlantUML and Excalidraw → draft spec with confidence levels |

## B. Architecture, diagram types, decisions

| # | Prototype | Status | What to check |
|---|---|---|---|
| 08 | [architecture-c4.html](architecture-c4.html) | ⏳ | One canvas from landscape to schemas; provenance badges; flow step-through; impact overlay; edits → overrides diff and AsyncAPI stub; Structurizr import conflict |
| 09 | [views.html](views.html) | ⏳ | All 11 diagram types from the same selection; context kept when switching; editing in ER / sequence / state |
| 10 | [architectures.html](architectures.html) | ⏳ | 8 architecture styles; detected-style evidence; preset override re-lays out live |
| 11 | [adr.html](adr.html) | ⏳ | Mixed-format ADRs parsed; timeline, decision graph, option matrix; badges and "Why is it like this?"; Draft ADR from a change; malformed list |

## C. Surfaces

| # | Prototype | Status | What to check |
|---|---|---|---|
| 12 | [ai-chat.html](ai-chat.html) | ✅ | Chat app, IDE panel and terminal agent; sourced answers; `propose_edit` → Apply/Reject; whiteboard → spec; Mermaid fallback |
| 13 | [ide.html](ide.html) | ⏳ | YAML and visual editor in sync both ways; minimal, comment-preserving edits; problems panel |
| 14 | [backstage.html](backstage.html) | ⏳ | Entity tabs, catalog-wide graph, uses/used-by card, system C4, Decisions tab, Propose change → PR, "no other plugins required" |

## D. Modelling complex systems (Topo)

| # | Prototype | Status | What to check |
|---|---|---|---|
| 15 | [dsl-editor.html](dsl-editor.html) | ✅ | Topo text ↔ live diagram; diagnostics; autocomplete; go-to-definition; Format; diagram edits insert minimal lines |
| 16 | [multi-org.html](multi-org.html) | ⏳ | Org chart as filter; ownership map; cross-org dependencies with agreements and violations; team topology; "who do I talk to?" |
| 17 | [federation.html](federation.html) | ⏳ | Three repos with import aliases and lock pins; what's visible across boundaries; update pins with impact; PR against another repo |
| 18 | [rules.html](rules.html) | ⏳ | Rule editor with live parsing; results by severity with jump-to-location; CI output; violations trend per pod |
| 19 | [interop.html](interop.html) | ⏳ | Topo ↔ JSON ↔ Backstage ↔ Structurizr ↔ Mermaid C4 ↔ LikeC4 conversions; mapping report of what's dropped |

## E. Themes and accessibility

| # | Prototype | Status | What to check |
|---|---|---|---|
| 20 | [govuk-theme.html](govuk-theme.html) | ⏳ | GOV.UK patterns (header placeholder, phase banner, error summary, yellow focus); no real crown/logotype |
| 22 | [diagram-style.html](diagram-style.html) | ✅ | **Decision needed.** Proposed diagram palette (interface blue, event orange, data teal, compute ink, external dashed) vs current; colour-blind simulations; impact overlay keeps status colours separate; 62-shape icon library; C4 example |
| 21 | [accessibility.html](accessibility.html) | ⏳ | List view in sync; keyboard-only use; screen-reader announcement log; live contrast table; target-size overlay |

## Notes

Add review notes here, or under each row, for example: `03 — rename dialog should show which files change before confirming`.
