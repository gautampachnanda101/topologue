---
title: Examples
description: Twenty-one complete workspaces to open, read and copy, for every role.
---

# Examples

The repository has twenty-one workspaces in `examples/`. Find your role in the table, then open that workspace in the editor:

```sh
npm run topo -- serve examples/banking --port 5000
```

| If you are | Start with |
| --- | --- |
| New to Topologue | `starter` |
| An enterprise architect | `banking` |
| A software architect | `acme-retail` |
| An API or integration developer | `api-platform`, `event-driven` |
| A platform, cloud or SRE engineer | `cloud-estate`, `reference-architectures` |
| A security architect | `security-architecture` |
| A data architect or engineer | `data-platform` |
| An ML or AI engineer | `ai-platform` |
| A transformation or migration lead | `migration-roadmap` |
| An engineering manager | `team-ownership`, `federated` |
| An IoT or network engineer | `iot-edge` |
| A product manager or analyst | `product-journey` |
| Someone who wants every symbol | `element-kinds`, `icon-gallery`, `views-gallery` |

Point `topo serve` at the `examples` folder itself and the page opens the first one and has a **Workspace** menu in the header to switch. A folder that holds workspaces, but is not one itself, is treated this way.

A test loads every example, so none of them can go stale. Every picture here was drawn by Topologue from these examples.

## starter

The smallest useful workspace. Start here.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>examples/starter</b></div>
  <img src="../assets/diagrams/starter-containers.svg" alt="A diagram drawn from the starter example.">
</figure>

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/starter){ .md-button }

## acme-retail

Teams, contracts, a decision record, rules and an import.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>examples/acme-retail</b></div>
  <img src="../assets/diagrams/retail-containers.svg" alt="A diagram drawn from the acme-retail example.">
</figure>

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/acme-retail){ .md-button }

## cloud-estate

One storefront on three clouds, with services by name.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>examples/cloud-estate</b></div>
  <img src="../assets/diagrams/cloud-production.svg" alt="A diagram drawn from the cloud-estate example.">
</figure>

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/cloud-estate){ .md-button }

## event-driven

Producers, a broker, consumers and an AsyncAPI file.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>examples/event-driven</b></div>
  <img src="../assets/diagrams/events-overview.svg" alt="A diagram drawn from the event-driven example.">
</figure>

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/event-driven){ .md-button }

## banking

A whole bank: five organisations and twenty-one teams.

<figure class="topo-frame" markdown="0">
  <div class="topo-bar"><i></i><i></i><i></i><b>examples/banking</b></div>
  <img src="../assets/diagrams/bank-landscape.svg" alt="A diagram drawn from the banking example.">
</figure>

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/banking){ .md-button }

## The rest

The full table of all twenty-one, with sizes, is in the [user guide](user-guide.md#learn-from-the-examples). `element-kinds`, `views-gallery` and `icon-gallery` show every element, view and shape the language has. `icon-catalogue` draws every cloud and platform service icon, one box each. `acme-payments` and `banking-platform` are the workspaces that `acme-retail` and `banking` import, so read them to see how one workspace uses another.

## Examples by role

Each of these is a small, complete workspace for one kind of reader. They load with no problems, so they are safe to copy.

### security-architecture

For a security architect. A network edge (DDoS protection, firewall, gateway), a payments system with a key service and an encrypted card vault, an identity provider and security monitoring. Things in PCI scope are tagged, and three rules check that the card vault has an owner and that only the payments API reaches it. Try adding a call from the analyst straight to the payments API and read the warning in **Problems**.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/security-architecture){ .md-button }

### ai-platform

For an ML or AI engineer. A support assistant made of an agent, a retriever, an embedding service, a vector index and an output checker, calling a hosted model. Beside it, the training side: pipeline, feature store, model registry, notebooks and monitoring. One flow follows a question to its answer.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/ai-platform){ .md-button }

### migration-roadmap

For a transformation lead. A mainframe being replaced one product at a time. Every box has a lifecycle (`production`, `deprecated` or `experimental`), and two rules stop new, unproven software from depending on the old. Try adding a call from the statement renderer to the mainframe records.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/migration-roadmap){ .md-button }

### team-ownership

For an engineering manager. An organisation of domains and teams, each team tagged with the kind of team it is, and each system owned by one team. Two rules keep ownership clear. Team types and the ways teams work together are tags for now. Drawing them is planned and is not built yet.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/team-ownership){ .md-button }

### iot-edge

For an IoT or network engineer. Sensors and gateways on trucks, a router and an edge function at a depot, a cloud stream with a time-series store, and a deployment that shows which hardware runs what.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/iot-edge){ .md-button }

### product-journey

For a product manager or business analyst. A diner books a table. Two flows tell the journey in the customer's own words, and the systems behind each step are drawn from them.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/product-journey){ .md-button }
