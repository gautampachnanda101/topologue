---
title: Draw your cloud
description: Show AWS, Azure and Google Cloud services, regions and clusters.
---

# Draw your cloud

## Name the service

Add `icon` to any element and name the service the way the cloud does:

```topo
container flows "Order workflow" {
  icon aws:step-functions
}
datastore ledger "Ledger" {
  icon azure:cosmos-db
}
datastore warehouse "Warehouse" {
  icon gcp:bigquery
}
```

Spaces, dashes and capitals do not matter. Topologue knows 1,902 service names, drawn as 1,661 different icons, across AWS, Azure and Google Cloud, and also Oracle, IBM, Alibaba, Tencent, Huawei, Cloudflare, DigitalOcean, Akamai (Linode), Hetzner, OVH, Scaleway, Heroku, Vultr, Kubernetes, OpenShift, VMware, Snowflake and Databricks. It draws each as the kind of thing it is: a workflow, a document database, a data warehouse, a function. A small mark in the lower right says what the service does, and a small badge in the upper right says whose it is, so two databases from two clouds, or two queues from one, do not look alike. A name it does not know still gets a sensible shape, picked from the words in the name, or a cloud if nothing fits.

Run `npm run topo -- icons` to list every shape.

## Show where it runs

Wrap services in a `deployment` with `provider`, `region` and `cluster`. See [Where it runs](../concepts/deployment.md).

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>cloud-estate: services by name</b></div>
  <img src="../../assets/diagrams/cloud-services.svg" alt="Services from three clouds drawn with their own shapes.">
  <figcaption>The cloud-estate example mixes three providers in one picture.</figcaption>
</figure>

## Use your own icons

The built-in shapes are Topologue's own drawings, not the vendors' logos. If you have the official icon sets and are allowed to use them, put them in a folder:

```text
icons/
  aws/step-functions.svg
  azure/cosmos-db.svg
  gcp/bigquery.svg
```

Then tell the workspace where to find them:

```topo
workspace estate "Cloud estate" {
  icons "./icons"
}
```

Any element with `icon aws:step-functions` now shows your file. Files that are too big (over 64 KB), not SVG, or unsafe are skipped with a warning.

!!! honest "Where your icons show"
    Your own icons appear in SVG and the interactive HTML page. PNG and PDF still draw Topologue's built-in shape. Topologue does not bundle any vendor artwork, and a provider that is not in the list above still needs your own icon folder.
