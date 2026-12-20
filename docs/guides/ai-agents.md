---
title: Use Topologue with an AI agent
description: Give an AI agent steering and skills so it describes your system in a .topo file and draws it from there.
---

# Use Topologue with an AI agent

An AI agent can write a `.topo` file, check it and export diagrams, and you can review the text as you review code. This page shows how to set that up in five minutes. It needs no server and no account.

## Why text works well for an agent

An agent that draws pictures directly cannot show you what it changed. An agent that writes a `.topo` file leaves a small diff. You read the lines, run `topo check`, and the pictures follow. Nothing is drawn by hand, so nothing drifts.

## Set it up

1. Ask the program for the kit, so the steering, the skills and the language all match the version you run. This also works on a remote machine where only `topo` is installed:

    ```sh
    topo agent --out agent-kit
    ```

    The folder has `steering.md`, `skills/`, `language.md` and a `VERSION` file. Then do the next two steps with it. If you would rather read the files in the repository, they are the same.

2. Copy [`agent-kit/steering.md`](https://github.com/gautampachnanda101/topologue/blob/main/agent-kit/steering.md) into the instruction file your agent reads. These are the standing rules.
3. Copy the [`agent-kit/skills`](https://github.com/gautampachnanda101/topologue/tree/main/agent-kit/skills) folder to where your agent looks for skills. There are four: **scan-repository** reads a codebase and drafts a workspace, **draw-architecture** writes and exports one, **check-architecture** checks it, and **write-architecture-docs** writes the words that go with the pictures. It builds on the `markdown` export, uses only names found in the model or the code, and marks anything it inferred.
4. Make sure the agent can run commands in the repository. It needs `topo check` and `topo export`.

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
