---
title: Rules and decisions
description: Write your architecture rules and decisions down where they can be checked.
---

# Rules and decisions

## Rules

A rule says something that must be true of your architecture.

```topo
rule datastores-stay-in-domain "Datastores are only used inside their own domain" {
  deny relationship where target.kind == datastore and source.domain != target.domain
  severity error
}
```

In the browser editor, broken rules show up under **Problems**, with the file and line. Rules can look at kind, owner, domain, lifecycle, tags, technology and more.

> **Export doesn't run your rules**
>
> `topo export` does not run your own rules. `topo check` does, and exits 1 when one fails, so a pipeline can stop on it. The editor shows the same results.

## Decisions

Keep decision records as ordinary markdown files, with a short header:

```markdown
---
status: accepted
date: 2024-06-30
deciders: ["@arun"]
---
# The platform team owns identity

## Decision
One authentication service, owned by Technology, serves every channel.
```

Then tell Topologue what each decision affects:

```topo
decision "./docs/adr/0001-kafka-for-payment-events.md" {
  affects [payments.faster-service, payments.faster-service.payment-events]
}
```

The **Decisions** view draws a box for each decision with its title, status, date, deciders and a summary, joined to each element it affects.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>acme-retail: decisions</b></div>
  <img src="../../assets/diagrams/retail-decisions.svg" alt="Decision records joined to the elements they affect.">
  <figcaption>Decisions sit next to the things they changed.</figcaption>
</figure>
