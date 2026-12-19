---
title: Exports and formats
description: Pick the right file for the person you are sharing with.
---

# Exports and formats

```sh
npm run topo -- export my-shop --format svg,pdf --out out
npm run topo -- export my-shop --format all --out out
```

## Choose by audience

| You are sharing with | Use |
| --- | --- |
| Anyone with a browser | `html`: one file, works offline, interactive |
| A document or slide | `svg`, `png`, `pdf`, `docx` |
| A wiki | `markdown`, `confluence`, `notion` |
| A diagram-as-code tool | `mermaid`, `plantuml`, `c4plantuml`, `d2`, `graphviz` and more |
| Other architecture tools | `structurizr`, `likec4`, `backstage`, `excalidraw` |
| A program | `json`, `jsonschema` |

The full list is in [Formats](../reference/formats.md). Once you have the files, [Use your exports](use-your-exports.md) says what to do with each one, and `npm run topo -- formats` prints a one-line hint for every format.

!!! honest "Checked by us, not by their tools"
    The diagram-language files follow each language's syntax, but we have not run them through those tools yet. If one rejects a file, tell us.

Long names are split over two lines when they sit beside an icon, and shortened with `…` when two lines are not enough. Connector labels are shortened after 24 letters. PNG and Word use a simple block font, and show other alphabets as `?`. Use SVG or HTML for those.
