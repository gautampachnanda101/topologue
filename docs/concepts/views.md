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

There are also catalogues and reference views for APIs, events, data, decisions and rules. See [APIs and events](../guides/apis-and-events.md) and [Governance](governance.md).

## You get views for free

If you define none, Topologue draws a landscape, two views for each system (from outside and from inside), and one view for each flow and each deployment.

## Write your own

```topo
view shop-inside "Inside the shop" {
  type container
  scope shop
}
```

!!! warning "Your views replace the automatic ones"
    Once you define a view, your views replace the automatic landscape and system views. Flows and deployments are still drawn. Add every view you want to keep.

## Drill down

In the interactive page and the editor, click a box to see what connects to it. Click a boundary's title bar to see what it holds. Press **Zoom to it** to fill the view with your selection. Boxes that have an inside can be opened into a deeper level: a small ▾ badge marks them. Click the box, then press **Go down** in the side panel (or double-click it, or press Alt+Down). **Go up** (Alt+Up or Backspace) takes you back out, and the trail above the diagram and the browser Back button take you back to where you were.

To see your own architecture layers, add `layer experience`, `layer logic`, `layer data` and so on to your elements. The **Architecture layers** view draws a band for each layer, top to bottom, and selecting a box lights everything above and below it.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: landscape</b></div>
  <img src="../../assets/diagrams/retail-flow.svg" alt="A flow drawn as numbered steps between the web app, orders service and database.">
  <figcaption>A flow view: the steps happen in order.</figcaption>
</figure>

## Lines stay tidy

Lines run at right angles in the gaps between columns. They never go through a box and never run along another line. Where two lines must meet, they can still cross. `make qa` checks this for every example.

## Export one view

```sh
npm run topo -- export my-shop --view checkout-flow --format svg --out out
```

Automatic views are named `landscape`, `context-shop`, `container-shop`, and after each flow, such as `checkout-flow`.
