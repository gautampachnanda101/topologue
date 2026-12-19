---
title: For architects
description: Keep the big picture true, show who owns what, and write the rules down.
---

# For architects

You carry the big picture. It goes out of date the week after you draw it. Topologue keeps it in a text file next to the code, so it changes when the system changes.

## What you get

- **One description, many pictures.** Landscape, context, container, component, flow and deployment views, all from the same files. [How views work](../concepts/views.md).
- **Ownership on every box.** Each system belongs to a team. If one does not, Topologue warns you. [Ownership](../concepts/ownership.md).
- **Decisions beside the design.** Write a decision record once. It appears on a Decisions view, joined to everything it affects. [Governance](../concepts/governance.md).
- **Rules you can read.** Say "datastores are only used inside their own domain" and Topologue flags the break.
- **Where it runs.** Regions, clusters, the cloud provider, what kind of thing each box is, and how it scales. [Deployment](../concepts/deployment.md).

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: where it runs</b></div>
  <img src="../../assets/diagrams/retail-deployment.svg" alt="A deployment diagram: a region and cluster drawn as dashed boundaries around the running services.">
  <figcaption>Deployment view. Dashed boundaries nest the way you wrote them.</figcaption>
</figure>

## A good first afternoon

1. Copy [`examples/acme-retail`](https://github.com/gautampachnanda101/topologue/tree/main/examples/acme-retail) and run `topo serve` on it.
2. Replace the example systems with yours, one at a time. Start with the context view.
3. Add the teams and set an `owner` on each system.
4. Write down the two or three decisions people keep asking about.
5. Export `html` and share the single file.

## Share with people who will not run anything

`topo export --format html` makes one file that works offline. `pdf` and `docx` make documents. `confluence` and `notion` make pages you can import. See [Exports](../guides/exports.md).

!!! honest "What is not here yet"
    Topologue does not compare two versions of your architecture, and it has no command that fails a build on a broken rule. Rules show up in the browser editor under **Problems**. See [Status](../reference/status.md).
