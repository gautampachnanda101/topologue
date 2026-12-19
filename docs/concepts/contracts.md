---
title: Contracts and data
description: Link your services to their OpenAPI and AsyncAPI files and describe your data.
---

# Contracts and data

A contract is the written promise a service makes: an HTTP API, an event stream, a data shape.

## Point at the file

```topo
container orders "Orders service" {
  provides api orders-api { openapi "./orders.yaml" }
  provides events order-events { asyncapi "./events.yaml" }
}
```

Topologue reads the files and lists the operations, channels and schemas. An arrow aimed at `orders-api."POST /orders"` is checked against the file, so a typo is an error, not a surprise.

## Describe small data shapes in place

```topo
schema Order "A customer's order" {
  id: uuid required
  total: decimal required
  placed: datetime
}
```

Types include `string`, `integer`, `number`, `decimal`, `boolean`, `date`, `datetime`, `uuid`, `object`, another schema's name, and `T[]` for lists.

## What you can see

- **API reference:** operations grouped like a Swagger page, with a drill-down into each.
- **API catalogue and event catalogue:** every API and event, who provides it, who consumes it.
- **Data model:** your schemas, drawn as boxes with fields and links.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: data model</b></div>
  <img src="../../assets/diagrams/retail-data-model.svg" alt="A data model with schemas and their relationships.">
  <figcaption>The data model view.</figcaption>
</figure>

!!! honest "Reading only"
    Topologue reads OpenAPI, AsyncAPI and JSON Schema. It does not yet write changes back to those files. The limits of what is drawn (for example `oneOf`, Avro and Protobuf) are listed in the [user guide](../user-guide.md#look-at-your-data-and-your-events).
