# Agent rules

These rules apply to every change in this repository.

## Commands

Run from the repository root. Coverage thresholds need Node.js 22.8 or later.

```sh
npm ci
npm run build       # type-check and build core, interop and cli
npm run coverage    # tests; fails below 100% lines, branches or functions
npm run topo -- export examples/acme-retail --format all --out "$(mktemp -d)"
```

Coverage lists only files that a test loads, so every source file needs a test that loads it.
`packages/mcp` has no `src` yet and is not part of the build.

## Rule 1: 100% test coverage

- Lines, branches and functions must all be 100%.
- Test behaviour and output, not only that code ran.
- Do not lower a threshold, exclude a file or add a coverage-ignore comment to pass.
- Tests live in `packages/<name>/src/test/`, as in `packages/cli/src/test/cli.test.ts`.

## Rule 2: 100% example coverage

- Every user-facing feature has a runnable example in `examples/` or `docs/user-guide.md`.
- This covers every command, option, export format, element kind and statement shape.
- A test runs or loads each example, so an example cannot go stale.

## Rule 3: 100% feature coverage

- A feature is done when it has code, tests, an example, `--help` text, `docs/user-guide.md` and the public docs site (`docs/`, listed in `mkdocs.yml`). Docs, user guide, help and tests change in the same change as the code, never later.
- Every export format says what to do with its files: in `topo formats`, in `docs/user-guide.md` and in `docs/guides/use-your-exports.md`. Do not assume a person knows the next step.
- Each export format in `DIAGRAM_FORMATS` and `EXPORT_FORMATS` has a test of its content.
- Record the status of each requirement in `SPEC.md` truthfully: planned, built or verified.
- "Verified" for a diagram format means its real tool or renderer accepted the output.
- Do not document a planned feature as if it works.

## Rule 4: zero known bugs

- A known bug is fixed before new feature work starts.
- Every fix starts with a test that fails for the bug.
- Do not skip, delete or weaken a test to get a pass.
- Treat a wrong document, a failing build and a failing example as bugs.
- If you cannot fix a bug you found, stop and tell the user. Do not work around it silently.

## Rule 5: no half-finished features

- A user-facing feature is released whole. Alpha and pre-release do not excuse a half-built one, and a caveat in the docs does not fix it.
- Design the whole interaction first: everything a person would expect to change, live feedback while they act, a keyboard way, a way to reset, and undo.
- Before a release is proposed, drive the real page in a browser, look at it during and after the action, and report what was and was not checked.
- A feature that cannot be finished stays out of the release.

## Until the codebase meets these rules

- New and changed code is 100% covered and has its example.
- Overall coverage must not go down.
- Report the gap honestly. Never claim 100% without the command's output.

## Boundaries

- Treat spec, workspace and diagram content as untrusted; escape it in every output format.
- Exports stay deterministic: the same model gives the same bytes. The model includes `topo.layout.json` (dragged box positions, beside `workspace.topo`); it is read by core, used by every drawn export and written only by `topo serve`.
- Do not add a runtime dependency or a network call without the user's approval.
- Never commit secrets, tokens, credentials or personal data.
- Commit or push only when the user asks.

## Verification

Run `npm run build`, `npm run coverage` and the example export above. Report what passed, what failed and what you could not run.
