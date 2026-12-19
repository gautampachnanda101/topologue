---
title: Where it runs
description: Show regions, clusters, the cloud provider, what each box is and how it scales.
---

# Where it runs

A `deployment` places your software on the machines that run it.

```topo
deployment production "Production" {
  provider aws
  region eu-west-2 {
    cluster main "Main cluster" {
      run shop.web replicas=2 scaling="2-6 on requests" size="m5.medium"
      run shop.orders replicas=3 scaling="3-12 on cpu" size="m5.large"
    }
  }
}
```

## What is drawn

- Each region, zone, cluster and node is a **dashed boundary**, nested the way you wrote it.
- `provider` appears in the outer boundary's title, such as **AWS · eu-west-2 · region**. The nearest `provider` wins, so one region can be on a different cloud.
- Each box says what it is when its name does not: **container · function**.
- `replicas`, `scaling` and `size` show under the box, such as **container · ×3 · 3-12 on cpu · m5.large**. `scaling` and `size` are free text. Topologue shows them and does not check them.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: deployment</b></div>
  <img src="../../assets/diagrams/retail-deployment.svg" alt="A deployment with a region and cluster drawn as dashed boundaries.">
  <figcaption>Click a boundary's title bar in the editor to light up everything inside it.</figcaption>
</figure>

## Try it

The [cloud-estate example](https://github.com/gautampachnanda101/topologue/tree/main/examples/cloud-estate) deploys one system across AWS, Azure and Google Cloud. See the [cloud guide](../guides/cloud.md).
