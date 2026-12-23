---
title: Views
description: Choose what to draw, from the whole landscape to a single flow.
---

# Views

A view is one diagram. Topologue draws these kinds:

| Kind | Answers | Needs a `scope` |
| --- | --- | --- |
| `landscape` | What is everything we have? | No |
| `context` | Who uses this system, and what does it use? | Yes |
| `container` | What is this system made of? | Yes |
| `component` | What is this container made of? | Yes |
| `dynamic` | What happens, step by step? (a flow) | Yes |
| `deployment` | Where does it run? | No |
| `neighbourhood` | What is around this box, a few steps out? | Yes |

There are also catalogues and reference views for APIs, events, data, decisions and rules. See [APIs and events](../guides/apis-and-events.md) and [Governance](governance.md).

Two more pictures are drawn for the whole workspace when it has something to say: **Security** (who can reach what, over what, and what is wrong) and **Infrastructure** (what runs where, what runs once, what is not placed). You do not write a `view` for them. See [Check security, runtime and supply chain](../guides/security-and-supply-chain.md).

A third, **Compliance**, says for every system, team and organisation whether it is red, amber or green, and why, from your rules and the data in the workspace. See [See what is red, amber and green](../guides/compliance.md).

## Follow the connections around one box

A `neighbourhood` view starts at one box and follows its connections outwards, a few steps in each direction. Use it to answer "what breaks if this goes down?" or "what does this depend on?".

```topo
view around-api "Around the api" {
  type neighbourhood
  scope shop.api
  direction both
  hops 2
  follow [uses, depends-on]
}
```

`direction` is `uses`, `used-by` or `both`. `hops` is a number from 1, or `all`. `follow` lists the kinds of connection to follow: `uses`, `depends-on`, `part-of`, `owned-by` and `runs-on`. Left out, it follows `uses` and `depends-on`, so the picture shows what talks to what. [Kinds of connection](../dsl.md) says how to write them. You do not have to write this by hand: select a box in the browser, open **Follow the connections** in the side panel, choose, and press **Add this as a diagram**.

In the interactive page you do not have to write the view first. **Follow the connections** in the details has **Draw it on the picture**, which draws the same thing around the box you have chosen, on the spot and without saving it. Press **Add this as a diagram** there when you want to keep it.

## You get views for free

If you define none, Topologue draws a landscape, two views for each system (from outside and from inside), and one view for each flow and each deployment.

## Write your own

```topo
view shop-inside "Inside the shop" {
  type container
  scope shop
}
```

> **Your views replace the automatic ones**
>
> Once you define a view, your views replace the automatic landscape and system views. Flows and deployments are still drawn. Add every view you want to keep.

## Drill down

In the interactive page and the editor, click a box to see what connects to it. Click a boundary's title bar to see what it holds. Press **Zoom to it** to fill the view with your selection. Boxes that have an inside can be opened into a deeper level: a small ▾ badge marks them. Click the box, then press **Go down** in the side panel (or double-click it, or press Alt+Down). **Go up** (Alt+Up or Backspace) takes you back out, and the trail above the diagram and the browser Back button take you back to where you were.

To see your own architecture layers, add `layer experience`, `layer logic`, `layer data` and so on to your elements. The **Architecture layers** view draws a band for each layer, top to bottom, and selecting a box lights everything above and below it.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: landscape</b></div>
  <img src="../../assets/diagrams/retail-flow.svg" alt="A flow drawn as numbered steps between the web app, orders service and database.">
  <figcaption>A flow view: the steps happen in order.</figcaption>
</figure>

## Lines stay tidy

Lines run at right angles in the gaps between columns. They never go through a box and never run along another line. Where two lines must meet, they can still cross.

## Export one view

```sh
topo export my-shop --view checkout-flow --format svg --out out
```

Automatic views are named `landscape`, `context-shop`, `container-shop`, and after each flow, such as `checkout-flow`.
