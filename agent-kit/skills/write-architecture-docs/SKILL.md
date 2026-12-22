---
name: write-architecture-docs
description: Write architecture documentation in plain, human prose from a Topologue workspace and the code, with every claim traced to evidence. Use when asked to write, draft or update architecture docs, an overview, a system description or a README section about how something is built.
---

# Write architecture docs from a workspace

Pictures show the shape. Prose says what the shape means. You write the prose, and every sentence in it comes from something you can point to.

## 0. Match the program

The language and the commands change between versions. Read them from the program you will run, not from a copy.

```sh
topo --version
topo language
```

Use `topo`. If it is not on the PATH, say so and stop: do not install it and do not try another way to run it. Tell the person how to install it themselves: `brew install gautampachnanda101/tap/topo` (macOS and Linux), `scoop install topo` on Windows (after `scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket`), or `npm install --global @gpachnanda/topologue`. However it was installed, the command is the same. If this skill is older or newer than the program, `topo agent check` says so, and `topo agent install` brings the skills up to date.

## 1. Start from the workspace, not from memory

If there is no workspace yet, use the **scan-repository** skill, then **draw-architecture**. Then check it, and get the facts the model holds.

```sh
topo check examples/starter
topo export examples/starter --format markdown --out docs-draft
```

The `markdown` export gives you a page that is already true to the model: each view, its picture, every box with its kind, technology, description and owner, and how the boxes connect. Use it as the skeleton. Do not retype it, and do not contradict it.

## 2. Gather evidence for the words

For each thing you want to say, find where it comes from:

- **The model:** names, kinds, owners, connections, flows.
- **The code and its manifests:** what a package does, what it depends on, the commands it has.
- **Existing docs, decision records and specs:** why something was built the way it was.

Write the source down next to the claim while you draft, for example `(packages/core/package.json)`. A claim with no source does not go in. If you cannot find one, ask, or leave it out and say so in your report.

## 3. Write it for a person

- **Say what it does first.** One or two plain sentences, then the detail.
- **Use the real names.** Package names, service names, command names and team names are copied from the model or the repository. Do not make up a name, a team, a number, a date or a technology.
- **Short sentences, common words.** Write "uses" and not "leverages". Write "so" and not "thereby enabling". Cut "robust", "seamless", "powerful" and every other word that praises without telling.
- **Active voice, present tense.** "The CLI reads the files." Not "The files are read by the CLI."
- **Say why when you know why.** Quote or link the decision record. When you do not know why, do not guess a reason.
- **One idea per paragraph.** Put the picture before the paragraph that explains it.
- **Mark what you inferred.** If you read it from code but nobody confirmed it, say "from the code, not confirmed" in the sentence.

## 4. Shape the page

For each system, write in this order:

1. What it is for, and who uses it.
2. What it is made of: the containers, with one line each.
3. How it talks to other things: the main connections and flows.
4. Who owns it.
5. What is not covered yet, or not built yet.

Keep each page to one reader and one purpose. Link to the next page instead of repeating it.

## 5. Check the page against the model

Before you hand it over, check every name you wrote.

```sh
topo check examples/starter
```

Then read the page once as the person it is for. For each sentence ask: where did this come from? Remove or fix any that has no answer.

## 6. Report

Tell the user which pages you wrote or changed, which files you used as evidence, and what you left out because you had no evidence for it. Never present a guess as a fact.

## Never

- Never put secrets, tokens, customer data or personal data in the docs.
- Never say a planned feature works. `SPEC.md` has the status of each one.
- Never say an export was checked in its own tool unless `topo formats` says so.
- Never edit an exported file by hand. Change the `.topo` file and export again.
