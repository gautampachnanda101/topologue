---
title: For ML and AI engineers
description: Draw the assistant, its models and the data they depend on in one place.
---

# For ML and AI engineers

You run models, retrieval and agents, and the training side behind them. You want one picture of how a question becomes an answer.

## What you get

- **Serving and training side by side.** An agent, a retriever, an embedding service, a vector index and an output checker call a hosted model. Beside them sit the pipeline, feature store, model registry, notebooks and monitoring.
- **A flow for one question.** Steps in order, from the question to the answer, drawn as a sequence.
- **Diagram-as-code outputs.** Send the same model to Mermaid, PlantUML or D2 for the tools you already use.

## Try it

```sh
topo serve examples/ai-platform
```

Follow the question flow from start to end, then add a second model call and see how the picture changes.

> **What it doesn't do**
>
> Topologue draws your system. It doesn't run, test or score models.

See also: [Choose an export format](../guides/exports.md)
