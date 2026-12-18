---
name: qa-regression
description: Run Topologue's regression and quality-assurance suite for the CLI and the browser editor, and report what passed, failed or could not run. Use after changing packages, examples or docs, before a pull request, or on a schedule with /loop. Not for fixing the problems it finds.
---

# Topologue regression and QA

Run these steps from the repository root, in order. Report each with its evidence. Do not fix anything while testing.

## 1. Build

```sh
npm run build
```

Pass: exit 0, no TypeScript errors. A failing build is a bug.

## 2. Tests and coverage

```sh
npm run coverage
```

Pass: no failing tests, and lines, branches and functions all at 100.00%. Quote the three figures. Never lower a threshold or exclude a file.

## 3. Examples

```sh
npm run topo -- export examples/acme-retail --format all --out "$(mktemp -d)"
```

Then run the same export for every folder in `examples/`. Pass: exit 0 and no `error` diagnostics on standard error. List any warning that is new since the last run.

## 4. Diagram geometry

```sh
node scripts/qa-diagrams.mjs
```

Pass: exit 0. It draws every view of every example and fails if a connector runs through a box or along another connector. It also prints the number of crossings. Compare it with the last run: a rise in crossings is a regression, so report the view that got worse.

## 5. Determinism

Export one example twice into two folders and compare them with `diff -r`. Pass: no differences.

## 6. Documents and hooks

The tests in `packages/cli/src/test/docs.test.ts` already check that the user guide, README and examples agree. Pass: they ran in step 2. Also read the part of `docs/user-guide.md` that covers anything changed since the last run, and check each command in it still works.

## 7. Browser editor

Needs a local port and a connected browser. If either is missing, report this step as **not run** and say why.

1. Start the editor on a spare port on a copy of the examples: `make demo`, then `npm run topo -- serve .demo/examples/acme-retail --port 4399`. Never use port 4321.
2. Open the page and check each item. Take a screenshot where it helps:
   - The explorer lists elements, nothing is clipped on the left, and there are no empty boxes.
   - Selecting an item shows its details and a "Show on diagram" button. The button moves the diagram to the item, or to its nearest drawn parent with a note explaining why.
   - Items with no box of their own are marked and explain why.
   - Each view tab draws, including the data model view when the workspace has schemas.
   - Edit, Preview and Save to files work. Saving a stale file is refused. Undo restores it.
   - The Problems tab lists the same problems that `topo export` prints as diagnostics.
   - Keyboard only: tabs, filter, tree and buttons can all be reached and used.
   - Resize to a narrow window: nothing overlaps and every control is still reachable.
3. Stop only the server you started.

## 8. Report

Finish with three lists: **Passed** (with evidence), **Failed** (command, first useful output lines, smallest reproduction), **Not run** (with the reason). Say plainly when a step did not run. Never write "all passing" without the output to show it.

## Running it again and again

To repeat the suite while work continues, use `/loop 30m /qa-regression`, or ask for a scheduled run. Each run must compare its figures with the previous one and call out any change in test count, coverage, crossings or example warnings.
