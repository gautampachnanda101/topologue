---
title: Draw UML, ER and flowcharts
description: Use the outlines of UML, entity-relationship, flowchart and BPMN diagrams for your boxes.
---

# Draw UML, ER and flowcharts

Most boxes are rectangles with a small icon in the corner. When your diagram follows a notation, you can ask for that notation's outline instead. One line does it:

```topo
container order "Place an order" {
  shape uml-usecase
}
```

The box becomes an ellipse. There are 49 outlines, in five groups, and they work in the interactive page, SVG, PNG and PDF.

## A use case diagram

An actor is a stick figure and a use case is an ellipse.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>icon-gallery: use cases</b></div>
  <img src="../../assets/diagrams/notation-usecase.svg" alt="A use case diagram: two actors drawn as stick figures and four use cases drawn as ellipses, joined by labelled arrows.">
  <figcaption>`uml-actor` and `uml-usecase`.</figcaption>
</figure>

## An entity-relationship diagram

Entities are rectangles, a weak entity has a double border, a relationship is a diamond and an attribute is an ellipse. A key attribute is underlined.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>icon-gallery: entities</b></div>
  <img src="../../assets/diagrams/notation-er.svg" alt="An entity-relationship diagram with entities, a diamond relationship and ellipse attributes.">
  <figcaption>`erd-entity`, `erd-weak-entity`, `erd-relationship`, `erd-attribute` and `erd-key-attribute`.</figcaption>
</figure>

## A flowchart

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>icon-gallery: checkout flowchart</b></div>
  <img src="../../assets/diagrams/notation-flowchart.svg" alt="A flowchart with rounded start and end boxes, a process box, a diamond decision and a predefined process.">
  <figcaption>`flow-terminator`, `flow-process`, `flow-decision`, `flow-predefined` and `flow-data`.</figcaption>
</figure>

## Every outline

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>icon-gallery: every notation shape</b></div>
  <img src="../../assets/diagrams/notation-shapes.svg" alt="One box for each of the 49 notation shapes.">
  <figcaption>One box for each of the 49 shapes.</figcaption>
</figure>

The full list, by group, is in the [user guide](../user-guide.md#draw-uml-entity-relationship-flowchart-and-bpmn-shapes) and the [language reference](../dsl.md).

## Good to know

- A class, a table and a plain rectangle list their details and rows inside the box. A diamond, a circle or a stick figure has room for a name only.
- Connectors meet the edge of the box, so they stop a little short of a diamond or an ellipse.
- A typo such as `uml-usecas` gets a warning that suggests the right name.
