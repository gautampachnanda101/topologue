---
title: How Topologue thinks
description: The few ideas behind everything Topologue draws.
---

# How Topologue thinks

Topologue has one idea: write down what is true once, then draw it as many ways as you need. This page explains the pieces so that everything else makes sense.

## A workspace is a folder of text

A workspace is a folder with a `workspace.topo` file in it. You can split it across more files. Everything is plain text, so it lives in git, shows up in pull requests, and merges like code.

## Everything is an element

A person, a system, a container, a database, a team, an API, a decision: each is an **element** with a short name, a title, and maybe a description. Elements can sit inside other elements. A `system` holds `container`s, and a container holds `component`s.

```topo
system shop "Shop" {
  container orders "Orders service" {
    technology "Go"
  }
}
```

You refer to something by its dotted path, such as `shop.orders`.

## Arrows are relationships

`->` means "calls or uses". `~>` means "publishes, subscribes or emits", an asynchronous link.

```topo
shop.web -> shop.orders "sends the basket"
```

## Views are just questions

A **view** is one diagram: "show me the shop from outside", "show me where it runs". Topologue makes a sensible set for you. You can write your own. [More on views](views.md).

## One model, many outputs

Topologue reads your files into one model. Every export, from the interactive page to PlantUML, is drawn from that same model. That is why they agree with each other, and why the same files always give the same bytes.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>starter: container view</b></div>
  <img src="../../assets/diagrams/starter-containers.svg" alt="A small container diagram drawn from the starter example.">
  <figcaption>The starter example, drawn from a handful of lines.</figcaption>
</figure>

## Your files are untrusted input

Names and descriptions can contain anything. Topologue escapes them in every output format, so a stray `<` or quote cannot break a page or a document.

## Where next

- [Views](views.md)
- [Ownership](ownership.md)
- [The full language reference](../dsl.md)
