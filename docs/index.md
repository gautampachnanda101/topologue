---
title: Topologue
description: Describe your software once in plain text, and draw it everywhere.
hide:
  - navigation
  - toc
---

<div class="topo-hero" markdown>
<p class="topo-eyebrow">Architecture as text</p>

# Describe it once. *Draw it everywhere.*

<p class="topo-lede">Write a short text file about your software: who builds it, what it is made of, how it talks, where it runs. Topologue turns that into diagrams, documents and a browser editor. When the software changes, you change one line and every picture catches up.</p>

<div class="topo-actions" markdown>
[Draw your first diagram](start/install.md){ .md-button .md-button--primary }
[See what it draws](examples.md){ .md-button }
</div>

<div class="topo-install"><span>$ </span>make setup &amp;&amp; npm run topo -- serve examples/acme-retail</div>
</div>

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>topo export examples/acme-retail: Shop, container view</b></div>
  <img src="assets/diagrams/retail-containers.svg" alt="A container diagram of an online shop: a customer, a web app, an orders service with its database, a notification service, and two other systems, joined by labelled arrows.">
  <figcaption>This picture was not drawn by hand. Topologue drew it from a few short text files, and it will draw it again, byte for byte, every time you ask.</figcaption>
</figure>

<div class="topo-numbers" markdown="0">
  <div><strong>35</strong><span>formats from one description: SVG, PDF, Word, Mermaid, PlantUML, D2, Structurizr and more</span></div>
  <div><strong>106</strong><span>shapes, and 1,661 different cloud service icons, from AWS to Cloudflare</span></div>
  <div><strong>0</strong><span>servers, accounts or network calls needed to draw</span></div>
  <div><strong>21</strong><span>complete example workspaces, for every role, from a shop to a whole bank</span></div>
</div>

## Why people use it

<div class="grid cards" markdown>

-   :material-file-document-edit-outline:{ .lg .middle } **Your diagrams stop going stale**

    ---

    The description lives next to your code and goes through code review like anything else. The pictures are made from it, so they cannot drift away from the truth.

-   :material-account-group-outline:{ .lg .middle } **One model, many viewpoints**

    ---

    Draw the big picture for executives, the containers for engineers, the deployment for operations, and the data for analysts. They all come from the same description, so they always agree.

-   :material-cloud-outline:{ .lg .middle } **Cloud, APIs and events included**

    ---

    Name an AWS, Azure or Google Cloud service and it is drawn as the right kind of thing. Point at an OpenAPI or AsyncAPI file and you get an API reference, an event catalogue and a data model.

-   :material-shield-check-outline:{ .lg .middle } **Rules and decisions you can see**

    ---

    Write down what must never happen, such as "no service reads another team's database". Topologue checks it and draws the breaches. Link decisions to the things they affect.

-   :material-cursor-default-click-outline:{ .lg .middle } **An editor in your browser**

    ---

    Click a box, see its details, change it, check the exact lines that will change, and save. It runs on your own computer and your files stay yours.

-   :material-export-variant:{ .lg .middle } **Plays well with everything else**

    ---

    Export to Mermaid, PlantUML, Excalidraw, Structurizr, LikeC4, Backstage and Confluence. Use Topologue as the source and keep the tools your team already likes.

</div>

## Start from who you are

<div class="grid cards" markdown>

-   **I design systems** :material-sitemap-outline:

    I need the big picture to be right, and to stay right.

    [:octicons-arrow-right-24: For architects](roles/architects.md)

-   **I run and build services** :material-server-network-outline:

    I want diagrams I can trust, and checks in my pipeline.

    [:octicons-arrow-right-24: For engineers](roles/engineers.md)

-   **I write the code** :material-code-braces:

    I want to see how my service fits, without leaving my editor.

    [:octicons-arrow-right-24: For developers](roles/developers.md)

</div>

## A taste of the language

This is a complete workspace. It has a person, a system with two parts, and a picture of how they talk.

```topo
workspace my-shop "My Shop" {
}

org acme "Acme" {
  pod checkout "Checkout team"
}

person customer "Customer" "Someone who buys things"

system shop "Shop" {
  owner acme.checkout

  website web "Web app" {
    technology "Next.js"
  }
  container orders "Orders service" {
    technology "Go"
  }
  datastore db "Orders database" {
    technology "PostgreSQL"
  }
}

customer -> shop.web "places an order"
shop.web -> shop.orders "sends the basket"
shop.orders -> shop.db "saves the order"
```

That is all it takes. Run `topo export` and you get a landscape view, a container view, and a file for every tool listed on the [formats page](reference/formats.md).

!!! honest "We are early, and we will tell you where"
    Topologue is a young project. The language, the drawings, the exports and the browser editor all work today. Editing OpenAPI and AsyncAPI files from the diagram, comparing two versions of a model, and an AI assistant interface are planned and **not built yet**. The page called [what is built and what is planned](reference/status.md) is kept honest, line by line.
