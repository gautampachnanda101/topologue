---
title: For data engineers
description: Draw the sources, the lake, the warehouse and the dashboards, and where they run.
---

# For data engineers

You move data from many places to a few. You want to see the whole path, and the cloud each piece lives in.

## What you get

- **The whole path.** Sources, a lake, a warehouse and dashboards, in one picture.
- **Where it runs.** The clouds underneath, drawn as boundaries around the parts.
- **Documents to share.** Export Word, PDF or Markdown for the people who read the plan.

## Try it

```sh
topo serve examples/data-platform
```

Open the example and follow one source to a dashboard.

> **What it doesn't do**
>
> Topologue draws the path. It doesn't move or check any data.

See also: [Draw cloud architecture](../guides/cloud.md)
