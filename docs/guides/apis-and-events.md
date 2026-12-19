---
title: APIs and events
description: See your OpenAPI and AsyncAPI files as reference pages and catalogues.
---

# APIs and events

## Link the files

```topo
container orders "Orders service" {
  provides api orders-api { openapi "./orders.yaml" }
  provides events order-events { asyncapi "./events.yaml" }
}
```

## What you get

- **API reference.** Operations grouped like a Swagger page. Click an operation to drill into its parameters, request body and responses.
- **API catalogue.** Every API, its provider, and who uses it.
- **Event catalogue.** Every event with where it comes from, who listens, and what data it carries.
- **Data model.** Schemas as boxes with fields and links.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: event catalogue</b></div>
  <img src="../../assets/diagrams/retail-event-catalogue.svg" alt="An event catalogue listing events, publishers and subscribers.">
  <figcaption>Pick an event to see where it comes from and where its data comes from.</figcaption>
</figure>

## Link a flow to a real operation

```topo
shop.web -> shop.orders-api."POST /orders" "creates the order"
```

The part in quotes is checked against the file.

!!! honest "Limits"
    Files are read, not written. `oneOf`, `anyOf`, Avro and Protobuf payloads are not drawn. Request headers and security schemes are not drawn.
