---
title: Use Topologue with an AI agent
description: Give an AI agent steering and skills so it describes your system in a .topo file and draws it from there.
---

# Use Topologue with an AI agent

An AI agent can write a `.topo` file, check it and export diagrams, and you can review the text as you review code. This page shows how to set that up in five minutes. It needs no server and no account.

## Why text works well for an agent

An agent that draws pictures directly cannot show you what it changed. An agent that writes a `.topo` file leaves a small diff. You read the lines, run `topo check`, and the pictures follow. Nothing is drawn by hand, so nothing drifts.

## Set it up

Run one command in your repository:

```sh
topo agent install
```

It sets up the assistants your repository already uses, and `AGENTS.md` if it finds none. Name the ones you want with `--for`, for example `topo agent install --for copilot,cursor`, or use `--for all`. Add `--dry-run` first to see each file it would write.

The files come from the program you run, so the steering, the skills and the language all match its version. Run `topo agent check` later to see that they are all still there and current, and `topo agent install` again after you upgrade `topo`. `topo agent remove` takes them away.

### What each assistant gets

| Assistant | Always-on rules | The four skills |
| --- | --- | --- |
| GitHub Copilot (VS Code, Visual Studio, JetBrains) | a block in `.github/copilot-instructions.md`, and `.github/instructions/topologue.instructions.md` for `*.topo` files | prompt files in `.github/prompts/`; in chat, type `/draw-architecture` |
| Claude Code | a block in `CLAUDE.md` | `.claude/skills/<name>/SKILL.md` |
| Cursor | `.cursor/rules/topologue.mdc` | rules in `.cursor/rules/` that the agent picks by their description |
| Kiro | `.kiro/steering/topologue.md` | steering files in `.kiro/steering/`, added to a chat when you want one |
| Windsurf | `.windsurf/rules/topologue.md` | rules that the agent picks by their description |
| Cline | `.clinerules/topologue.md` | files beside it |
| Continue | `.continue/rules/topologue.md` | rules that the agent picks by their description |
| Gemini CLI and Code Assist | a block in `GEMINI.md` | `.topologue/skills/`, named in that block |
| Anything that reads `AGENTS.md` (Codex, the Copilot coding agent and others) | a block in `AGENTS.md` | `.topologue/skills/`, named in that block |

The four skills are **scan-repository**, which reads a codebase and drafts a workspace, **draw-architecture**, which writes and exports one, **check-architecture**, which checks it, and **write-architecture-docs**, which writes the words that go with the pictures. It builds on the `markdown` export, uses only names found in the model or the code, and marks anything it inferred.

Your own text is safe. In a file you also write in, such as `AGENTS.md`, Topologue adds one marked block and changes only that block when you run it again. A file of yours with the same name as one of ours is left alone unless you add `--force`.

Two things the assistant needs: permission to run commands in the repository (it runs `topo check` and `topo export`, so allow the terminal tool in agent mode and approve `topo` when it asks), and `topo` on the machine where it runs, which for a dev container or a remote machine means installing it there.

If you would rather copy the files yourself, `topo agent --out agent-kit` writes them to a folder, with `language.md` and a `VERSION` file.

> **What has and has not been checked.** The tests check that each file is whole, that its front matter is valid and carries what that assistant's format needs, and that every skill can be found by name. These file layouts follow what each assistant documents, but the assistants themselves have not been run against them here, and they change their formats from time to time. If one does not pick the files up, tell us which, and run `topo agent check` to rule out a missing file.

## Ask for what you want

Name the reader and the view. These work well:

- "Scan this repository and draft a workspace. Tell me what you inferred and what you could not tell."
- "Describe the checkout service in `examples/starter` style and export an SVG of its containers."
- "We added a queue between orders and shipping. Update the workspace and tell me what changed."
- "Check the workspace and tell me which rules fail. Do not change any rule."

## Keep the language and the program in step

The language grows. A skill written for one version can ask for something an older program does not read. So the steering tells the agent to run `topo --version` and `topo language` first, and to write to what `topo language` prints. `topo agent --out` writes the skills from the same program, so the two cannot drift.

## What the agent is told to do

The steering and the skills say the same few things:

- Scan the repository first when there is no workspace, from the files only, and never open `.env` or key files.
- Read the workspace first and reuse what is there.
- Describe only what it can see. If it is unsure, it asks.
- Run `topo check` after every change, and fix every error.
- Export and look at the result before it says it is done.
- Report what it added, what it left out and what it is unsure of.

Read them in full before you rely on them. They are short.

## What to check yourself

An agent can still be wrong about your system. Look at the diff for invented systems, wrong directions on a connection and an owner that is a guess. `topo check` finds broken references and broken rules. It cannot tell you that a connection is not real.

> **Not built yet**
>
> There is no server that lets an agent call Topologue as a tool. It is planned and not built; see the [status page](../reference/status.md). Today the agent uses the command line.
