---
title: For developers
description: See your service in context, find your contracts, and keep docs next to your code.
---

# For developers

You want to know what your service depends on, who depends on it, and what its API looks like, without hunting through wikis.

## What you get

- **Your service in context.** Click it in the editor. You see what it connects to, what uses it, who owns it, and which flows it appears in.
- **A reference for your API.** Point at your OpenAPI file and get an API reference view, a catalogue, and a drill-down into each operation. [APIs and events](../guides/apis-and-events.md).
- **Your events in one place.** An event catalogue shows each event, who publishes it, who listens, and what its data looks like.
- **Your data model.** Describe a `schema` or read a JSON Schema, and see it drawn as a data model.
- **Docs that ride with the code.** Export markdown or HTML into your repo or your docs site.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: API reference</b></div>
  <img src="../../assets/diagrams/retail-api-reference.svg" alt="An API reference view listing operations of an orders API.">
  <figcaption>The API reference view, drawn from an OpenAPI file.</figcaption>
</figure>

## Quick path

1. Add your service to the `.topo` file with a short description and an `owner`.
2. Point it at its contract: `provides api orders-api { openapi "./orders.yaml" }`.
3. Run `topo serve` and click through.

!!! honest "Read, not write"
    Topologue reads OpenAPI, AsyncAPI and JSON Schema files. It does not yet write changes back to them.
