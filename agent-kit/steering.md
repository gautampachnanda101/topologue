# Steering: drawing architecture with Topologue

Use this as standing instructions for an AI agent that works in a repository with Topologue. It is plain Markdown, so you can paste it into whatever instruction file your agent reads.

## The rule

The `.topo` files are the source of truth. Pictures and documents are made from them. Never draw a diagram by hand, and never edit an exported file.

## Use the version that matches the program

The language changes between versions. Before you write, run `topo --version` and `topo language`, and write to what `topo language` says. Do not rely on a copy in the repository, a web page or your memory: they may be for another version. If `topo` is not on the PATH, say so and stop: do not install it and do not try another way to run it. Tell the person how to install it themselves: `brew install gautampachnanda101/tap/topo` (macOS and Linux), `scoop install topo` on Windows, or `npm install --global @gpachnanda/topologue`. However it was installed, the command is the same.

To set this kit up in a repository, or on a remote machine, use the program itself, so the skills and the language come from the same version. `topo agent check` says whether what is installed matches the program, and running `topo agent install` again brings it up to date:

```sh
topo agent install
```

## Before you write anything

0. If the repository has code but no workspace, scan it first with the `scan-repository` skill. Read the code. Do not draw from memory.

1. Find the workspace: a folder that holds `workspace.topo`. If there is none, create one with `workspace <id> "<title>"` at the top.
2. Read it first. Reuse the elements that exist. Do not add a second element for something already there.
3. Say which view or question the change is for. A landscape for executives needs different detail from a container view for engineers.

## While you write

- Describe only what you can see in the code, the specs or the user's words. If you are unsure, ask. Do not invent systems, technologies or connections.
- Give every element an id in lower-case words with hyphens, a title in quotes and, where it helps, a one-line description.
- Use the real kind: `person`, `system`, `container`, `website`, `datastore`, `external`. A box that is not ours is `external`.
- Write each connection as `source -> target "what happens"`. Say what happens, not "uses". Add `protocol` and `async` only when you know them.
- Name an owner with `owner <team>` on every system that runs in production.
- Keep ids stable. Renaming an id breaks every line that mentions it.

## After you write

1. Run `topo check <workspace>` (or `topo check <workspace>`). Fix every error. Read every warning and either fix it or tell the user why it stays.
2. Run `topo export <workspace> --format svg --out <folder>` and look at the result. If a picture is crowded, split the view instead of shrinking the text.
3. If diagrams are committed, run `topo check <workspace> --against <folder> --format <formats>` and commit the new files with the change.
4. Report what you added, what you left out and what you are unsure of.

## When you write text

Architecture docs in prose follow the same rule as the diagrams: nothing that you cannot trace. Use the real names from the workspace and the code, write plainly, and mark what you inferred. The `write-architecture-docs` skill has the steps.

## Never

- Never put secrets, tokens, customer data or personal data in a `.topo` file, a title or a description. While scanning, never open `.env` files or key files, and read the names of settings, never their values.
- Never claim a format was checked in its own tool. Topologue writes the files. It does not open them in those tools.
- Never say a planned feature works. `SPEC.md` has the status of each one.
- Never delete a rule or an owner to make a check pass.

## Where to look

- The language, for the program you have: `topo language` (the repository copy is `docs/dsl.md`)
- Every command and option: `docs/reference/cli.md`
- Working examples for every kind of reader: `examples/`
- The six skills in this kit: `skills/scan-repository` (read a codebase), `skills/draw-architecture` (write and export), `skills/check-architecture` (check and report), `skills/import-bills` (read a bill of materials), `skills/review-compliance` (explain red, amber and green) and `skills/write-architecture-docs` (write the words that go with the pictures)
