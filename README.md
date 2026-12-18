# Topologue

Topologue turns a plain-text description of your software into diagrams and documents. You write a `.topo` file. Topologue draws it.

It is early. Today it reads `.topo` workspaces and exports them. Drawing from OpenAPI and AsyncAPI files, and saving visual edits back to specs, are planned. [SPEC.md](./SPEC.md) lists the status of every requirement.

## Try it

You need [Node.js](https://nodejs.org) 22.8 or later. The `.tool-versions` file pins Node 24 for [asdf](https://asdf-vm.com), so with asdf run `asdf install` first. Then `make setup` and `make serve` do the rest.

```sh
make setup
npm run topo -- export examples/acme-retail --format html --out output
```

`make setup` (or `make init`) checks your Node.js version, installs the dependencies, builds the project and turns on a pre-commit hook that builds and runs the tests before every commit (`make hooks` does only that). Without `make`, run `npm ci` and `npm run build`.

Open `output/architecture.html` in your browser. It is one file, works offline, and has a tab for each view.

## What you get

One command writes your architecture as:

- **Pictures and documents:** interactive HTML, SVG, PNG, PDF, Word, Markdown, Confluence and Notion files.
- **Diagram languages:** Mermaid, PlantUML, C4-PlantUML, D2, Graphviz, Excalidraw and 16 more.
- **Other tools:** Structurizr, LikeC4, Backstage catalog files and JSON.

Use `--format all` to write every format, or `--view <name>` to export one view.

## Edit in your browser

```sh
make serve
```

This opens a throwaway copy of the examples at http://127.0.0.1:4321/. A list of everything on the left, the diagram in the middle and an inspector on the right show details, edit forms, a list of pending changes with a coloured diff, problems and undo. Click a box, choose a change, preview and save. The page runs only on your computer. Run `make help` to see every command.

## Learn more

- [User guide](./docs/user-guide.md): a friendly walk-through, from the first diagram to every format.
- [Topo language reference](./docs/dsl.md): the complete syntax.
- [Examples](./examples): thirteen workspaces, from a [starter](./examples/starter/workspace.topo) of eight things to a [whole bank](./examples/banking/workspace.topo) with five organisations. The [user guide](./docs/user-guide.md#learn-from-the-examples) lists them all.
- [Product specification](./SPEC.md): what we are building and how far along it is.

## What is in the repository

| Folder | Purpose |
| --- | --- |
| `packages/core` | Reads, checks, formats and edits `.topo` files, and works out each view |
| `packages/interop` | Writes every export format and reads Backstage catalogs |
| `packages/cli` | The `topo` command: `export` and `serve` |
| `packages/mcp` | Reserved for the AI assistant server. It has no code yet |

## Contributing

[AGENTS.md](./AGENTS.md) sets the rules for every change: 100% test coverage, an example and documentation for every feature, and no known bugs. Before you send a change, run:

```sh
npm run build
npm run coverage
```

Or run `make check`.

`make qa` draws every example and fails if a connector runs through a box or along another connector (`scripts/qa-diagrams.mjs`). For a full regression pass over the command line and the browser editor, use the `qa-regression` skill and agent in [.claude](./.claude). It reports what passed, what failed and what it could not run.
