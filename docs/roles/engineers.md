---
title: For engineers
description: Describe the system you run, and see how it is deployed and how it talks.
---

# For engineers

You want to know what runs where, who calls whom, and what breaks if you change something. You also do not want another diagram that nobody updates.

## What you get

- **Deployments you can read.** Regions, zones, clusters and nodes are nested boundaries. Each box says what it is (container, function, load balancer) and how it scales. [Deployment](../concepts/deployment.md).
- **Every cloud service by name.** Write `icon aws:lambda`, `icon azure:cosmos-db` or `icon gcp:bigquery` and get the right shape. [Cloud guide](../guides/cloud.md).
- **Flows.** Steps in order, drawn as a sequence. Good for incident write-ups.
- **Events and APIs next to the systems.** Point a service at its OpenAPI or AsyncAPI file and see operations and channels. [APIs and events](../guides/apis-and-events.md).
- **Diagram-as-code outputs.** Mermaid, PlantUML, D2, Graphviz and more, so the same model feeds the tools you already use. [Exports](../guides/exports.md).

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>cloud-estate: production</b></div>
  <img src="../../assets/diagrams/cloud-production.svg" alt="A production cloud deployment with provider, region and cluster boundaries and named services.">
  <figcaption>A cloud estate with the provider, region and scaling shown on the boxes.</figcaption>
</figure>

## Fit it into your day

- Keep the `.topo` files in the same repository as the code. Review them in pull requests like any other file.
- Exports are deterministic: the same files always give the same bytes, so diffs show real changes.
- `make qa` draws every example and fails if a line runs through a box.

```sh
npm run topo -- export my-shop --format mermaid,svg --out out
```

!!! honest "Not in a pipeline yet"
    There is no `topo check` command yet, so you cannot fail a build on a broken rule. Exports still fail if the description does not resolve, for example when an arrow points at a name that does not exist.
