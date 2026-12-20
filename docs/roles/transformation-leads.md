---
title: For transformation leads
description: Show what is old, what is new and what must not depend on what.
---

# For transformation leads

You are replacing something big, a product at a time. You need everyone to see what is left, and to stop new work leaning on the old.

## What you get

- **A lifecycle on every box.** Mark each system and container `production`, `deprecated` or `experimental`.
- **Rules about the lifecycle.** Two rules in the example stop new, unproven software from depending on the old.
- **Ownership.** The old and new parts each name their team, so the hand-over is visible.
- **Views you can share.** Export SVG, PDF or Word for the steering group.

## Try it

```sh
topo serve examples/migration-roadmap
```

Add a call from the statement renderer to the mainframe records and read the warning in **Problems**.

> **What it doesn't do**
>
> There is no date or plan in the model. A lifecycle says where something is, not when it will move.

See also: [Rules and decisions](../concepts/governance.md)
