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

The six skills are written as [Agent Skills](https://agentskills.io/specification.md): one folder for each, with a `SKILL.md` inside, exactly as `topo agent <name>` prints it. An assistant reads only the name and description until a task matches, then loads the whole skill. One folder, `.agents/skills/`, is read by several assistants, and three have a folder of their own. The always-on rules go in the file each assistant reads first.

| Assistant | Always-on rules | The six skills |
| --- | --- | --- |
| GitHub Copilot (VS Code, Visual Studio, JetBrains) | a block in `.github/copilot-instructions.md` | `.agents/skills/` |
| Claude Code | a block in `CLAUDE.md` | `.claude/skills/` |
| Cursor | `.cursor/rules/topologue.mdc`, always on | `.agents/skills/` |
| Kiro | `.kiro/steering/topologue.md`, always on | `.kiro/skills/` |
| Windsurf | `.windsurf/rules/topologue.md`, always on | `.agents/skills/` |
| Cline | `.clinerules/topologue.md` | `.cline/skills/` |
| Gemini CLI and Code Assist | a block in `GEMINI.md` | `.agents/skills/` |
| Anything that reads `AGENTS.md` (Codex, OpenCode, the Copilot coding agent and others) | a block in `AGENTS.md` | `.agents/skills/` |

The six skills are **scan-repository**, which reads a codebase and drafts a workspace, **draw-architecture**, which writes and exports one, **check-architecture**, which checks it, **import-bills**, which reads a software, hardware or cryptographic bill of materials and writes the rules that check it, **review-compliance**, which reads the Compliance picture and explains each red and amber with its evidence, and **write-architecture-docs**, which writes the words that go with the pictures. It builds on the `markdown` export, uses only names found in the model or the code, and marks anything it inferred.

Your own text is safe. In a file you also write in, such as `AGENTS.md`, Topologue adds one marked block and changes only that block when you run it again. A file of yours with the same name as one of ours is left alone unless you add `--force`.

Two things the assistant needs: permission to run commands in the repository (it runs `topo check` and `topo export`, so allow the terminal tool in agent mode and approve `topo` when it asks), and `topo` on the machine where it runs, which for a dev container or a remote machine means installing it there.

If you would rather copy the files yourself, `topo agent --out agent-kit` writes them to a folder, with `language.md` and a `VERSION` file.

> **What has and has not been checked.** The tests check that each skill passes the Agent Skills specification (the name matches its folder, the description fits, the file is short), that each rules file is in the form its assistant reads, and that each file is whole and current. Claude Code was seen to list the skills in a project once they were written to `.claude/skills/`. The other assistants have not been run against these files here, and they change their layouts from time to time. If one does not pick them up, tell us which, and run `topo agent check` to rule out a missing file.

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
