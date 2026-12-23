---
title: Exports and formats
description: Pick the right file for the person you are sharing with.
---

# Exports and formats

```sh
topo export my-shop --format svg,pdf --out out
topo export my-shop --format all --out out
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
| A scanner or an auditor | `cyclonedx`, `spdx`, `cyclonedx-xml` |

The full list is in [Formats](../reference/formats.md). Once you have the files, [Use your exports](use-your-exports.md) says what to do with each one, and `topo formats` prints a one-line hint for every format.

> **Checked in real tools**
>
> 38 formats are supported. 24 are verified: a real tool accepted them on every example, and the [formats page](../reference/formats.md) lists them. The other 14 are awaiting user feedback. They follow each language's syntax, but we haven't opened them in their tools yet. Please [tell us how a format worked for you](https://github.com/gautampachnanda101/topologue/issues/new?template=format-feedback.yml), whether it worked or not.

Long names are split over two lines when they sit beside an icon, and shortened with `…` when two lines are not enough. Connector labels are shortened after 24 letters. PNG and Word use a simple block font, and show other alphabets as `?`. Use SVG or HTML for those.
