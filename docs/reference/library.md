---
title: Draw from code
description: Draw a picture from workspace text inside your own program, with no file and no command.
---

# Draw from code

`topo export` writes pictures into a folder. A program that already runs on a server, such as a Backstage backend, can
draw them itself, from text, with no file written and no command run.

```ts
import { render } from '@gpachnanda/topologue';

const result = render(workspaceText, { view: 'shop-containers' });
if (result.ok) {
  const svg = result.pictures['shop-containers.svg'];
}
```

## What `render` takes and gives

| Part | Meaning |
| --- | --- |
| `render(source, { view })` | `source` is the text of one workspace. `view` is optional: leave it out to draw every view. |
| `ok` | `false` when the workspace has errors. Nothing is drawn then. |
| `problems` | Each error and warning, in the words `topo check` uses. |
| `pictures` | The SVG text of each view, by file name. Empty when there is nothing to draw. |

It is the same drawing as `topo export --format svg`. Names and descriptions in the text come out as text in the
picture, never as markup.

## Good to know

- It reads one text. A workspace that imports other files needs `topo export`.
- It runs on the calling thread and takes about 10 milliseconds for a small workspace and about 150 for 300 elements.
  Draw on demand and cache the result if many people ask for the same picture.
- The licence of Topologue is the Business Source License 1.1, whichever way you call it. Read the terms in the
  `LICENSE` file before you build it into a service.
