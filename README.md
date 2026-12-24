<p><img src="docs/assets/logo.svg" alt="" width="56" height="56"></p>

# Topologue

Topologue turns a plain-text description of your software into diagrams and documents. You write a `.topo` file. Topologue draws it.

It is early, and we say so plainly. Today Topologue reads your `.topo` files, draws them, and lets you edit them in the browser. It also reads your OpenAPI and AsyncAPI files and draws them. It does not yet write changes back into those specs. [SPEC.md](./SPEC.md) lists where every requirement stands.

## Try it

Topologue is one command, `topo`. [Install Topologue](./docs/start/install.md) says how to get it. Then copy the examples and draw one:

```sh
topo examples --out examples
topo export examples/acme-retail --format html --out output
```

Open `output/architecture.html` in your browser. It is one file, works offline, and has a tab for each view.

## What you get

One command writes your architecture as:

- **Pictures and documents:** interactive HTML, SVG, PNG, PDF, Word, Markdown, Confluence and Notion files.
- **Diagram languages:** Mermaid, PlantUML, C4-PlantUML, D2, Graphviz, Excalidraw and 16 more.
- **Other tools:** Structurizr, LikeC4, Backstage catalog files and JSON.

Use `--format all` to write every format, or `--view <name>` to export one view.

## Edit in your browser

```sh
topo serve examples
```

This opens a page at http://127.0.0.1:4321/ with a **Workspace** menu in the header that switches between every example. Save writes to the files in that folder, so keep your own work somewhere else while you learn.

You see everything in your workspace in a list on the left, the diagram in the middle, and the details of whatever you picked on the right. To change something, click a box, choose what you want to do, and look at the exact lines it will change before you save. If you change your mind, you can undo a save.

The page only runs on your own computer. Nothing leaves it. Run `topo --help` to see every command.

## Learn more

- [Documentation site](https://gautampachnanda101.github.io/topologue/): the same help as a searchable site, written for architects, engineers and developers.
- [User guide](./docs/user-guide.md): a friendly walk-through, from the first diagram to every format.
- [Topo language reference](./docs/dsl.md): the complete syntax.
- [Examples](./examples): twenty-seven workspaces, from a [starter](./examples/starter/workspace.topo) of eight things to a [whole bank](./examples/banking/workspace.topo) with five organisations. The [user guide](./docs/user-guide.md#learn-from-the-examples) lists them all.
- [Product specification](./SPEC.md): what we are building and how far along it is.

## What is in the repository

| Folder | Purpose |
| --- | --- |
| `packages/core` | Reads, checks, formats and edits `.topo` files, and works out each view |
| `packages/interop` | Writes every export format and reads Backstage catalogs |
| `packages/cli` | The `topo` command: `export` and `serve` |
| `packages/mcp` | Reserved for the AI assistant server. It has no code yet |

## Contributing

You need [Node.js](https://nodejs.org) 22.8 or later (the `.tool-versions` file pins Node 24 for [asdf](https://asdf-vm.com)). `make setup` (or `make init`) checks your Node.js version, installs the dependencies, builds the project and turns on a pre-commit hook that builds and runs the tests before every commit, and a pre-push hook that runs the same 100% coverage gate as the pull request (`make hooks` does only that; `git push --no-verify` skips the push check). `make help` lists every command. Without `make`, run `npm ci` and `npm run build`.

[AGENTS.md](./AGENTS.md) sets the rules for every change: 100% test coverage, an example and documentation for every feature, and no known bugs. Before you send a change, run:

```sh
npm run build
npm run coverage
```

Or run `make check`.

`make qa` draws every example and fails if a connector runs through a box or along another connector (`scripts/qa-diagrams.mjs`). For a full regression pass over the command line and the browser editor, follow the checklist in [QA.md](./QA.md). It reports what passed, what failed and what it could not run.

## Licence

Topologue is source-available under the [Business Source License 1.1](./LICENSE). You can read it, change it and use it inside your own organisation for free. Offering it to others as a service or inside something you sell needs a commercial licence. Each version turns into Apache-2.0 four years after release. See [CONTRIBUTING.md](./CONTRIBUTING.md) before you send a change.
