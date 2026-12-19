---
title: Formats
description: Every export format, what it makes and what it is good for.
---

# Formats

Use the name in the first column after `--format`, or `all` for everything. There are 35.

## For reading and sharing

| Format | You get | Good for |
| --- | --- | --- |
| `html` | One interactive page | Exploring with others |
| `svg` | A sharp picture for each view | Websites and wikis |
| `png` | A bitmap picture for each view | Chat and slides |
| `pdf` | One page for each view | Printing and sending |
| `docx` | A Word document with pictures and lists | Reports and reviews |
| `markdown` | A page and its pictures | A git repository |
| `confluence` | Page source and pictures | Confluence |
| `notion` | Markdown with Mermaid diagrams | Notion |

**Confluence:** Topologue writes the files but does not publish them. Upload the pictures in `attachments` to your page. Then add the content of `page.xhtml`, which needs a way to edit the page's storage format. Your Confluence administrator can tell you how.

**Notion:** import `notion.md` into Notion as Markdown. Topologue writes the file and does not send it anywhere.

The steps for every format are in [Use your exports](../guides/use-your-exports.md). On the command line, `topo formats` prints one line for each format.

## For other tools

| Format | What it draws |
| --- | --- |
| `mermaid` | Architecture, flow, class and data diagrams |
| `plantuml` | Flows and classes |
| `c4plantuml` | Architecture views |
| `structurizr`, `likec4` | Architecture models |
| `d2`, `graphviz`, `excalidraw`, `tikz` | Any view |
| `nomnoml` | Views and classes |
| `pikchr`, `ditaa`, `svgbob`, `goat` | Architecture and flows |
| `umlet` | Classes |
| `dbml`, `erd` | Data |
| `bpmn`, `actdiag`, `seqdiag` | Flows |
| `blockdiag` | The inside of a system |
| `nwdiag` | Deployments |
| `vega`, `vegalite` | Charts of who depends on whom |

## For other systems

| Format | You get |
| --- | --- |
| `backstage` | A catalog file for Backstage |
| `json` | Your whole model |
| `jsonschema` | Your schemas |

Data formats need at least one `schema` with fields. Flow formats need a `flow`. `nwdiag` needs a `deployment`.

!!! honest "Not yet checked in the real tools"
    Our tests check each format's content. We have not yet opened the diagram-language files in the tools that read them, so we do not call them verified.
