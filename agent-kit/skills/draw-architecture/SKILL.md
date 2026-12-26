---
name: draw-architecture
description: Describe a software system in a Topologue .topo file and export diagrams from it. Use when asked to draw, document, update or explain an architecture, a system landscape, a container view, a data flow or who owns what.
---

# Draw architecture with Topologue

Turn what you know about a system into a `.topo` workspace, then export pictures. You write text. Topologue draws.

## 0. Match the program

The language and the commands change between versions. Read them from the program you will run, not from a copy.

```sh
topo --version
topo language
```

Use `topo`. If it is not on the PATH, say so and stop: do not install it and do not try another way to run it. Tell the person how to install it themselves: `brew install gautampachnanda101/tap/topo` (macOS and Linux), `scoop install topo` on Windows (after `scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket`), or `npm install --global @gpachnanda/topologue`. However it was installed, the command is the same. If this skill is older or newer than the program, `topo agent check` says so, and `topo agent install` brings the skills up to date.

## How deep to go

Ask the person, or take what they said. If they said nothing, use **standard**.

| Depth | Writes | Exports | Use when |
| --- | --- | --- | --- |
| quick | The people, the systems and the connections between them | One landscape picture | They want to see the idea |
| standard | Quick, plus containers, data stores, external systems, owners and the views the question needs | The views for the question, as SVG | Most requests |
| thorough | Standard, plus rules, protocols, the data and compliance sections where the evidence is there | Every view, in each format they use, with `topo check --against` | They will publish or review the result |

Say which depth you used in the report, and what the next depth would add.

## 1. Gather the facts

Collect, from the code, specs and the user, in this order:

1. **Who uses it:** people and outside systems.
2. **What it is made of:** systems, and inside them the containers (services, websites, datastores).
3. **How the parts talk:** who calls whom, and what happens.
4. **Who owns it:** the team for each system.

Write down anything you are unsure of and ask. Do not guess a technology or a connection.

## 2. Write the workspace

If you are starting from an existing codebase, run the **scan-repository** skill first and come back here with its list.

Start from this and change it. It loads with no problems.

```topo
workspace my-shop "My shop"

team shop-team "Shop team" {
  lead "@sam"
}

person customer "Customer" "Someone who buys things"

system shop "Online shop" "Sells things to customers" {
  owner shop-team

  website web "Website" {
    technology "React"
  }
  container api "Shop API" {
    technology "Node.js"
  }
  datastore db "Shop database" {
    technology "PostgreSQL"
  }
}

external payments "Payment provider" "Takes card payments"

customer -> shop.web "browses and buys"
shop.web -> shop.api "calls" {
  protocol https
}
shop.api -> shop.db "reads and writes"
shop.api -> payments "takes payment" {
  protocol https
}
```

Rules of the language that matter most:

- An element is `kind id "Title" "Description" { … }`. The description and the block are optional.
- A child is reached through its parent: `shop.api`, not `api`.
- A connection is `source -> target "label"`. `~>` means asynchronous.
- A `flow` lists a numbered scenario, one line per step.
- `owner`, `lifecycle`, `tags` and `technology` go inside the element's block.

For everything else, read `docs/dsl.md`, or open the example for your reader in `examples/`.

## 3. Choose what to draw

Topologue draws a landscape, a context and a container view for each system, a view for each `flow`, and, when you describe them, catalogues for data, APIs, events, rules, decisions and teams. Add only what you can fill in. An empty view is worse than none.

| The reader wants | Describe | Look at |
| --- | --- | --- |
| The big picture | people, systems, external systems | the landscape view |
| How a system is built | containers and datastores | the container view |
| One scenario | a `flow` | its dynamic view |
| Who owns what | `team`, `owner` | `examples/team-ownership` |
| Where it runs | a `deployment` | `examples/cloud-estate` |

## 4. Check, then export

```sh
topo check my-shop
topo export my-shop --format svg --out diagrams
topo formats
```

- `check` must print no errors. Read each warning.
- `export` writes one folder per format. `formats` says what to do with the files of each one.

## 5. Go further when the evidence is there

Add each of these only when you have the facts. Each one is checked by `topo check`.

**Contracts.** Point a container at its OpenAPI or AsyncAPI file, and Topologue draws the API reference, the data model and the event catalogue. The path is relative to the `.topo` file. Check that the file exists first.

```text
container orders "Orders service" {
  provides api orders-api "Orders API" {
    openapi "../specs/orders.openapi.yaml"
  }
  provides events order-events "Order events" {
    asyncapi "../specs/order-events.asyncapi.yaml"
  }
}
```

**Rules.** Write down what must never happen. A rule that the design breaks shows up as a warning, so add one only when the team agrees with it.

```topo
workspace rules-demo "Rules"

system shop "Shop" {
  lifecycle production
  owner shop-team
  container web "Web"
  datastore db "Database"
}

team shop-team "Shop team"

rule production-needs-owner "Production software must have an owner" {
  require element when lifecycle == production where owner exists
  severity error
}
```

**Decisions.** Link an architecture decision record to what it affects.

```text
decision "../docs/adr/0004-use-kafka-for-order-events.md" {
  affects [shop.orders]
}
```

**Where it runs.** A `deployment` places containers on regions, zones, clusters and nodes, with replicas and sizes. See `examples/cloud-estate`.

**Several teams.** Tag each `team` with `stream-aligned`, `platform`, `enabling` or `complicated-subsystem`, and write a relationship between teams to draw how they work together. See `examples/team-ownership`.

**Big workspaces.** Split by system into `systems/*.topo` and import them from `workspace.topo`. See `examples/acme-retail`.

## 6. Change a workspace that already exists

1. Read every `.topo` file first. Search for the id before you add an element.
2. Change the fewest lines you can. Do not reformat files you did not need to touch.
3. Keep ids. If you must rename one, search for every line that uses it.
4. Run `topo check` before and after. If it already fails, say so and do not hide it.

If the repository is not described yet, use the **scan-repository** skill first.

## 7. Report

Tell the user what you drew and where the files are. List what you left out and what you are unsure of, so they can correct it.
