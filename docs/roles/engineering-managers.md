---
title: For engineering managers
description: See which team owns what, and how the teams work together.
---

# For engineering managers

You want to know who to ask, whether any system has no owner, and whether the team shapes make sense.

## What you get

- **An organisation you can write down.** Enterprise, org, domain, team and role, nested the way you run things.
- **Team types.** Tag each team as stream-aligned, platform, enabling or complicated-subsystem, and the **Team topology** view draws them.
- **One owner per system.** Two rules in the example keep ownership clear.
- **Lines between teams.** Say how teams work together, and see it on the picture.

## Try it

```sh
topo serve examples/team-ownership
```

Open the **Team topology** view, then remove an `owner` line and read the warning in **Problems**.

> **What it doesn't do**
>
> The model knows who leads each team. It doesn't hold people, rotas or headcount.

See also: [Who owns what](../concepts/ownership.md) · [Work across teams and repositories](../guides/federation.md)
