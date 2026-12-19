---
name: check-architecture
description: Check a Topologue workspace for problems and for diagrams that are out of date, and report what to fix. Use when asked to review, validate or lint an architecture description, or before a change that touches .topo files is merged.
---

# Check a Topologue workspace

Find what is wrong, say it plainly and fix only what you were asked to fix.

## 0. Match the program

The language and the commands change between versions. Read them from the program you will run, not from a copy.

```sh
topo --version
topo language
```

Use `topo`. If it is not on the PATH, say so and stop; do not try another way to run it. If this skill is older or newer than the program, `topo agent --out <folder>` writes the steering and skills that match the program.

## 1. Run the check

```sh
topo check examples/security-architecture
```

It prints each error and warning with its file, then a total. Exit code 0 means no errors. Exit code 1 means at least one error, or a warning when you add `--strict`.

## 2. Read the problems

- An **error** is wrong: a reference to something that does not exist, a statement that does not parse. Fix it.
- A **warning** from a `rule:` code is the team's own rule being broken. The fix is usually in the design, not the rule. Do not weaken the rule to pass.
- Other warnings say something was left out or changed. Read the message.

## 3. Check committed diagrams

If the repository keeps exported diagrams, make sure they match:

```sh
topo export examples/security-architecture --format mermaid --out diagrams
topo check examples/security-architecture --against diagrams --format mermaid
```

`check` lists each file as `missing` or `out of date`. Run `export` again with the same `--format` and commit the new files.

## 4. Report

Give the user a short list: what failed, which file, and what you changed. If you could not fix something, say so and stop. Do not work around it.
