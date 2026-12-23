---
title: Examples
description: Twenty-four complete workspaces to open, read and copy, for every role.
---

# Examples

The repository has twenty-seven workspaces in `examples/`. Find your role in the table, then open that workspace in the editor:

```sh
topo serve examples/banking --port 5000
```

| If you are | Start with |
| --- | --- |
| New to Topologue | `starter` |
| An enterprise architect | `banking` |
| A software architect | `acme-retail` |
| An API or integration developer | `api-platform`, `event-driven` |
| A platform, cloud or SRE engineer | `cloud-estate`, `reference-architectures` |
| A security architect | `security-architecture`, `crypto-bill` |
| A compliance or risk lead | `compliance-status` |
| A supply-chain or compliance engineer | `software-bill`, `hardware-bill`, `bills-together` |
| An SRE who wants to know what has no spare | `platform-runtime` |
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

The full table of all twenty-seven, with sizes, is in the [user guide](user-guide.md#learn-from-the-examples). `element-kinds`, `views-gallery` and `icon-gallery` show every element, view and shape the language has. `icon-catalogue` draws every cloud and platform service icon, one box each. `acme-payments` and `banking-platform` are the workspaces that `acme-retail` and `banking` import, so read them to see how one workspace uses another.

## Examples by role

Each of these is a small, complete workspace for one kind of reader. They load with no problems, so they are safe to copy.

### software-bill

For a supply-chain or compliance engineer. A software bill of materials for a Node.js service, written by `topo import` from the CycloneDX file in the folder (an SPDX file of part of it, and the same bill in XML, are there too). Two rules check the licences and vulnerabilities, a view follows everything the web framework brings in, and a second system ships it. Its **Bill of materials** picture groups the parts by licence.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/software-bill){ .md-button }

### hardware-bill

For a firmware or hardware supply-chain engineer. A hardware bill of materials for a cold-chain sensor board: a microcontroller, a radio, a probe, two firmware images with their hashes, and a library with a known vulnerability. Written by `topo import` from the CycloneDX file in the folder, with two rules and a view of what the firmware needs.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/hardware-bill){ .md-button }

### bills-together

For a release manager. Both bills in one workspace: the software bill of the orders service and the cryptographic bill of the payments gateway, each read from its own example with `import`, and a payments release that installs the gateway. One **Bill of materials** picture shows the licences and the cryptography side by side, each in its own colours, and one rule stops a release that has weak cryptography.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/bills-together){ .md-button }

### compliance-status

For a compliance or risk lead. Three systems with a pod and an organisation above them: one red because a part has a high vulnerability, one amber because a part has a medium one, one green. The **Compliance** picture is a board with the worst at the top, and every red and amber says why. [The guide](guides/compliance.md) shows rules, owners and the exports.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/compliance-status){ .md-button }

### crypto-bill

For a security architect. A cryptographic bill of materials for a payment gateway: algorithms, a data key, a certificate and TLS 1.3, tagged for quantum safety. Its **Security** tab marks what is and is not quantum safe, and a rule denies weak cryptography.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/crypto-bill){ .md-button }

### platform-runtime

For a platform or security engineer. A storefront and a shop backend with protocol and data on every connection, and a deployment on one cluster. Its **Infrastructure** tab marks what runs once and what is not placed, and its **Security** tab flags a card payment over `http` and a session store on TLS 1.0.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/platform-runtime){ .md-button }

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

For an engineering manager. An organisation of domains and teams, each team tagged with the kind of team it is, and each system owned by one team. Lines between the teams say how they work together, and the **Team topology** view draws them. Two rules keep ownership clear.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/team-ownership){ .md-button }

### iot-edge

For an IoT or network engineer. Sensors and gateways on trucks, a router and an edge function at a depot, a cloud stream with a time-series store, and a deployment that shows which hardware runs what.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/iot-edge){ .md-button }

### product-journey

For a product manager or business analyst. A diner books a table. Two flows tell the journey in the customer's own words, and the systems behind each step are drawn from them.

[Read the files](https://github.com/gautampachnanda101/topologue/tree/main/examples/product-journey){ .md-button }
