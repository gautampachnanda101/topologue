---
title: See what is red, amber and green
description: A board of every system, team and organisation, with the reason for each one that is not green.
---

# See what is red, amber and green

The **Compliance** view tells you, for every system, and for every team, pod and organisation that owns systems, whether it is red, amber or green, and why. You write nothing for it. It reads the rules, the tags and the owners that are already in the workspace.

```sh
topo export examples/compliance-status --format svg --out pictures
topo serve examples/compliance-status
```

In the editor it is under **Views**, with the other catalogues. In the picture, the top band is the roll-up for each organisation and each pod or team. Under it is one band of systems, headed by the count (for example "Systems: 1 red · 1 amber · 1 green"), with a column for each status, worst on the left: red, amber, green, not checked. A tile for each system says who owns it and, for every red and amber, why. Every tile says RED, AMBER, GREEN or NOT CHECKED in words, so colour is never the only signal. Each status also has an icon of its own shape: an octagon with a cross for red, a triangle for amber, a ring with a tick for green and a ring with a dash for not checked. A bank marks an organisation and a group of people marks a pod or team.

## Drill down

In the editor, choose a tile to open its panel:

- **Why it is red or amber:** each reason is a link that opens the part it is on.
- **Data that counts toward this rating:** every part that a bill of materials or a cryptographic bill described, with what it said (a licence, a vulnerability, a quantum-safe or weak algorithm), including the parts that are fine. Each one opens the part, and says which imported bill it came from, for example `(from crypto)`. An organisation, pod or team has the same list for all the systems it owns, up to a hundred lines and then "… and N more".
- **Rules it breaks:** each one opens the rule.
- **Owner**, and **what was checked**: how many rules, and how many elements in the system.
- On an organisation, pod or team: **the systems it owns, worst first**. Each one opens its own tile.

## What each colour means

| Status | When |
|---|---|
| **Red** | A rule with severity `error` is broken by the system or by a part inside it. Or a part is tagged `weak-crypto`, or has a high or critical vulnerability (the tags that `topo import` writes from a bill of materials). |
| **Amber** | A rule with severity `warning` is broken. Or a part has a medium or low vulnerability. Or the system has no owner. |
| **Green** | Something was checked, and nothing is wrong. |
| **Not checked** | The workspace has no rule, and the system holds no data that says anything. It is never shown as green: a system nobody has looked at is not a system that passed. |

The worst status of the parts is the status of the whole, so one red part makes its system red. A pod, a team or an organisation is as bad as the worst system it owns or holds, and its tile lists the reasons. A rule with severity `info` changes nothing. The date is never read, so the same workspace always gives the same picture.

## Make a system red or amber with a rule

```topo
rule no-end-of-life "Software must not be past its end of life" {
  deny element where tags contains end-of-life
  severity warning
}
```

A system with a part tagged `end-of-life` is now amber, and says `breaks rule no-end-of-life`. Change `severity warning` to `severity error` and it is red. `topo check` reports the same rule with the same severity: the picture explains the results that exist, and adds no new ones.

## Where else it appears

- **Markdown, Confluence, Notion and Word:** a table of name, kind, status and reason under the picture, and a second table of the linked data behind each rating.
- **Backstage:** each System and Group gets the annotations `topologue.dev/compliance` (`red`, `amber`, `green` or `not-checked`) and, when it is not green, `topologue.dev/compliance-why`.
- **SVG, PNG, PDF and HTML:** the board, drawn like the other catalogues.

## What it does not do

- It does not read controls from a framework such as PCI DSS or SOC 2. It reads your rules.
- You cannot write a status by hand. If you want a system to be green, fix what makes it red or amber, or change the rule.
- It does not know that a certificate is about to expire, because it never reads the date. Write a rule over a tag if you need it.
