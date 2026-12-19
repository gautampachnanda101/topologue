---
title: Ownership
description: Say which team owns what, and let Topologue tell you when nothing does.
---

# Ownership

Every box should have someone you can ask. Topologue makes that part of the model.

## Describe your organisation

```topo
org acme "Acme" {
  pod checkout "Checkout team"
}
```

Organisations contain domains and pods (teams). Name them the way your company does.

## Give each system an owner

```topo
system shop "Shop" {
  owner acme.checkout
}
```

Parts inside the system inherit the owner. You only repeat it when a part belongs to someone else.

## What you see

- Owners show in the inspector and in the catalogues.
- A box with no owner raises a `missing-owner` warning.
- An owner that is not a team is refused, with a message that says so.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>banking: the landscape of a whole bank</b></div>
  <img src="../../assets/diagrams/bank-landscape.svg" alt="The landscape of a bank with five organisations.">
  <figcaption>The banking example has five organisations, eleven domains and twenty-one teams.</figcaption>
</figure>

!!! honest "Visibility rules"
    The language describes `visibility` (public, partner, internal, private) and Topologue reports a `visibility-violation` when a relationship breaks it. Read [the language reference](../dsl.md#52-visibility-across-organisations) for the exact meaning.
