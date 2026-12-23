---
title: Use your exports
description: What to do with each file Topologue writes, step by step.
---

# Use your exports

Topologue writes files. It does not log in to anything or send anything anywhere, so the last step is always yours: open the file, or put it where you want it. This page tells you that last step for every format.

> **Short on time?**
>
> Run `topo formats` to see one line for every format. Add a name to see one format, for example `topo formats notion`. After an export, Topologue prints the same hint for the formats it just wrote.

## Make the files

```sh
topo export my-shop --format html,svg --out out
```

You get one folder for each format inside `out`, for example `out/html/architecture.html`. With a single format and no `--out`, a text format is printed to the screen instead.

To see every format at once, use `--format all`. The names are listed in [Formats](../reference/formats.md).

> **What we haven't tried**
>
> Our tests check what is inside each file. We haven't opened every file in the tool it is meant for, so the steps below describe how those tools usually work. Menus change. If a step doesn't match what you see, use that tool's own help, and tell us so we can fix this page.

## Share something people can look at

**`html`: an interactive page.** Open `out/html/architecture.html` in any browser. It is one file and works with no internet connection. You can email it, put it on a shared drive, or host it as a web page. People can click boxes, zoom, filter and go down into a system.

**`svg`: sharp pictures.** You get one `.svg` file for each view. Put them in a slide, a web page or a wiki page. They stay sharp at any size. In PowerPoint or Google Slides, use Insert, then Image, then choose the file.

**`png`: ordinary pictures.** The same views as bitmaps. Use these in chat, in email, or where `svg` is not accepted. PNG draws other alphabets as `?`. Use `svg` or `html` for those.

**`pdf`: pages to print or send.** Open `out/pdf/architecture.pdf`. There is one page for each view.

**`docx`: a Word document.** Open `out/docx/architecture.docx` in Word, or in any app that reads `.docx`. It holds the pictures and the lists of connections.

## Put it in a wiki

**`markdown`: for a git repository.**

1. Copy `architecture.md` and the whole `images` folder into your repository. Keep them side by side, because the page points to the pictures by their folder name.
2. Commit them. GitHub and GitLab show the page with its pictures.

Under each picture the page says in words what is in it: every box with its kind, technology, description and owner, then how the boxes connect. The `notion` and `confluence` pages say the same. A box with no description or owner is listed without one. Topologue never makes one up.

**`confluence`: for Confluence.** You get a `page.xhtml` file and an `attachments` folder of pictures. Topologue cannot publish for you, and Confluence gives you two separate jobs to do.

1. Create a page in Confluence.
2. Attach every file from `attachments` to that page. Keep the file names as they are. The page text finds each picture by its name.
3. Set the body of the page to the content of `page.xhtml`. Confluence calls this *storage format*. The normal editor has no box to paste it into. People usually send it through Confluence's REST API, using the body type `storage`, or use an app from the Atlassian Marketplace that edits storage format. Ask your Confluence administrator which one you are allowed to use.

If you cannot do step 3, use `markdown` or `docx` instead, or attach the `png` files to a page you write yourself.

**`notion`: for Notion.**

1. In Notion, use the import option and choose Markdown.
2. Pick `notion.md`. Notion makes a page from it.
3. The diagrams arrive as Mermaid text in code blocks. If you see text instead of a picture, set the block's language to Mermaid and switch it to show the preview.

The `notion` file holds Mermaid diagrams, not pictures. If you want pictures in Notion, add the `png` or `svg` files to the page by hand.

## Draw with a diagram tool

These formats are text. Each is read by a free tool, which draws it for you. Topologue gives you the text, and you give it to the tool. The tool's own site has install steps.

| Format | What you get | What to do |
| --- | --- | --- |
| `mermaid` | `.mmd` files | Paste into a Mermaid editor, or into a `mermaid` code block in a Markdown page. GitHub and GitLab draw those blocks. |
| `plantuml` | `.puml` files | Draw with PlantUML, for example `plantuml classes.puml`. |
| `c4plantuml` | `.c4.puml` files | Draw with PlantUML. The files use the C4 library that PlantUML includes. |
| `structurizr` | `workspace.dsl` | Open with Structurizr Lite or the Structurizr command line. |
| `likec4` | `model.c4` | Open with LikeC4. |
| `d2` | `.d2` files | `d2 landscape.d2 landscape.svg` |
| `graphviz` | `.dot` files | `dot -Tsvg landscape.dot -o landscape.svg` |
| `excalidraw` | `.excalidraw` files | Open in Excalidraw. The result is a hand-drawn style you can edit. |
| `tikz` | `.tex` files | Compile with LaTeX. Each file is a standalone picture. |
| `nomnoml` | `.nomnoml` files | Paste into nomnoml. |
| `pikchr` | `.pikchr` files | Draw with Pikchr. |
| `ditaa` | `.ditaa` files | Draw with ditaa. |
| `svgbob` | `.bob` files | Draw with svgbob. |
| `goat` | `.goat` files | Draw with a GoAT renderer. |
| `umlet` | `classes.uxf` | Open in UMLet. |
| `bpmn` | `.bpmn` file | Open in a BPMN modeller. |
| `actdiag`, `seqdiag`, `blockdiag`, `nwdiag` | one file each | Draw with the tool of the same name. |
| `vega`, `vegalite` | `.json` files | Open in the Vega editor, or draw with Vega or Vega-Lite. |

Which formats can draw what depends on your model. Data formats need a `schema` with fields. Flow formats need a `flow`. `nwdiag` needs a `deployment`. If a format has nothing to draw, Topologue says so.

## Move your data to another system

**`dbml` and `erd`: your data model.** Paste `schema.dbml` into dbdiagram.io, or draw it with another DBML tool. Draw `schema.er` with the `erd` command.

**`backstage`: a catalog file.**

1. Copy `catalog-info.yaml` into the root of the repository it describes.
2. In Backstage, register that file's address.
3. If your workspace imports another workspace, its file refers to things that live in the other workspace's catalog, by the names that workspace gives them. Export and register the imported workspaces too, or those references show as missing in Backstage. A group that two workspaces both export, such as a shared organisation, is kept once, and Backstage warns about the second copy.

**`json` and `jsonschema`: for programs.** `topo.model.json` holds your whole model. `schemas.json` holds your schemas. Read them from your own script, or give `schemas.json` to any JSON Schema validator.

**`cyclonedx`, `spdx` and `cyclonedx-xml`: a bill of materials.** Each system that holds parts gives one file: `<system>.cdx.json`, `<system>.spdx.json` or `<system>.cdx.xml`.

1. Give the file to a tool that reads bills, such as Grype, Trivy or Dependency-Track, or keep it with the release it describes.
2. Use `cyclonedx` first: most tools read it. Use `cyclonedx-xml` only for a tool that reads XML alone, and `spdx` where SPDX is asked for.
3. Remember what it is. It says what your model says. It is not a scan of what was built, so it records the design, not what shipped. It has no date in it, so the same model gives the same file every time.
4. SPDX has no place for algorithms, keys or certificates. `topo export` says so when a cryptographic bill goes to `spdx`; use `cyclonedx` for those.

## When something does not open

- **The file is empty or missing.** The model has nothing for that format to draw. Run `topo formats <name>` and check its needs above.
- **A diagram tool rejects the file.** Tell us which tool, its version and the first error line.
- **A picture shows `?` for letters.** `png` and `docx` use a simple font. Use `svg` or `html`.
