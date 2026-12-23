---
title: Formats
description: Every export format, what it makes and what it is good for.
---

# Formats

Use the name in the first column after `--format`, or `all` for everything. There are 35. All 35 are supported. 24 are verified in a real tool and 11 are awaiting user feedback (see the note at the end of this page).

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
| `cyclonedx`, `spdx`, `cyclonedx-xml` | A software, hardware or cryptographic bill of materials, written from the parts of a system |

Bill formats need a system that holds parts (a `library` element, or the tag `bill-of-materials`). Data formats need at least one `schema` with fields. Flow formats need a `flow`. `nwdiag` needs a `deployment`.

> **Verified, and awaiting user feedback**
>
> A real tool or reader has accepted 24 formats, on the 21 examples that existed when it was last run (not the Security and Infrastructure pictures, and not the three examples added with them): `actdiag`, `backstage`, `blockdiag`, `bpmn`, `c4plantuml`, `d2`, `dbml`, `ditaa`, `docx`, `goat`, `graphviz`, `jsonschema`, `nomnoml`, `nwdiag`, `pdf`, `plantuml`, `png`, `seqdiag`, `structurizr`, `svg`, `svgbob`, `tikz`, `vega` and `vegalite`. Twelve of those are rechecked in CI on every change; the rest run in a container image that holds the other tools, which CI does not run yet. The other 11 are awaiting user feedback. That includes `confluence`: our tests check that the page is well-formed XML and uses only elements Confluence takes, but nobody has imported it into a Confluence site yet. Our tests check what is inside each file, but we haven't opened the files in the tool that reads them, so we don't call them verified. Please [tell us how a format worked for you](https://github.com/gautampachnanda101/topologue/issues/new?template=format-feedback.yml), whether it worked or not.
