# Topo — the Topologue language

**Status:** Draft v0.1
**File extension:** `.topo`
**Canonical model:** JSON (`topo.model.json`), described by a JSON Schema shipped with the tools.

Topo is a small, generic, text-based language for authoring the *architecture around* API contracts:
- who owns what, across organisations, domains and pods;
- which systems, containers and components exist, and the contracts they provide and consume;
- how they're deployed, and how requests and events flow between them;
- which decisions shaped them, and which rules they must follow.

It is built for two jobs:

1. **Authoring.** People and AI assistants write and edit it directly. It's diffable in git and readable in a pull request.
2. **Interoperability.** It's the hub format. Every other format Topologue supports (OpenAPI, AsyncAPI, JSON Schema, Backstage catalog, Structurizr, LikeC4, Mermaid, ADRs, diagram files) maps to and from the same canonical model.

Topo **does not replace** OpenAPI, AsyncAPI or JSON Schema. Contracts stay in their standard formats and Topo references them. Small shared data types can be declared natively in Topo and compile to JSON Schema.

## 1. Design principles

- **Generic grammar, extensible vocabulary.** The grammar has five statement shapes (Section 3). Element kinds and property keys come from a *vocabulary*, so new kinds (for example `queue`, `ml-model`) are added by configuration, not by changing the parser.
- **One model, many syntaxes.** The text form and the JSON form are equivalent, and either can be generated from the other. Tools that don't want to parse Topo can read and write the JSON model.
- **Federated by design.** Large organisations never have one repository. Workspaces import other workspaces with pinned versions, and references cross workspace boundaries through aliases.
- **Ownership is mandatory, at scale.** Every element resolves to an owning pod or team, directly or by inheritance, and therefore to a domain and an organisation.
- **Format-preserving edits.** The tools edit Topo with minimal text patches that keep comments and formatting (the same rule as for specs).
- **Readable diffs.** One statement per line, stable ordering, and a canonical formatter (`topo fmt`).

## 2. Example

```topo
// workspace.topo: the root of a workspace
workspace acme-retail "Acme Retail architecture" {
  version "2026.11"
  uuid "3f2b8c1e-5d4a-4e6b-9c7d-1a2b3c4d5e6f"   // an id that never changes; topo uuid writes it
  import "./org.topo"
  import "./systems/*.topo"
  import payments from "../acme-payments"          // another workspace (local path)
  // import payments from "git+https://git.example.com/acme-pay/architecture@v2.3.0"
}
```

```topo
// org.topo: organisation structure
enterprise acme "Acme Group" {
  org retail "Acme Retail" {
    domain commerce "Commerce" {
      pod checkout "Checkout pod" {
        lead "@alice"
        members ["@alice", "@bob", "@chen"]
        channel "#checkout"
      }
      pod catalogue "Catalogue pod"
    }
    domain engagement "Customer engagement" {
      pod messaging "Messaging pod"
    }
  }
}
```

```topo
// systems/shop.topo
person customer "Customer" "Buys things online"

system shop "Shop" {
  owner acme.retail.commerce.checkout
  lifecycle production
  tags [customer-facing, pci]

  container web "Web app" {
    technology "Next.js"
  }

  container orders "Orders service" {
    technology "Go"
    provides api orders-api "Orders API" {
      openapi "../specs/orders.openapi.yaml"
      visibility internal
    }
    provides events order-events "Order events" {
      asyncapi "../specs/order-events.asyncapi.yaml"
      visibility partner
    }
    component pricing "Pricing engine"
  }

  container notifications "Notification service" {
    owner acme.retail.engagement.messaging
  }

  datastore orders-db "Orders DB" {
    technology "PostgreSQL"
  }
}

customer -> shop.web "places orders" { protocol https }
shop.web -> shop.orders.orders-api "creates orders" { criticality high }
shop.orders -> shop.orders-db "reads and writes"
shop.notifications ~> shop.orders.order-events "sends confirmations"
shop.orders -> payments.ledger.payments-api "authorises payments" {
  agreement "PAY-SLA-7"
}

schema Money "An amount in a currency" {
  amount: decimal required
  currency: string required pattern="^[A-Z]{3}$"
}

deployment production "Production" {
  region eu-west-2 {
    cluster main "EKS main" {
      run shop.web replicas=2
      run shop.orders replicas=3
    }
    database rds-orders "RDS" {
      run shop.orders-db
    }
  }
}

flow order-placed "Order placed" {
  customer -> shop.web "submits the basket"
  shop.web -> shop.orders.orders-api "POST /orders"
  shop.orders -> payments.ledger.payments-api "authorise"
  shop.orders ~> shop.orders.order-events "order.created"
  shop.notifications ~> shop.orders.order-events "consumes order.created"
}

decision "../docs/adr/0004-use-kafka-for-order-events.md" {
  affects [shop.orders, shop.orders.order-events]
}

rule datastores-stay-in-domain "Datastores are only used inside their own domain" {
  deny relationship where target.kind == datastore and source.domain != target.domain
  severity error
}

view shop-containers "Shop: containers" {
  type container
  scope shop
  preset event-driven   // recorded, not applied yet (FR-30)
}
```

## 3. Grammar

### 3.1 Lexical

- **Comments:** `// to end of line` and `/* block */`. They're preserved by the formatter and by edits.
- **Identifiers:** `[A-Za-z_][A-Za-z0-9_-]*`. Hyphens are allowed (`orders-api`).
- **References:** identifiers joined by `.` (`shop.orders.orders-api`).
- **Strings:** `"…"` with `\"`, `\\`, `\n` escapes.
- **Numbers:** `3`, `0.5`, `-2`.
- **Booleans:** `true`, `false`.
- **Lists:** `[a, "b", 3]`.
- **Named arguments:** `key=value`.
- **Arrows:** `->` (synchronous: uses or calls) and `~>` (asynchronous: publishes, subscribes or emits).
- **Newlines end statements.** A `{` opens a block, and a statement may continue on the next line inside `[ ]`.

### 3.2 Statement shapes

Every line is exactly one of these five shapes:

| Shape | Form | Example |
|---|---|---|
| **Element** | `KIND [IDENT] [STRING [STRING]] [{ … }]` where KIND is in the vocabulary | `container orders "Orders service" { … }` |
| **Relationship** | `REF ARROW REF [STRING] [{ … }]` | `shop.web -> shop.orders "calls"` |
| **Field** | `IDENT : TYPE {MODIFIER \| NAMED-ARG}` (only inside `schema`) | `amount: decimal required` |
| **Property** | `KEY {VALUE \| NAMED-ARG}` where KEY isn't an element kind | `owner acme.retail.commerce.checkout` |
| **Import** | `import STRING` or `import IDENT from STRING` | `import payments from "../acme-payments"` |

The first title string is the element's display name. The optional second string is its description. Anything else goes in the block as properties.

```ebnf
file        = { statement } ;
statement   = ( import | element | relationship | field | property ) NEWLINE ;
import      = "import" ( STRING | IDENT "from" STRING ) ;
element     = KIND [ IDENT ] [ STRING [ STRING ] ] { value | named } [ block ] ;
relationship= ref ( "->" | "~>" ) ref [ STRING ] { named } [ block ] ;
field       = IDENT ":" type { IDENT | named } ;
property    = KEY { value | named } [ block ] ;
block       = "{" NEWLINE { statement } "}" ;
value       = STRING | NUMBER | BOOL | ref | list ;
list        = "[" [ value { "," value } [ "," ] ] "]" ;
named       = IDENT "=" value ;
ref         = IDENT { "." IDENT } ;
type        = IDENT [ "[]" ] | ref ;
```

### 3.3 Vocabulary (v0.1)

| Group | Element kinds | Notes |
|---|---|---|
| Workspace | `workspace` | One per workspace root |
| Organisation | `enterprise`, `org`, `domain`, `pod`, `team`, `role` | `pod` and `team` are both owning units; `team` is for orgs that use that word |
| Actors | `person`, `external` | `external` is a system outside every org in scope |
| Software | `system`, `container`, `component`, `datastore`, `queue`, `library`, `website` | `datastore` and `queue` export as Backstage `Resource`s |
| Contracts | `api`, `events`, `schema` | Declared with `provides`; `api` and `events` reference OpenAPI/AsyncAPI files; `schema` compiles to JSON Schema |
| Deployment | `deployment`, `region`, `zone`, `cluster`, `node`, `database`, `function` | Infrastructure nesting; `run` places software on it |
| Behaviour | `flow`, `state` | `flow` holds relationship statements as numbered steps |
| Governance | `decision`, `rule`, `view` | ADR links, architecture rules, saved views |

**Common properties:**
- `owner`, `technology`, `lifecycle` (`experimental`, `production`, `deprecated`, `retired`), `tags`, `visibility` (`public`, `partner`, `internal`, `private`), `url`, `docs`, `since`, `sunset`;
- `x-*` for extensions;
- `provides` (a contract), `run` (a deployment placement), `affects` (decision links).

**Relationship properties:** `protocol`, `criticality` (`low`, `medium`, `high`), `agreement`, `async` (implied by `~>`), `data` (data classification), `x-*`.

The **Security** picture reads three of them. Write the protocol with its version when it has one (`protocol="tls 1.3"`), and `data` as the kind of data it carries (`pci`, `restricted`, `secret`). It also reads these tags on an element: `pci`, `pii` and `secret` mark what is sensitive, and `quantum-safe` or `quantum-vulnerable` say how an algorithm stands against a quantum computer. `topo import` writes tags of its own from a bill of materials (`licence-<id>`, `vulnerable`, `severity-<level>`, `weak-crypto`, `direct`) and the properties `x-version`, `x-purl`, `x-licence` and `x-vulnerabilities`.

Unknown element kinds are errors. Unknown properties are warnings, except `x-*`. Vocabularies can be extended in the workspace:

```topo
workspace acme-retail {
  vocabulary {
    element ml-model group=software exports=backstage:Resource:ml-model
  }
}
```

### 3.4 Shapes and icons

Any element can have a `shape` and an `icon`:

```topo
container orders "Orders service" {
  technology "Go"
  icon aws:ecs                 // pack:name
}
datastore orders-db "Orders DB" {
  technology "PostgreSQL"
  shape database                // built-in shape; defaults from the kind
  icon aws:rds
}
queue order-queue "Order queue" {
  icon aws:sqs
}
```

- `shape` takes one of the shapes Topologue draws. Run `topo icons` to list them: `person`, `system`, `service`, `component`, `browser`, `mobile`, `api`, `database`, `cache`, `queue`, `topic`, `event-bus`, `bucket`, `function`, `load-balancer`, `api-gateway`, `cdn`, `firewall`, `identity`, `vault`, `ml-model`, `ai-agent`, `region`, `az`, `k8s-cluster`, `vm`, `cloud`, `search-index`, `server`, `container`, `network`, `router`, `switch`, `vpn`, `proxy`, `iot`, `mainframe`, `cli`, `disk`, `file-system`, `data-lake`, `data-warehouse`, `document-db`, `graph-db`, `time-series`, `backup`, `notebook`, `registry`, `stream`, `etl`, `scheduler`, `workflow`, `pipeline`, `git-repo`, `monitoring`, `logging`, `alert`, `dashboard`, `report`, `certificate`, `email`, `chat`, `user-group`, `payment`, `ledger`, `microservice`, `monolith`, `worker`, `batch-job`, `webhook`, `sdk`, `edge-function`, `bff`, `sidecar`, `service-mesh`, `dns`, `nat-gateway`, `subnet`, `peering`, `circuit-breaker`, `rate-limiter`, `lock`, `key`, `mfa`, `siem`, `ddos`, `vector-db`, `lakehouse`, `data-catalog`, `feature-store`, `llm`, `embedding`, `training`, `admin`, `bot`, `sensor`, `satellite`, `datacenter`, `bank`, `wallet`, `blockchain`, `sms`, `notification`, `dlq`, `archive`, `static-site`, and the four status shapes the Compliance board draws, `rag-red`, `rag-amber`, `rag-green` and `rag-grey`. Each kind has a default (`datastore` → `database`, `queue` → `queue`, a deployment node → `cloud`). The icon is drawn in the corner of the box, or on the boundary of a deployment node. `person`, `system`, `service` and `component` have no icon, because the kind says it.
- **Layers.** `layer <name>` puts an element, and everything inside it, in an architecture layer. Layers run top to bottom in the order they are first named. With two or more, the **Architecture layers** view draws a band for each.
- **Notation shapes** draw the box itself as the outline a diagram language uses, instead of a rectangle with an icon. `shape uml-usecase` is an ellipse, `shape flow-decision` a diamond, `shape uml-actor` a stick figure. They are:
  - **UML:** `uml-class`, `uml-interface`, `uml-object`, `uml-actor`, `uml-usecase`, `uml-package`, `uml-component`, `uml-node`, `uml-note`, `uml-initial`, `uml-final`, `uml-decision`, `uml-fork`, `uml-state`, `uml-activity`, `uml-signal`.
  - **Entity-relationship:** `erd-entity`, `erd-weak-entity`, `erd-table`, `erd-view`, `erd-attribute`, `erd-key-attribute`, `erd-multivalued-attribute`, `erd-derived-attribute`, `erd-relationship`, `erd-weak-relationship`, `erd-associative`.
  - **Flowchart:** `flow-process`, `flow-terminator`, `flow-decision`, `flow-data`, `flow-document`, `flow-predefined`, `flow-manual-input`, `flow-connector`, `flow-preparation`, `flow-database`, `flow-delay`, `flow-off-page`.
  - **BPMN:** `bpmn-start`, `bpmn-end`, `bpmn-intermediate`, `bpmn-task`, `bpmn-subprocess`, `bpmn-gateway`, `bpmn-parallel-gateway`, `bpmn-data-object`, `bpmn-pool`.
  - **Network:** `net-cloud`.
  A diamond, a circle or a figure has room for a name only. A class, a table and the rectangles list their details and rows as usual.
- `provider` on a deployment or a node names the cloud (`aws`, `azure`, `gcp`, …); the nearest one wins and it is written on the outermost boundary. `run` takes `replicas=3`, `scaling="2-10 on cpu"` and `size="m5.large"`, shown under the box.
- A `shape` that is not in the list is a warning (`unknown-shape`) that names the closest shapes.
- The icons are Topologue's own line drawings (`packages/core/src/icons.ts`). `topo icons --out <dir>` writes `icons.svg`, a sheet showing all of them.
- `icons "./icons"` in the `workspace` block names a folder of your own SVG files (`icons/aws/lambda.svg`). An `icon aws:lambda` with a file there is drawn with it in SVG and HTML; PNG and PDF keep Topologue's shape. Files over 64 KB, files that are not SVG and files with scripts are skipped with a warning.
- `icon aws:name`, `icon azure:name` and `icon gcp:name` take any service of that cloud: several hundred are known by name, and the rest get a shape from the words in the name or a plain cloud.
- `icon pack:name` stands for one of Topologue's own shapes when the name is one of the well-known ones from the `aws`, `azure`, `gcp`, `k8s` and `tech` sets (`icon aws:sqs` draws `queue`). Only the name is borrowed; the drawing is Topologue's own, not the vendor's logo. If there is no `shape`, the shape comes from the `icon`, then from words in `technology` (`Redis` draws `cache`), then from the kind. A `shape` you write always wins. The `unknown-icon` warning, custom packs, vendor logos and `topo icons add` are planned (SPEC.md §13.5) and do not exist.

### 3.5 Where boxes sit

Topo files say what exists, not where it is drawn: boxes are placed automatically. To keep a box where you put it, a workspace can have a file called `topo.layout.json` beside `workspace.topo`. The browser editor writes it when you drag a box; you can also write it by hand.

```json
{
  "version": 1,
  "views": {
    "container-view": {
      "shop.web": { "x": 0, "y": 0 },
      "shop.api": { "x": 320, "y": 96 }
    }
  }
}
```

- `"version"` is 1. `"views"` holds one entry for each diagram, named by the view's `id` (`container-view` above), and each entry holds the boxes you placed, named by the path of the element (`shop.web`).
- `x` and `y` are the top left corner of the box in the diagram's own units, measured from where the diagram starts. They are numbers from -100000 to 100000, kept to one decimal place. A box can sit above or left of where the automatic layout starts; the picture then shifts so the box furthest up and left is at the edge, and every other box keeps its place relative to it.
- A box that is not listed is placed automatically, and so is every box of a diagram that is not listed. A name that matches no diagram or no box is ignored.
- A file or an entry that cannot be read is skipped with the warning `layout-file`, and those boxes are placed automatically.
- Every export that draws a diagram (`svg`, `html`, `png`, `pdf`, `docx`, `markdown`, `confluence` and `notion`) uses the file, and the same files give the same bytes. `topo check --against` therefore compares exports made with your layout. Exports for other tools (Mermaid, Structurizr, PlantUML and so on) do their own layout and ignore it.
- Only the file beside the root `workspace.topo` is read. A workspace you import keeps its own file for its own diagrams.
- To go back to automatic placement, press **Auto-arrange this diagram** in the **Edit** tab of the editor, or delete the entry or the file.

### 3.6 Kinds of connection, and following them

An arrow can say what kind of connection it is. Write `type=` after the text:

```topo
system shop "Shop" {
  container web "Web"
  container api "Api"
  container cache "Cache"
}
shop.web -> shop.api "calls"
shop.api -> shop.cache "needs" type=depends-on
shop.cache -> shop.api "is part of the api" type=part-of
```

| Type | Read it as | Other direction |
|---|---|---|
| `uses` | A uses B. The default for an arrow with no type. | Used by |
| `depends-on` | A needs B to work. | Needed by |
| `part-of` | A is a part of B. | Has parts |
| `owned-by` | A is owned by B. | Owns |
| `runs-on` | A runs on B. | Runs |

Some connections are never written as arrows, so you get them without writing anything: nesting is `part-of` (a container is part of its system), `owner` is `owned-by`, and `run` inside a deployment node is `runs-on`. Any other `type=` is an error (`invalid-relation-type`). The steps of a flow have no type.

A `neighbourhood` view draws everything within some steps of one element, following only the kinds of connection you choose:

```topo
view around-api "Around the api" {
  type neighbourhood
  scope shop.api
  direction both
  hops 2
  follow [uses, depends-on]
}
```

| Line | Values | Default |
|---|---|---|
| `scope` | The element to start from. Needed. | none |
| `direction` | `uses` follows arrows forwards, `used-by` follows them backwards, `both` does both. | `both` |
| `hops` | How many steps to follow: a whole number from 1, or `all`. | `2` |
| `follow` | The types to follow, in a list. | `uses` and `depends-on` |

Nesting, owners and where something runs are left out unless you list them: a picture of what talks to what is easier to read without them. What is inside an element counts as the element's own, so a system reaches whatever its containers reach. An element is drawn once, at its shortest distance. A wrong `direction`, `hops` or `follow` is an error (`invalid-view-direction`, `invalid-view-hops`, `invalid-view-follow`).

## 4. Scoping and references

- Elements create **namespaces**. `shop.orders.orders-api` is the `orders-api` contract inside `orders` inside `shop`.
- Organisation units (`enterprise > org > domain > pod`) form their own namespace, starting from the enterprise.
- A reference is resolved by looking in the current scope first, then each enclosing scope, then the root. Workspace import aliases (`payments.…`) are checked at the root.
- IDs must be unique within their parent. The tools report duplicates with both locations.
- A connection between two things inside the same box can be written inside that box with short names: in `system shop { … }`, `web -> api "calls"` means `shop.web -> shop.api`. When the editor adds a connection for you it writes it that way, in the innermost box both ends share, and puts new boxes and connections after the last one of their kind. Connections between things in different boxes, and every connection in a `flow`, stay at the top level with full names.

```topo
system shop "Shop" {
  container web "Web app"
  container api "API"
  web -> api "calls"
}
```

## 5. Multi-org, multi-pod modelling

### 5.1 Ownership and inheritance

- `owner` points at a `pod` or `team`. Without one, an element inherits its parent's owner.
- Every software element therefore resolves to **pod → domain → org → enterprise**. The tools expose these as derived attributes (`element.pod`, `element.domain`, `element.org`), usable in views, rules and exports.
- An element with no resolvable owner is a warning (`missing-owner`), which can be raised to an error by a rule.

### 5.2 Visibility across organisations

`visibility` controls who may depend on a contract or element:

| Value | Who may depend on it |
|---|---|
| `public` | Anyone, including outside the enterprise |
| `partner` | Any org in the enterprise, **if** the relationship names an `agreement` |
| `internal` | Elements in the same org |
| `private` | Elements in the same domain |

The default is `internal`. Relationships that break visibility are errors (`visibility-violation`), with both orgs named in the message.

### 5.3 Federation (multi-repository, multi-org)

- Each repository holds a workspace. `import alias from "<location>"` brings another workspace in under an alias. Its elements are referenced as `alias.<path>`.
- Supported locations: a local path (v0.1), and `git+<url>@<ref>` (planned).
- Remote imports are pinned in `topo.lock` (resolved commit and content hash), so builds are reproducible. `topo update` refreshes the pins.
- An imported workspace is **read-only** to the importer. Edits to it become proposed changes against its own repository.
- Only elements with `visibility` `public` or `partner` are visible through a cross-org import. `internal` and `private` elements stay hidden, so organisations can share a contract without exposing their internals.

### 5.4 Scale

- Views select by query rather than listing elements one by one: `include domain == commerce`, `include tags contains pci`.
- Rules (Section 7) run across every federated workspace in CI.
- The canonical JSON model is streamable and split per workspace, so a 10,000-element enterprise stays fast to load and diff.

## 6. Contracts

- `provides api <id> { openapi "<path>" }` and `provides events <id> { asyncapi "<path>" }` link a container or component to its contract files. The tools read those files to list operations, channels and schemas. Flows and relationships can then target `orders-api."POST /orders"` or `order-events."order.created"` (quoted member names), and those targets are checked against the spec.
- Relationships that target a contract mean "consumes". Relationships between elements mean "uses".
- `schema` blocks declare small shared types natively and compile to JSON Schema 2020-12. Field types: `string`, `integer`, `number`, `decimal`, `boolean`, `date`, `datetime`, `uuid`, `object`, a schema name, or `T[]` for arrays. Modifiers and named arguments: `required`, `nullable`, `deprecated`, `pattern=`, `format=`, `min=`, `max=`, `enum=[…]`, `description=`.

## 7. Rules (architecture fitness functions)

```text
rule <id> "<description>" {
  deny relationship where <condition>     // or: require element where <condition>
  severity error | warning | info
}
```

- **Subjects:** `relationship` (fields `source.*`, `target.*`, `async`, `protocol`, `criticality`, `agreement`), and `element` (`kind`, `owner`, `pod`, `domain`, `org`, `lifecycle`, `visibility`, `tags`, `technology`).
- **Operators:** `==`, `!=`, `in [...]`, `contains`, `exists`, `and`, `or`, `not`, and parentheses.
- **Built-in rules** (always on, configurable severity): `unresolved-reference`, `duplicate-id`, `missing-owner`, `visibility-violation`, `missing-contract-file`, `unknown-contract-member`, `sync-cycle` (warning).

`topo check` runs every rule and exits non-zero on errors, for use in CI.

## 8. Interoperability

| Format | Import → Topo | Export ← Topo | Mapping |
|---|---|---|---|
| **Backstage catalog** (`catalog-info.yaml`) | ✅ | ✅ | org → `Group` (type `organization`); domain → `Domain` plus a `Group`; pod/team → `Group` (type `team`); system → `System`; container, component, website, library → `Component` (`subcomponentOf` for components); datastore, queue → `Resource`; `provides api/events` → `API` (`type: openapi/asyncapi`, `definition: $text`) plus `providesApi`; relationships to contracts → `consumesApi`; other relationships → `dependsOn` |
| **Structurizr DSL** | ✅ (planned) | ✅ | person, softwareSystem, container, component; org units → `group`; deployment → `deploymentEnvironment`/`deploymentNode`/`containerInstance`; views → `systemContext`, `container`, `component`, `dynamic`, `deployment` |
| **LikeC4** | ✅ (planned) | ✅ | `specification` from the vocabulary; `model` from elements and relationships; `views` |
| **Mermaid** | ◐ (sequence, C4) | ✅ | C4Context/C4Container, flowchart, `sequenceDiagram` from flows |
| **OpenAPI / AsyncAPI** | ✅ (contract members) | ◐ (stubs) | Contracts are referenced, not copied. New contracts can be stubbed from Topo |
| **JSON Schema** | ✅ | ✅ | Topo `schema` ↔ JSON Schema 2020-12 |
| **ADR Markdown** | ✅ | ✅ (front matter `affects:`) | `decision` elements link ADR files to elements |
| **Canonical JSON** | ✅ | ✅ | Lossless; the integration format for everything else |

## 9. Tooling contract

**Built today:** `topo serve`, `topo export`, `topo check`, `topo formats`, `topo examples`, `topo home`, `topo language`, `topo agent`, `topo version` and `topo icons`. The commands marked *planned* below do not exist yet.

- *Built:* `topo check [workspace] [--strict] [--against <dir> --format <format>]`: parse, resolve and run built-in and custom rules; non-zero exit on an error, or a warning with `--strict`; `--against` fails when committed exports are out of date.
- *Planned:* `topo fmt <files>`: canonical formatting, preserving comments; `--check` for CI.
- *Built:* `topo export [workspace] --format <format>[,<format>…]|all [--view <id>] [--out <dir>]`: write diagrams and documents. `topo --help` lists the formats.
- *Planned:* `topo import --from backstage <catalog files> [--out <file>]`.
- *Planned:* `topo query <workspace> <expression>`: the rule condition language, used as a query.
- *Planned:* `topo edit <workspace> --ops <ops.json> [--write]`: apply typed edit operations as minimal text patches. Prints a unified diff; writes files only with `--write`.
- *Planned:* `topo mcp`: run the MCP server (stdio) exposing the same capabilities to AI assistants.
