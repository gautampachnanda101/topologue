# Topologue user guide

Describe your systems once, in a plain text file. Topologue turns that description into diagrams, web pages and documents, so you do not have to redraw them by hand.

This guide is for anyone who wants to explain how their software fits together. You do not need to know how Topologue works inside.

## Contents

- [What you can do](#what-you-can-do)
- [Before you start](#before-you-start)
- [Make your first diagrams](#make-your-first-diagrams)
- [Describe your own world](#describe-your-own-world)
- [Choose what to draw](#choose-what-to-draw)
- [Export your work](#export-your-work)
- [Explore the interactive page](#explore-the-interactive-page)
- [Edit in your browser](#edit-in-your-browser)
- [Learn from the examples](#learn-from-the-examples)
- [Formats](#formats)
- [When something goes wrong](#when-something-goes-wrong)
- [What Topologue does not do yet](#what-topologue-does-not-do-yet)
- [Words we use](#words-we-use)

## What you can do

You write down the people, systems and connections that matter. Topologue can then give you:

- a web page you can click around
- pictures (SVG, PNG and PDF)
- a Word document or a Markdown page
- files for Confluence and Notion
- files for other diagram tools, such as Mermaid, PlantUML and GraphViz

Everything runs on your own computer. Exporting sends nothing over the internet.

Your description is a text file, so you can keep it in git next to your code. When something changes, you edit one line and export again.

## Before you start

You need:

- the `topo` program ([Install Topologue](start/install.md) says how to get it)
- a terminal and a text editor

Check that it works:

```sh
topo --help
```

You should see a short description of the commands and a list of formats. `topo --version` says which version you have.

Copy the examples to a folder of your own, so you can open and change them:

```sh
topo examples --out examples
```

## Make your first diagrams

In about ten minutes, you will describe a small online shop and open it in your browser.

### 1. Create a folder

```sh
mkdir my-shop
```

### 2. Write the description

Create a file called `my-shop/workspace.topo` and paste this in:

```topo
workspace my-shop "My Shop" {
}

org acme "Acme" {
  pod checkout "Checkout team"
}

person customer "Customer" "Someone who buys things"

system shop "Shop" {
  owner acme.checkout

  website web "Web app" {
    technology "Next.js"
  }
  container orders "Orders service" {
    technology "Go"
  }
  datastore db "Orders database" {
    technology "PostgreSQL"
  }
}

customer -> shop.web "places an order"
shop.web -> shop.orders "sends the basket"
shop.orders -> shop.db "saves the order"

flow checkout-flow "Checking out" {
  customer -> shop.web "clicks Buy"
  shop.web -> shop.orders "creates the order"
  shop.orders -> shop.db "stores it"
}

schema Order "A customer's order" {
  id: uuid required
  total: decimal required
  placed: datetime
}
```

Read it from top to bottom. A team called **Checkout** owns a **Shop**. The shop has three parts. A customer uses it, and the arrows show who talks to whom.

### 3. Export it

```sh
topo export my-shop --format html --out my-shop/output
```

Topologue prints the path of the file it wrote:

```text
my-shop/output/architecture.html
```

### 4. Open it

Open `my-shop/output/architecture.html` in your browser. You will see one tab for each view: the whole landscape, the shop from outside, the shop from inside, and the checkout flow.

That is it. You have described a system and drawn it.

## Describe your own world

Your description lives in a folder with a file called `workspace.topo`. Every other line in it is one of a few simple things.

### Name a thing

Write its kind, a short name, and a friendly title. You can add a description.

```topo
person customer "Customer" "Someone who buys things"
```

The short name (`customer`) is how you refer to it later. It can use letters, numbers, `_` and `-`, and must start with a letter or `_`. The title in quotes is what appears on diagrams.

The kinds you will use most are:

| Kind | Use it for |
| --- | --- |
| `person` | Someone who uses your software |
| `system` | A whole product or application |
| `website` | A web front end |
| `container` | A part that runs on its own, such as a service |
| `component` | A part inside a container |
| `datastore` | A database or other store |
| `queue` | A message queue |
| `external` | A system that belongs to someone else |

The [Topo language reference](./dsl.md#33-vocabulary-v01) lists every kind. The folder [examples/element-kinds](../examples/element-kinds/workspace.topo) uses the rest, including teams, roles, libraries and deployment nodes. It also shows how to add a kind of your own with a `vocabulary` block, for example a `guild`. A kind you add is listed in the explorer and can have an owner and relationships, but the built-in views draw only the built-in kinds.

### Put things inside other things

Use braces. A system holds containers, and a container can hold components.

```topo
system shop "Shop" {
  container orders "Orders service" {
    component pricing "Pricing"
  }
}
```

To point at something inside, join the names with dots: `shop.orders.pricing`.

### Connect things

Draw an arrow and say what happens.

```topo
shop.web -> shop.orders "sends the basket"
shop.orders ~> shop.events "announces the order"
```

- `->` means one thing calls or uses another, and waits.
- `~>` means it sends a message and carries on.

Each end of an arrow must be something you have named.

To say what kind of connection it is, add `type=` after the text:

```topo
shop.orders -> shop.database "needs" type=depends-on
```

The kinds are `uses` (the default), `depends-on`, `part-of`, `owned-by` and `runs-on`. You get `part-of`, `owned-by` and `runs-on` without writing them: putting a box inside another makes it part of it, `owner` makes it owned, and `run` in a deployment makes it run on a node. The side panel lists each kind under its own name, such as **Depends on**, **Needed by**, **Part of**, **Has parts**, **Owns** and **Runs on**.

### Say who owns it

Describe your teams, then give each system an `owner`.

```topo
org acme "Acme" {
  pod checkout "Checkout team"
}

system shop "Shop" {
  owner acme.checkout
}
```

Anything inside the shop inherits the same owner.

### Tell a story with a flow

A flow is a list of steps, in order. It becomes a numbered diagram.

```topo
flow checkout-flow "Checking out" {
  customer -> shop.web "clicks Buy"
  shop.web -> shop.orders "creates the order"
}
```

### Describe your data

A `schema` lists the fields of something. It gives you data diagrams.

```topo
schema Order "A customer's order" {
  id: uuid required
  total: decimal required
  placed: datetime
}
```

You can use these types: `string`, `integer`, `number`, `decimal`, `boolean`, `date`, `datetime`, `uuid`, `object`, or the name of another schema. Add `[]` for a list, such as `string[]`.

Schemas inside your OpenAPI, AsyncAPI and JSON Schema files count too. You do not have to copy them into `.topo` files. See [Look at your data and your events](#look-at-your-data-and-your-events).

### Pick a shape

Every box has a shape, which decides the small icon in its corner. A datastore gets a database, a queue gets a queue. You can choose another:

```topo
system shop {
  container edge "Edge" {
    shape cdn
  }
  container gateway "Gateway" {
    shape api-gateway
  }
}
```

A deployment node can have a shape too, such as `region`, `az`, `k8s-cluster`, `vm` or `cloud`. Its icon is drawn on the dashed boundary around what runs inside it.

To see every shape, run:

```sh
topo icons
topo icons --out shapes
```

The second command also writes `shapes/icons.svg`, a sheet that shows each one. The icons are Topologue's own line drawings. People, systems, services and components have no icon, because the box already says what they are. If you write a shape that does not exist, you get a warning that suggests the closest names.

**Every AWS, Azure and Google Cloud service can be drawn.** Write `icon aws:step-functions`, `icon azure:cosmos-db` or `icon gcp:bigquery`. Spaces, dashes and capitals do not matter. Topologue knows several hundred service names and draws each as the kind of thing it is, such as a workflow, a document database or a warehouse, in a coloured tile. A service it does not know by name still gets a shape from the words in the name, or a plain cloud, so nothing is left undrawn. The [cloud-estate](../examples/cloud-estate/workspace.topo) example shows several, including one that is not listed. The same works for Oracle, IBM, Alibaba, Tencent, Huawei, Cloudflare, DigitalOcean, Akamai (Linode), Hetzner, OVH, Scaleway, Heroku, Vultr, Kubernetes, OpenShift, VMware, Snowflake and Databricks: `icon cloudflare:workers`, `icon oracle:autonomous-database`, `icon kubernetes:ingress`. In all, 1,902 service names are known, and they are drawn as 1,661 different icons: the shape for what the service is, a small mark in the lower right for what it does (a bolt for a function, an eye for image recognition, a key for key management), and a small badge in the upper right for whose it is. Two services of the same kind from the same provider never share a mark, unless their names are one and the same service.

**Use the vendors' own icons if you want them.** Topologue does not ship them, because they are licensed by the vendors. Download the official files from AWS, Microsoft or Google under their terms and put them in a folder, one SVG per service: `icons/aws/step-functions.svg`, `icons/azure/cosmos-db.svg`. Then name the folder in the workspace block, and every `icon aws:step-functions` that has a file is drawn with it.

```topo
workspace my-shop "My Shop" {
  version 1
  icons "./icons"
}
```

The SVG, HTML and interactive page draw your files. PNG and PDF still draw Topologue's own shape, because turning an SVG into pixels needs a tool Topologue does not include. A file bigger than 64 KB, one that is not an SVG, or one with a script in it is skipped with a warning. The [cloud-estate](../examples/cloud-estate/workspace.topo) example has three small sample icons drawn for it.

Topologue does not include cloud vendors' own logos. You can still write the name you know: `icon aws:sqs` draws the queue shape, `icon k8s:cluster` the cluster shape. If you give no shape, Topologue also reads words in `technology`, so `technology "Redis 7"` draws a cache. A `shape` you write always wins. The [icon-gallery](../examples/icon-gallery/workspace.topo) example draws every shape and shows each of these ways.

### Draw UML, entity-relationship, flowchart and BPMN shapes

Most boxes are rectangles with a small icon. For a diagram that follows a notation, ask for its outline instead:

```topo
container order "Place an order" {
  shape uml-usecase
}
container customer "Customer" {
  shape uml-actor
}
container paid "Paid?" {
  shape flow-decision
}
```

`uml-usecase` draws an ellipse, `uml-actor` a stick figure and `flow-decision` a diamond. There are 49 of them:

  - **UML:** `uml-class`, `uml-interface`, `uml-object`, `uml-actor`, `uml-usecase`, `uml-package`, `uml-component`, `uml-node`, `uml-note`, `uml-initial`, `uml-final`, `uml-decision`, `uml-fork`, `uml-state`, `uml-activity`, `uml-signal`.
  - **Entity-relationship:** `erd-entity`, `erd-weak-entity`, `erd-table`, `erd-view`, `erd-attribute`, `erd-key-attribute`, `erd-multivalued-attribute`, `erd-derived-attribute`, `erd-relationship`, `erd-weak-relationship`, `erd-associative`.
  - **Flowchart:** `flow-process`, `flow-terminator`, `flow-decision`, `flow-data`, `flow-document`, `flow-predefined`, `flow-manual-input`, `flow-connector`, `flow-preparation`, `flow-database`, `flow-delay`, `flow-off-page`.
  - **BPMN:** `bpmn-start`, `bpmn-end`, `bpmn-intermediate`, `bpmn-task`, `bpmn-subprocess`, `bpmn-gateway`, `bpmn-parallel-gateway`, `bpmn-data-object`, `bpmn-pool`.
  - **Network:** `net-cloud`.

A shape with an outline takes the place of the rectangle in every format: the interactive page, SVG, PNG and PDF. Connectors still meet the edge of the box, so they stop a little short of a diamond or an ellipse. A diamond, a circle or a figure has room for a name only. The [icon-gallery](../examples/icon-gallery/workspace.topo) example has one box for each, a use case diagram, an entity-relationship diagram and a flowchart.

### Show where it runs

A `deployment` places your software on the machines that run it.

```topo
deployment production "Production" {
  region eu-west-2 {
    cluster main "Main cluster" {
      run shop.web
      run shop.orders
    }
  }
}
```

In the picture, each region, zone, cluster and node is a dashed boundary around what runs inside it, nested the way you wrote them. Click the title bar of a boundary, or choose it under **Where it runs** in the browser editor, and it lights up, everything outside it fades, and the list on the right says what it holds.

#### Name the cloud, the kind of thing and how it scales

```topo
deployment production "Production" {
  provider aws
  region eu-west-2 {
    cluster main "Main cluster" {
      run shop.web replicas=2 scaling="2-6 on requests" size="m5.medium"
      run shop.orders replicas=3 scaling="3-12 on cpu" size="m5.large"
    }
  }
}
```

- `provider` puts the cloud in the title of the outermost boundary, such as **AWS · eu-west-2 · region**. The nearest `provider` wins, so one region can sit on `gcp` inside a deployment that says `aws`. Known names are `aws`, `azure`, `gcp`, `oracle`, `ibm`, `alibaba`, `cloudflare`, `digitalocean`, `on-prem`, `vmware` and `openshift`. Any other word is written as you gave it.
- Each box says what it is when its kind does not: **container · function**, **container · load balancer**. Boundaries say it too, such as **Main cluster · Kubernetes cluster**, unless the name already does.
- `replicas`, `scaling` and `size` on a `run` line show under the box as **container · ×3 · 3-12 on cpu · m5.large**. `scaling` and `size` are free text in quotes; Topologue shows them and does not check them. The [cloud-estate](../examples/cloud-estate/workspace.topo) example uses all three.

### Leave yourself notes

```topo
// A comment on one line
/* A longer comment
   over two lines */
```

### Split a big description

When one file gets long, move parts into other files and import them from `workspace.topo`:

```topo
workspace my-shop "My Shop" {
  import "./org.topo"
  import "./systems/*.topo"
}
```

For a full example with several files and teams, look in `examples/acme-retail`.

## Choose what to draw

Each diagram is called a **view**.

If you do not define any views, Topologue makes a sensible set for you:

- a landscape of everything
- two views for each system: from outside and from inside
- one view for each flow and each deployment

You can also define your own:

```topo
view shop-inside "Inside the shop" {
  type container
  scope shop
}
```

The `type` can be `landscape`, `context`, `container`, `component`, `dynamic` (a flow), `deployment` or `neighbourhood`. The `scope` is the thing you want to look at. A `context`, `container`, `component` or `dynamic` view needs a `scope`; without one it is empty, and you get a warning.

**Once you define a view, your views replace the automatic landscape and system views.** (A `neighbourhood` view is the exception: it is added to the automatic ones.) Add every one you want to keep. Flows and deployments are still drawn, whether or not you define a view for them. So is the inside of your software: a system with containers or datastores gets a container view, and a container with components gets a component view, unless one of your views already covers it. That way every box in your workspace appears on some diagram.

To export one view, use its name:

```sh
topo export my-shop --view checkout-flow --format svg --out my-shop/output
```

Automatic views are named `landscape`, `context-shop`, `container-shop`, and after each flow, such as `checkout-flow`.

A `neighbourhood` view follows connections outwards from one box:

```topo
view around-orders "Around the orders service" {
  type neighbourhood
  scope shop.orders
  direction both
  hops 2
  follow [uses, depends-on]
}
```

`direction` is `uses`, `used-by` or `both`. `hops` is a number from 1, or `all`. `follow` lists the kinds of connection to follow; left out, it follows `uses` and `depends-on`. It needs a `scope`. What is inside a box counts as the box's own, so a system reaches whatever its containers reach.

Lines run at right angles, in the gaps between columns. A line that has to pass several columns takes its own lane between rows, so it never goes through a box and never runs along another line. Where two lines have to meet, they can still cross.

### Check security, runtime and supply chain

Three more pictures answer questions about risk. They are drawn from what you already write, and they appear only when there is something to say.

- **Security: who can reach what** has a boundary for each system, with people and outside systems apart. Each line says its protocol and what it carries, such as `tls 1.3 · pci`. A connection that crosses a boundary without encryption gets a ⚠ and a red or amber line, and a **Findings** box lists what is wrong: a crossing over `http`, a crossing that states no protocol but carries data, SSL or TLS before 1.2, a sensitive part (`pci`, `pii` or `secret` tag) the outside can reach, and anything tagged `quantum-vulnerable`. It appears when a connection carries `data`, a part is tagged sensitive or quantum safe or not, or a finding exists.
- **Infrastructure: what runs where** draws every deployment in one picture, and writes **Runs once: no spare** in any box placed only once. One box, **Not placed anywhere**, lists the software that no deployment places. It appears when a workspace has `run` lines.
- **Bills of materials** are read by `topo import`. The next section says how.

```sh
topo serve examples/platform-runtime
```

The findings are in the pictures. They are not in `topo check`: to stop a build, write a `rule`. [Check security, runtime and supply chain](guides/security-and-supply-chain.md) says what each finding means and how to write the facts that produce it.

### Import a bill of materials

```sh
topo import examples/software-bill/sbom.cdx.json --out supply-chain --owner platform-team
topo check supply-chain
```

`topo import` reads a CycloneDX file (JSON or XML) or an SPDX file (JSON) and writes a `workspace.topo`: one system, a box for each part, and a `depends-on` connection for each dependency. Licences, known vulnerabilities, weak cryptography, TLS versions and quantum safety become tags that your `rule` blocks can check. Without `--out` it prints the text. It will not replace a workspace unless you add `--force`. `--depth 1` keeps direct dependencies only. See [the guide](guides/security-and-supply-chain.md) for the tags, and `topo help import` for every option.

The workspace is the source of truth and the pictures come from it. Every workspace that holds a bill also draws a **Bill of materials** picture, grouped by licence and coloured by what the licence asks. To write a bill out of a workspace, export it:

```sh
topo export examples/software-bill --format cyclonedx --out bills
```

`cyclonedx` writes JSON, `cyclonedx-xml` the XML form, and `spdx` SPDX JSON. A bill written this way records the design, not what was built; use a scanner for that.

### Look at your data and your events

When your workspace has data, APIs, events or rules, more views are drawn for the whole workspace. They are not tied to a `scope`, and `--view` does not select them.

- **Data model** has a box for every schema. Each box lists its fields, up to fourteen, then counts the rest. `#` marks the key, `>` marks a field that points at another schema, `*` marks a required field, and a line joins the two schemas. It uses your `schema` blocks and the schemas in the OpenAPI, AsyncAPI and JSON Schema files that your elements point to. A box from a file is named after its schema, and its second line says where it came from, such as `openapi · orders-api`.
- **Event catalogue** has a box for every event in your AsyncAPI files, with its channel and the fields of its message. The element that provides the file publishes the event (or consumes it, if the file says `receive`). Anything with a `~>` relationship to the events element consumes it. Add a message name after the element, such as `shop.orders.order-events."OrderShipped"`, to consume only that event. A datastore that the publishing container uses is joined to it as `data from`, so you can see where the data of an event comes from. **Select an event and every box and line upstream and downstream of it stays lit**, and the list on the right says `Comes from` and `Goes to`.
- **API reference** lists your OpenAPI operations the way Swagger UI does: a boundary for each API and a box for each operation, coloured by method (`GET` blue, `POST` green, `PUT` amber, `DELETE` red). A box shows the summary, the schema the request takes (`in:`) and each response code with its description and schema.
- **API catalogue** shows each API with its operations, the elements that call it (the line says which operation), the container that serves it, and the datastores behind that container. Selecting a box follows the chain the same way.
- **Decisions** has a box for every `decision`, with its title, status, date, who decided and what was decided (the first paragraph under `## Decision` in the record), joined to each element it `affects`. Select an element to see the decisions that touch it.
- **Team topology** has a box for every `team`. Tag a team `stream-aligned`, `platform`, `enabling` or `complicated-subsystem` and the box says so (a team with none of them says `team`). The box lists the systems the team owns, from their `owner` line. Write a relationship between two teams, such as `checkout-team -> platform-team "x-as-a-service"`, and a line joins them. Use the words **collaboration**, **x-as-a-service** and **facilitating** for the three ways teams work together. The picture follows the Team Topologies colours: stream-aligned teams are yellow, platform teams blue, enabling teams purple and complicated-subsystem teams pink. Stream-aligned teams come first and platform teams last. A line labelled collaboration is drawn heavy, facilitating is dotted, and x-as-a-service is plain. See [team-ownership](../examples/team-ownership/workspace.topo).
- **Rules** has a box for every `rule`, saying what it denies or requires, its severity, and how many things break it. A line runs from the rule to each element that breaks it.

Flows are drawn as numbered `dynamic` views. A `state` is read, but no view draws it yet.

All of them appear in the browser editor, the interactive page, the images, the PDF, the Word file and the documents. See [acme-retail](../examples/acme-retail/workspace.topo) for both.

Limits: for a schema built with `allOf`, the fields of inline parts are merged, and a part that is a `$ref` is listed as `extends`. `oneOf`, `anyOf` and payloads in Avro or Protobuf are not drawn. Operations are not drawn in the data model; they are in the API reference and catalogue. Request parameters, headers and security schemes are not drawn.

## Export your work

The command looks like this:

```sh
topo export <folder> --format <format> --out <output folder>
```

Ask for one format:

```sh
topo export my-shop --format docx --out my-shop/output
```

Ask for several, separated by commas:

```sh
topo export my-shop --format pdf,markdown --out my-shop/output
```

Or ask for everything:

```sh
topo export my-shop --format all --out my-shop/output
```

When you ask for more than one format, each gets its own folder, such as `my-shop/output/pdf`.

If a format produces a single text file, you can leave out `--out` to print it in the terminal:

```sh
topo export my-shop --format dbml
```

Exporting again replaces files with the same names. It does not delete older files, so remove ones you no longer need.

### What to do with the files

Topologue writes files. It does not log in to anything or send anything anywhere, so the last step is yours: open the file, or put it where you want it. To see one line for every format, run:

```sh
topo formats
```

Add a name to see one format, for example `topo formats notion`. After an export of up to three formats, Topologue prints the same hint for each one on the error output, so the list of files stays clean.

**What we have and have not checked.** Our tests check what is inside each file. We haven't opened every file in the tool it is meant for, so the steps below describe how those tools usually work. Menus change. If a step doesn't match what you see, use that tool's own help, and tell us so we can fix this page.

#### Share something people can look at

**`html`: an interactive page.** Open `out/html/architecture.html` in any browser. It is one file and works with no internet connection. You can email it, put it on a shared drive, or host it as a web page. People can click boxes, zoom, filter and go down into a system.

**`svg`: sharp pictures.** You get one `.svg` file for each view. Put them in a slide, a web page or a wiki page. They stay sharp at any size. In PowerPoint or Google Slides, use Insert, then Image, then choose the file.

**`png`: ordinary pictures.** The same views as bitmaps. Use these in chat, in email, or where `svg` is not accepted. PNG draws other alphabets as `?`. Use `svg` or `html` for those.

**`pdf`: pages to print or send.** Open `out/pdf/architecture.pdf`. There is one page for each view.

**`docx`: a Word document.** Open `out/docx/architecture.docx` in Word, or in any app that reads `.docx`. It holds the pictures and the lists of connections.

#### Put it in a wiki

**`markdown`: for a git repository.**

1. Copy `architecture.md` and the whole `images` folder into your repository. Keep them side by side, because the page points to the pictures by their folder name.
2. Commit them. GitHub and GitLab show the page with its pictures.

Under each picture the page says in words what is in it: every box with its kind, technology, description and owner, then how the boxes connect. The `notion` and `confluence` pages say the same. A box with no description or owner is listed without one. Topologue never makes one up.

**`confluence`: for Confluence.** You get a `page.xhtml` file and an `attachments` folder of pictures. Topologue cannot publish for you, and Confluence gives you two separate jobs to do.

1. Create a page in Confluence.
2. Attach every file from `attachments` to that page. Keep the file names as they are. The page text finds each picture by its name.
3. Set the body of the page to the content of `page.xhtml`. Confluence calls this *storage format*. The normal editor has no box to paste it into. People usually send it through Confluence's REST API, using the body type `storage`, or use an app from the Atlassian Marketplace that edits storage format. Ask your Confluence administrator which one you are allowed to use.

If you cannot do step 3, use `markdown` or `docx` instead, or attach the `png` files to a page you write yourself.

**`notion`: for Notion.**

1. In Notion, use the import option and choose Markdown.
2. Pick `notion.md`. Notion makes a page from it.
3. The diagrams arrive as Mermaid text in code blocks. If you see text instead of a picture, set the block's language to Mermaid and switch it to show the preview.

The `notion` file holds Mermaid diagrams, not pictures. If you want pictures in Notion, add the `png` or `svg` files to the page by hand.

#### Draw with a diagram tool

These formats are text. Each is read by a free tool, which draws it for you. Topologue gives you the text, and you give it to the tool. The tool's own site has install steps.

| Format | What you get | What to do |
| --- | --- | --- |
| `mermaid` | `.mmd` files | Paste into a Mermaid editor, or into a `mermaid` code block in a Markdown page. GitHub and GitLab draw those blocks. |
| `plantuml` | `.puml` files | Draw with PlantUML, for example `plantuml classes.puml`. |
| `c4plantuml` | `.c4.puml` files | Draw with PlantUML. The files use the C4 library that PlantUML includes. |
| `structurizr` | `workspace.dsl` | Open with Structurizr Lite or the Structurizr command line. |
| `likec4` | `model.c4` | Open with LikeC4. |
| `d2` | `.d2` files | `d2 landscape.d2 landscape.svg` |
| `graphviz` | `.dot` files | `dot -Tsvg landscape.dot -o landscape.svg` |
| `excalidraw` | `.excalidraw` files | Open in Excalidraw. The result is a hand-drawn style you can edit. |
| `tikz` | `.tex` files | Compile with LaTeX. Each file is a standalone picture. |
| `nomnoml` | `.nomnoml` files | Paste into nomnoml. |
| `pikchr` | `.pikchr` files | Draw with Pikchr. |
| `ditaa` | `.ditaa` files | Draw with ditaa. |
| `svgbob` | `.bob` files | Draw with svgbob. |
| `goat` | `.goat` files | Draw with a GoAT renderer. |
| `umlet` | `classes.uxf` | Open in UMLet. |
| `bpmn` | `.bpmn` file | Open in a BPMN modeller. |
| `actdiag`, `seqdiag`, `blockdiag`, `nwdiag` | one file each | Draw with the tool of the same name. |
| `vega`, `vegalite` | `.json` files | Open in the Vega editor, or draw with Vega or Vega-Lite. |

Which formats can draw what depends on your model. Bill formats need a system that holds parts (a `library` element, or the tag `bill-of-materials`). Data formats need a `schema` with fields. Flow formats need a `flow`. `nwdiag` needs a `deployment`. If a format has nothing to draw, Topologue says so.

#### Move your data to another system

**`dbml` and `erd`: your data model.** Paste `schema.dbml` into dbdiagram.io, or draw it with another DBML tool. Draw `schema.er` with the `erd` command.

**`backstage`: a catalog file.**

1. Copy `catalog-info.yaml` into the root of the repository it describes.
2. In Backstage, register that file's address.
3. If your workspace imports another workspace, its file refers to things that live in the other workspace's catalog, by the names that workspace gives them. Export and register the imported workspaces too, or those references show as missing in Backstage. A group that two workspaces both export, such as a shared organisation, is kept once, and Backstage warns about the second copy.

**`json` and `jsonschema`: for programs.** `topo.model.json` holds your whole model. `schemas.json` holds your schemas. Read them from your own script, or give `schemas.json` to any JSON Schema validator.

#### When something does not open

- **The file is empty or missing.** The model has nothing for that format to draw. Run `topo formats <name>` and check its needs above.
- **A diagram tool rejects the file.** Tell us which tool, its version and the first error line.
- **A picture shows `?` for letters.** `png` and `docx` use a simple font. Use `svg` or `html`.

### Notes are not errors

Some formats cannot say everything you wrote. Topologue tells you what it changed or left out:

```text
backstage: dropped: customer: people (C4 actors) have no Backstage equivalent
```

The export still succeeds.

### Check the workspace and your committed diagrams

`topo check` lists every error and warning in the workspace, including the warnings from your own `rule` blocks, and stops with exit code 1 when there is an error. Use it in a pipeline so a broken workspace never ships.

```sh
topo check examples/security-architecture
```

It prints `No problems.` for that example. Add `--strict` to fail on warnings too.

If you commit exported diagrams, add `--against` to be told when they no longer match the description:

```sh
topo export examples/security-architecture --format mermaid --out diagrams
topo check examples/security-architecture --against diagrams --format mermaid
```

It lists each file as `missing` or `out of date` and exits 1 if any differ. Use the same `--format` you exported with. With several formats, each is read from its own folder under the `--against` folder, just as `export` wrote it. To fix a failure, run `export` again and commit the new files.

### Let an AI assistant draw for you

`topo agent install` puts the standing rules and the four skills where your AI assistant reads them, so you do not copy files by hand. Run it in your repository:

```sh
topo agent install
```

It looks for the assistants the folder already uses (a `.cursor` folder, a `CLAUDE.md`, a `.github/copilot-instructions.md` and so on) and sets those up. If it finds none, it writes `AGENTS.md`, which most assistants read. To choose, name them: `topo agent install --for copilot,cursor`, or `--for all`. `topo agent assistants` lists them: GitHub Copilot, Claude Code, Cursor, Kiro, Windsurf, Cline, Gemini, and any tool that reads `AGENTS.md`.

The four skills are written as Agent Skills, one folder each with a `SKILL.md`: in `.agents/skills/` for Copilot, Cursor, Windsurf, Gemini and anything that reads `AGENTS.md`, and in `.claude/skills/`, `.kiro/skills/` and `.cline/skills/` for Claude Code, Kiro and Cline. The always-on rules go in the file each one reads first, such as `AGENTS.md` or `.cursor/rules/topologue.mdc`. In files you also write in, Topologue keeps to one marked block and never changes your text around it.

```sh
topo agent install --for all --dry-run   # see every file, write nothing
topo agent check                          # are they all there, and for this version?
topo agent remove                         # take them away again
```

`check` exits 1 when a file is missing or was written by an older `topo`; run `install` again to bring it up to date. `install` leaves a file of yours alone if it has the same name as one of ours, and says so; `--force` replaces it. `topo agent --out agent-kit` still writes the plain files to a folder, for a remote machine. The steps are in [Use Topologue with an AI agent](guides/ai-agents.md). An agent cannot call Topologue as a tool yet; it uses the command line.

## Explore the interactive page

Export the `html` format and open `architecture.html`. It is a single file, so you can email it or put it on a shared drive. It works without an internet connection.

| To do this | Use the mouse | Use the keyboard |
| --- | --- | --- |
| Change view | Click a tab | Tab to the tabs, then the left and right arrows |
| Find a view in a long list | Press **Views** and type | Tab to **Views**, press Enter, type, then the up and down arrows and Enter |
| See what connects to a box | Click it | Tab to it, then press Enter |
| Clear the selection | Click the background, or **Clear** on the label at the top left of the diagram | Escape |
| See what a boundary holds | Click its title bar | Tab to it, then press Enter |
| Zoom | Scroll, pinch with two fingers, or the + and − buttons | `+` and `-` |
| Move around | Drag, or click or drag in the small overview at the bottom right of the diagram | Arrow keys |
| Go down into a box | Click it, then **Go down** in the side panel; or double-click it; or click its small ▾ badge | Select it, then Alt+Down (or Enter a second time) |
| Go up out of a box | **Go up** in the side panel, or a name in the trail above the diagram | Alt+Up or Backspace |
| Go back to where you were | **Back** in the trail above the diagram | Alt+Left, or the browser Back button |
| Go to the next box | Click it | With a box focused, the arrow keys move to the nearest box in that direction |
| Draw what is around a box | **Draw it on the picture** under **Follow the connections** | Tab to the button and press Enter; then `[` and `]` for fewer or more steps, `c` to centre on the chosen box, Esc to close it |
| Fit everything on screen | The **Fit** button | `0` |
| Search | The search box | `/` |

**Go down and up.** A small ▾ badge with a number sits on every box that has something inside it. Click the box and the side panel shows **Go down** and **Go up** buttons. **Go down** opens what is inside: if there is one thing it opens it, and if there are several it shows an "Open which one?" menu right under the buttons so you can choose. The badge counts only the parts that some view draws. **Go up** opens the box this one is part of. A button is greyed out when there is nowhere to go, and a line under the buttons says why ("This is the top: nothing is above it." or "Nothing is drawn inside this box."); the greyed button can still be focused and pressed, and it says the same thing aloud. After each move the page says where you are ("Inside Orders service. Went down from Shop."), moves the keyboard focus onto the box you opened and marks the box you came from with "you came from here". A trail above the diagram shows the way up (for example Shop › Orders service). Choose any name in it to go up to that level, or **Back** to return to where you were. The address bar follows you, so the browser Back and Forward buttons work, you can bookmark a place and a reload brings you back to it. A name that no view draws is shown in plain text, marked "not drawn in any view".

**Architecture layers.** Say which layer a thing is in with `layer`, for example `layer experience`, `layer "API"`, `layer logic` and `layer data`. Everything inside it is in that layer too, unless something nearer says otherwise. When two or more layers are named, an **Architecture layers** view appears under Catalogues. It draws one band for each layer, top to bottom in the order the files first name them, with a box for each thing that says `layer`. A connector between two things inside different boxes is drawn between those boxes. Click a box and everything above and below it, all the way along the connectors, stays lit. The details panel shows the layer and lists what the box reaches into the layers below and what reaches it from the layers above. See [reference-architectures](../examples/reference-architectures/workspace.topo) for the serverless shop drawn in five layers.

The panel on the side lists every connection in words. The number between the zoom buttons shows how far you are zoomed in. The small overview at the bottom right of the diagram shows the whole drawing with the part you can see outlined. The **Overview** button hides it, and the page remembers your choice. It is always hidden on narrow screens. The **Light / dark** button changes the colours.

In the browser editor, a change to the text redraws the picture and the list in place. Your selection, tab, filter, view, your pan and zoom, and the place of your cursor in the text, all stay where they were. Only when a change adds or removes a whole diagram does the page reload, and it keeps all of those then too.

## Edit in your browser

`topo serve` opens your workspace as a web page on your own computer. You see the same views as in the interactive page, and you can change the workspace without opening a text editor.

```sh
topo serve my-shop
```

Open the address it prints, usually `http://127.0.0.1:4321/`. Use `--port` if 4321 is busy:

```sh
topo serve my-shop --port 5000
```

The page has three parts:

- **On the left, a list of everything in the workspace**, grouped as organisation, people and outside systems, software, and so on. Type in the box at the top to find something. Imported things are marked *imported*.
- **In the middle, the diagram.** Use the tabs at the top to change view, or press **Views** and type part of a name to find one in a long list (the arrow keys move, **Enter** opens it, **Escape** closes the list). Diagrams come first and the catalogues, with dashed tabs, come after them. Use the mouse wheel to zoom and drag to move around.
- **On the right, the inspector.** It has three tabs: **Details**, **Edit** and **Problems**.

Some things are not drawn in any view, such as organisations and contracts. They appear in the list in grey italics, and **Show on diagram** is switched off for them. You can still look at them and edit them.

To look at something, click a box or an item in the list. A bar at the top of the diagram says what you chose; press **Zoom to it** there to fill the view with it, and **Clear** to go back. **Details** shows its title, what it is, who owns it, what it connects to, what uses it, the flows it appears in, and the lines of the file that define it. Click any name in those lists to jump to it.

**Follow the connections.** At the bottom of the details is **Follow the connections**. Choose which way to follow (**Both ways**, **Used by** or **Uses**), how many steps (**1 step**, **2 steps**, **3 steps** or **All**) and which kinds of connection. The list under it shows what is reached, grouped by kind and nearest first, and a name in it opens that box. It starts with **Connects to** and **Depends on** ticked, the same as a saved neighbourhood diagram; tick the others to follow them as well. **Draw it on the picture** replaces the diagram on screen with one called **Around** the box, drawn on the spot and not saved. While it is on screen, changing the direction, the steps or the kinds redraws it, `[` and `]` show fewer or more steps, `c` centres it on the box you have chosen (the details follow), and Esc closes it and puts back the diagram you came from; opening any other diagram closes it too. A trail above the picture lists the boxes you have centred on, with the current one in bold: a name in the trail centres the picture on that box again, **Back** (or Alt+Left) goes to the one before, and **Show the whole diagram** closes the picture. Connections that have no label of their own are drawn with the name of their kind: "part of", "owned by", "runs on" or "depends on". **Add this as a diagram** opens the card for a `neighbourhood` view with your choices filled in. The side panel also names the boxes a layer up and down: **Contained in** and **Opens into**.

### Change the workspace by editing its text

The **Edit** tab shows the text of your workspace, in colour, and the picture follows what you type. The text is the real thing: boxes, connections and facts are lines in it. Boxes can only be moved, not redrawn, so the picture and the text never disagree.

- **Type.** Start a line with what you are adding, such as `system` or `person`. A line under the text says what comes next. Suggestions appear as you type: press **Tab** to take one, **Escape** to dismiss it, or **Ctrl+Space** to ask for them. **Enter** is never taken over.
- **Problems show where they are.** A line with a mistake is marked with an exclamation mark in the margin and the words are underlined. The **Problems** list under the text says which line and column, and what is wrong. A misspelt name offers a button, such as **Use courier**, that fixes it. While the text has a mistake the picture keeps showing the last text that worked, and the status line says so. **Show the first problem** jumps to it. Notes, such as a system with no owner, are marked with a small **i** in the margin, not an exclamation mark, and are kept in a folded **Suggestions** list so they do not get in the way. They never stop you saving. Put the caret on a marked line and the line under the text says what the mark is, for example "Note: system 'shop' has no owner (add 'owner <pod>')", ahead of the help for what to type next.
- **Use the buttons when you would rather not type.** The buttons above the text change with the diagram you are looking at. The landscape offers **Person**, **System**, **External system** and **Connection**. A container diagram offers a container, a datastore and a queue inside its system. Choose a box in the picture and its buttons appear too, such as **Container in Online shop** or **Connection from Customer**, with its path in the tooltip. **More** holds the rest.
- **Each button opens a card.** A card asks for what that change needs, and shows **This will write:** with the exact text, before anything is written. It says in plain words why it cannot go ahead, for example when a box would connect to itself or the same connection already exists. **Add and add another** keeps the card open. The cards are:
  - **Add a box**: a person, system, container, datastore, queue or anything else, inside another box or at the top. The short name is made from the title and made unique for you.
  - **Add a connection**: from one box to another, with the words that say what it means. Tick **Asynchronous** for messages and events. Connections between two things inside the same box are written inside that box with short names, such as `api-gateway -> order-service`.
  - **Add a step**: the next step of a flow, on a dynamic diagram.
  - **Add a fact about a box**: its owner, technology, lifecycle and so on.
  - **Add a diagram**: choose its type and what it is about. The first diagram you add also writes the landscape, so the automatic diagrams do not disappear. A diagram with nothing in it is not drawn; the editor says so and offers to add the first box.
  - **Add a rule**: give it a name and a sentence saying what it checks. Choose **deny relationship** to fail when a connection matches your condition, or **require element** to fail when an element does not meet it (the optional **Only when** narrows which elements are checked). Write the condition the way the [Topo language reference](./dsl.md) describes, for example `target.kind == datastore`, and choose how serious a breach is.
  - **Record a decision**: give the path of the Markdown file and, if you like, the names it affects, separated by commas.
  - **Rename a box**: every line that points at it is updated.
  - **Remove a box**: the box and everything inside it leave the text. The card shows which lines go.
- **A new box goes next to its own kind.** New people are written after the other people, new connections after the other connections, and a container inside the block of its system.
- **Choose a box and see its text.** Click a box while **Edit** is open and the line that declares it is marked and scrolled into view.
- **Undo** and **Redo** are one list. They cover typing, cards and fixes, and the buttons say what they would undo, such as **Undo Add a connection**. **Ctrl+Z** and **Ctrl+Shift+Z** work in the text. When there is nothing left to undo in the text, **Undo last save** takes back the last save in your files.
- **Nothing is written until you save.** Press **Save to files** or **Ctrl+S**. **Discard** throws your unsaved text away. The status line counts your unsaved edits. Closing the page with unsaved text asks first, and if the server restarts, the page offers to bring your text back.
- **Autosave** writes your changes a moment after you stop typing, as long as the text has no problems. It is off until you turn it on, and after your first save the page offers it. If someone else changes the file on disk while you have unsaved text, saving asks whether to replace their version.
- **Full screen** gives the text the whole window. On a narrow window the editor opens full screen for you.
- **Cheat sheet** under the text shows the shape of the language.

An empty workspace asks three questions (what the system is called, who uses it, and what they do with it) and writes the first diagram for you.

To move a box, drag it where you want it. The box follows the pointer, and when you let go the page keeps the place and redraws the connectors. On a touch screen, tap a box to choose it first, then drag it. From the keyboard, focus a box and press **Shift** with an arrow key: each press moves it 16 units, and a short pause keeps the move. While you drag, the lines joined to the box follow it as simple right-angle lines, and when you let go the page redraws them with the full routing. A box can go in any direction, even above or left of where it started; the picture shifts to make room. Places are kept to an 8-unit grid and are stored in a file called `topo.layout.json` beside your `workspace.topo`. The same file is used by every export that draws the diagram, so a picture you exported looks like the page. **Auto-arrange this diagram**, at the top of the **Edit** tab, puts every box of the diagram you are looking at back to automatic placement. **Undo last save** takes a move back, like any other save. The file looks like this, and you can edit it by hand:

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

The [Topo language reference](./dsl.md#35-where-boxes-sit) lists what each part means.

The **Problems** tab lists every error and warning in the workspace with its file and line. The number on the tab tells you how many there are.

Your comments and layout stay as they were. Topologue changes only the lines it has to. If you edit the files in another program, the page reloads on its own, unless you have unsaved text in the editor.

Good to know:

- **Save writes real files.** To try it safely, serve a copy. `topo examples --out playground` writes a copy of the examples, and `topo serve playground` opens it.
- **A folder of workspaces gets a selector.** If the folder you give has no `workspace.topo` but the folders inside it do, the page opens the first one. The **Workspace** menu is the first thing in the header, before the **Views** menu, because you choose what to look at first and then which picture of it. It lists each workspace by the title it gives itself (the text after its name on the `workspace` line), or by its folder name when it has none, and it switches to any of the others.
- **You can make a new workspace from the page.** In a folder of workspaces, press **New workspace** beside the selector, give it a folder name and, if you like, a title, and press **Create**. Topologue makes the folder, writes a `workspace.topo` in it and opens it. It is saved on the spot, in the folder you are serving, and the form says which folder that is. Nothing more needs saving, and you will find it there the next time you run `topo serve` on that folder. With no workspace named, `topo serve` opens `~/.topo/workspaces` once that folder exists (`topo home --init` makes it), so run that once and your workspaces always come back. If you have never run it, a first `topo serve` makes that folder for you. It does not offer the button in the examples copy. In an empty folder the page offers the same form on its own. It never overwrites a folder that is already there. The file it writes for the name `my-shop` and the title `My shop` is:

```topo
workspace my-shop "My shop"

person user "User"

system app "App" {
  container web "Web"
}

user -> app.web "uses"
```

  Open a single workspace and the button is not there, because a single workspace has no folder to make the new one in. Run `topo serve` with no workspace, or give it a folder of workspaces.
- **Only your computer can open the page.** It listens on `127.0.0.1`, and every change needs a key that only the page knows.
- **Topologue refuses a change that would break the workspace**, such as an owner that is not a team. It tells you why.
- **It does not change imported workspaces.** They belong to someone else.
- **Undo remembers your last 50 saves, and only while the server runs.** If you stop it, undo with git or by hand.
- **Press Ctrl+C in the terminal to stop.**

## Get help from the program

`topo help` lists every command. `topo help export` shows one command: what it is for, its options, examples to copy and what to do next. `topo export --help` shows the same page. If you mistype a command, `topo` suggests the right one. Output is coloured in a terminal; set `NO_COLOR=1` to turn that off.

```sh
topo help
topo help export
```

To report a problem, say which version you have and what it runs on:

```sh
topo version
```

It prints the version, then Node.js and your system. `topo --version` prints only the number, for scripts.

## Keep your files in one place

`topo` has a home folder, `~/.topo`. Create it once:

```sh
topo home --init
```

It holds a `workspaces` folder for your own workspaces, a copy of the examples, and `config.json` for your settings (the port `topo serve` uses and the format `topo export` uses). Put a workspace in `~/.topo/workspaces/my-shop`, then run `topo serve` from any folder to open it. `topo home` tells you where the folder is and what is in it. Set `TOPO_HOME` to use a different folder. See [`topo home`](reference/cli.md#home) for the details.

## Learn from the examples

The `examples` folder has twenty-seven workspaces. If you are not sure where to start, find your role in the first table. Open any of them in the browser editor, or export them:

```sh
topo serve examples/banking --port 5000
topo export examples/event-driven --format html --out output
```

| If you are | Start with | You will learn |
| --- | --- | --- |
| New to Topologue | [starter](../examples/starter/workspace.topo) | The few words you need: things, connections, a flow |
| An enterprise architect | [banking](../examples/banking/workspace.topo) | Organisations, domains, ownership, rules and decisions at scale |
| A software architect | [acme-retail](../examples/acme-retail/workspace.topo) | Systems, containers, components, contracts and views |
| An API or integration developer | [api-platform](../examples/api-platform/workspace.topo), [event-driven](../examples/event-driven/workspace.topo) | OpenAPI and AsyncAPI files drawn and browsed |
| A platform, cloud or SRE engineer | [cloud-estate](../examples/cloud-estate/workspace.topo), [reference-architectures](../examples/reference-architectures/workspace.topo) | Deployments, scale, cloud service icons, layers |
| A compliance or risk lead | [compliance-status](../examples/compliance-status/workspace.topo) | Red, amber and green for each system, pod and organisation, with the reason for every one that is not green |
| A security architect | [security-architecture](../examples/security-architecture/workspace.topo), [crypto-bill](../examples/crypto-bill/workspace.topo) | Trust boundaries, PCI scope, keys, rules that check access, TLS versions and quantum safety |
| A supply-chain or compliance engineer | [software-bill](../examples/software-bill/workspace.topo), [hardware-bill](../examples/hardware-bill/workspace.topo), [bills-together](../examples/bills-together/workspace.topo) | A software or hardware bill of materials imported and checked: licences, vulnerabilities, dependencies, what ships it |
| An SRE who wants to know what has no spare | [platform-runtime](../examples/platform-runtime/workspace.topo) | What runs once, what is not placed, and which connections cross a boundary unprotected |
| A data architect or engineer | [data-platform](../examples/data-platform/workspace.topo) | Sources, a lake, a warehouse and where each runs |
| An ML or AI engineer | [ai-platform](../examples/ai-platform/workspace.topo) | Agents, retrieval, vector stores, training and monitoring |
| A transformation or migration lead | [migration-roadmap](../examples/migration-roadmap/workspace.topo) | Lifecycle, and rules that keep new software off the old |
| An engineering manager | [team-ownership](../examples/team-ownership/workspace.topo), [federated](../examples/federated/workspace.topo) | Teams, ownership and one workspace per team |
| An IoT or network engineer | [iot-edge](../examples/iot-edge/workspace.topo) | Devices, edge, network and cloud in one picture |
| A product manager or analyst | [product-journey](../examples/product-journey/workspace.topo) | Flows told in the customer's words |
| Someone who wants every symbol | [element-kinds](../examples/element-kinds/workspace.topo), [icon-gallery](../examples/icon-gallery/workspace.topo), [views-gallery](../examples/views-gallery/workspace.topo) | Every element kind, shape and view |

| Example | What it shows | Size |
| --- | --- | --- |
| [starter](../examples/starter/workspace.topo) | The smallest useful workspace: a shop, a database, a payment provider and one flow. Start here. | 8 things |
| [element-kinds](../examples/element-kinds/workspace.topo) | Every kind of thing the language knows that the others do not use: teams, roles, libraries, zones, nodes, functions and states. | 16 things |
| [views-gallery](../examples/views-gallery/workspace.topo) | Every kind of view, and how to filter one with `include` and `exclude`. | 34 things |
| [api-platform](../examples/api-platform/workspace.topo) | A gateway in front of services, each with an OpenAPI file, plus shared data types. | 21 things |
| [event-driven](../examples/event-driven/workspace.topo) | Producers, a Kafka broker, consumers, a dead-letter queue and an AsyncAPI file. | 36 things |
| [data-platform](../examples/data-platform/workspace.topo) | Sources, a lake, a warehouse and dashboards, running across zones, nodes and functions. | 38 things |
| [acme-retail](../examples/acme-retail/workspace.topo) | A retailer with teams, contracts, a decision record, rules and an import from another organisation. | 38 things |
| [acme-payments](../examples/acme-payments/workspace.topo) | The payments organisation that Acme Retail imports. | 8 things |
| [banking](../examples/banking/workspace.topo) | **A whole enterprise.** Five organisations, 11 domains, 21 teams, 20 systems (three of them from the platform workspace), 13 contracts, six rules, four decisions, four flows, nine saved views and two deployments across three regions. | 172 things |
| [banking-platform](../examples/banking-platform/workspace.topo) | Technology's own workspace, imported by `banking` as `platform`: sign-in, the gateway and monitoring. | 21 things |
| [icon-gallery](../examples/icon-gallery/workspace.topo) | Every shape Topologue draws, one box each, and the shapes picked from an `icon` name or a `technology`. It also draws a class diagram, a state machine, an activity diagram, a BPMN process, a network diagram, a use case diagram, an entity-relationship diagram and a flowchart from those shapes. | 230 things |
| [cloud-estate](../examples/cloud-estate/workspace.topo) | A storefront on a cloud, with an icon for every kind of building block, two deployments on two clouds (with provider, size and scaling), and services from AWS, Azure and Google Cloud picked by name. | 58 things |
| [icon-catalogue](../examples/icon-catalogue/workspace.topo) | **Every cloud and platform service icon, one box each:** 1,661 icons from 21 providers, 24 to a system so that each picture stays readable. Open it in the browser editor to see them all. | 1,745 things |
| [reference-architectures](../examples/reference-architectures/workspace.topo) | **Five real-looking architectures drawn with service icons:** a serverless shop on AWS, an enterprise app on Azure, an analytics pipeline on Google Cloud, a platform on Kubernetes, and one product spread over many providers. Open it in the browser editor to try the icons in context. | 86 things |
| [software-bill](../examples/software-bill/workspace.topo) | **For a supply-chain or compliance engineer.** A software bill of materials for a Node.js service, imported with `topo import` (the CycloneDX file in JSON and XML and an SPDX file are in the folder), with rules over its licences and vulnerabilities, a view of what its web framework brings in, and the system that ships it. | 17 things |
| [hardware-bill](../examples/hardware-bill/workspace.topo) | **For a firmware or hardware supply-chain engineer.** A hardware bill of materials for a cold-chain sensor board, imported with `topo import`: devices, firmware images with their hashes, and a library with a known vulnerability, with rules and a view of what the firmware needs. | 10 things |
| [bills-together](../examples/bills-together/workspace.topo) | **For a release manager.** Both bills in one workspace: the software bill of the orders service and the cryptographic bill of the payments gateway, each imported from its own example, and a payments release that installs the gateway. One Bill of materials picture shows both, in their own colours, and one rule stops a release that has weak cryptography. |
| [compliance-status](../examples/compliance-status/workspace.topo) | **For a compliance or risk lead.** Three systems under a pod and an organisation: one red for a high vulnerability, one amber for a medium one, one green. The Compliance picture is a board with the worst at the top, and says why for every red and amber. |
| [crypto-bill](../examples/crypto-bill/workspace.topo) | **For a security architect.** A cryptographic bill of materials for a payment gateway, imported with `topo import`: algorithms, a key, a certificate and TLS 1.3, tagged for quantum safety, with a rule against weak cryptography. Its Security tab marks what is not quantum safe. | 11 things |
| [platform-runtime](../examples/platform-runtime/workspace.topo) | **For a platform or security engineer.** A storefront and a shop backend on one cluster, with protocol and data on every connection. Its Infrastructure tab marks what runs once and what is not placed; its Security tab flags a card payment over `http` and a session store on TLS 1.0. | 20 things |
| [security-architecture](../examples/security-architecture/workspace.topo) | **For a security architect.** A network edge, a payments system with a key service and a card vault, an identity provider and security monitoring. It tags what is in PCI scope and has three rules that check who may reach the card vault. | 20 things |
| [ai-platform](../examples/ai-platform/workspace.topo) | **For an ML or AI engineer.** A support assistant with an agent, a retriever, an embedding service, a vector index and an output checker, and the training side: pipeline, feature store, model registry and monitoring. | 19 things |
| [migration-roadmap](../examples/migration-roadmap/workspace.topo) | **For a transformation lead.** A mainframe being replaced one product at a time. Each box has a lifecycle (production, deprecated, experimental) and two rules stop new software depending on the old. | 19 things |
| [team-ownership](../examples/team-ownership/workspace.topo) | **For an engineering manager.** An organisation of domains and teams, each team tagged with its type, who owns which system, how the teams work together, and two ownership rules. Open its **Team topology** view. | 24 things |
| [iot-edge](../examples/iot-edge/workspace.topo) | **For an IoT or network engineer.** Sensors and gateways on trucks, a router and an edge function at a depot, a cloud stream and time-series store, and where each piece runs. | 22 things |
| [product-journey](../examples/product-journey/workspace.topo) | **For a product manager or business analyst.** A diner books a table. Two flows tell the journey in the customer's words, with the systems behind each step. | 17 things |
| [federated](../examples/federated/workspace.topo) | Three teams, each with their own workspace, pulled together by a root workspace. | 20 things |

The **banking** example is the one to read if you work in a large company. It is split across files in the order you would read it: `org/` says who is in the company, `systems/` says what they run, `flows.topo` and `deployment.topo` say how it works and where, and `governance.topo` holds the rules and the views. The rules in it catch real mistakes. For example, only the card service may use the card vault, and calls into payments from another organisation need an agreement.

A test loads every example, so none of them can go out of date.

## Formats

Use the name in the first column after `--format`.

### For reading and sharing

| Format | You get | Good for |
| --- | --- | --- |
| `html` | One interactive page | Exploring with others |
| `svg` | A sharp picture for each view | Websites and wikis |
| `png` | A bitmap picture for each view | Chat and slides |
| `pdf` | One page for each view | Printing and sending |
| `docx` | A Word document with pictures and lists | Reports and reviews |
| `markdown` | A page and its pictures | A git repository |
| `confluence` | Page source and pictures | Confluence |
| `notion` | Markdown with Mermaid diagrams | Notion |

**Confluence:** Topologue writes the files but does not publish them. Upload the pictures in `attachments` to your page. Then add the content of `page.xhtml`, which needs a way to edit the page's storage format. Your Confluence administrator can tell you how.

**Notion:** import `notion.md` into Notion as Markdown. The steps are under [What to do with the files](#what-to-do-with-the-files).

### For other tools

| Format | What it draws |
| --- | --- |
| `mermaid` | Architecture, flow, class and data diagrams |
| `plantuml` | Flows and classes |
| `c4plantuml` | Architecture views |
| `structurizr`, `likec4` | Architecture models |
| `d2`, `graphviz`, `excalidraw`, `tikz` | Any view |
| `nomnoml` | Views and classes |
| `pikchr`, `ditaa`, `svgbob`, `goat` | Architecture and flows |
| `umlet` | Classes |
| `dbml`, `erd` | Data |
| `bpmn`, `actdiag`, `seqdiag` | Flows |
| `blockdiag` | The inside of a system |
| `nwdiag` | Deployments |
| `vega`, `vegalite` | Charts of who depends on whom |

### For other systems

| Format | You get |
| --- | --- |
| `backstage` | A catalog file for Backstage |
| `json` | Your whole model |
| `jsonschema` | Your schemas |
| `cyclonedx`, `spdx`, `cyclonedx-xml` | A software, hardware or cryptographic bill of materials, written from the parts of a system |

Bill formats need a system that holds parts (a `library` element, or the tag `bill-of-materials`). Data formats need at least one `schema` with fields. Flow formats need a `flow`. `nwdiag` needs a `deployment`.

## When something goes wrong

**`No workspace.topo found at …`**
Check the folder name. It must contain a file called `workspace.topo`. You can also give the path of a `.topo` file.

**`Cannot resolve 'shop.database'`**
An arrow or setting points at a name that does not exist. Check the spelling and the full dotted path. Nothing is exported until you fix it.

**`EADDRINUSE`, or `address already in use`**
Another program uses that port. Run `topo serve` again with a different `--port`.

**`this export writes files; add --out <dir>`**
The format makes several files, or a file that is not text. Add `--out`.

**`unknown format '…'`**
Run `topo --help` to see the names.

**`no such view`**
Check the view name. See [Choose what to draw](#choose-what-to-draw).

**`no view of the type this format draws`**
Your description has nothing for that format to show. For example, `nwdiag` needs a `deployment`.

**`view '…' is too large for PNG`**
The picture would be more than 40 million pixels. Export it with `--format svg` or `--format pdf`, which have no size limit, or split the view into smaller ones. The message gives the size it would have been.

**Missing views after you added one**
Your own views replace the automatic landscape and system views. Flows, deployments and the inside of each system are still drawn. Add the others you want.

## What Topologue does not do yet

We would rather you know now.

- **Files for other tools have not been tried in those tools.** A tool could reject a file or lay it out badly.
- **Large diagrams can get busy.** Lines never run through a box, but they can cross each other, and a label can sit over a line. Smaller views read better.
- **There is no update command for icons, and no vendor logos.** The icons are the ones that come with Topologue. `topo icons` lists them.
- **Long names and labels are fitted.** A box name next to an icon goes on two lines, breaking at a space, dot, dash or underscore, and is shortened with `…` only if two lines are not enough. A connector label is shortened after 24 letters so that it fits the gap between boxes. In PNG the `…` is drawn as three dots. The interactive page and SVG keep the full text in their descriptions.
- **PNG and Word pictures use a simple block font.** PNG shows other alphabets as `?`, and so does PDF for alphabets beyond Western European. Use SVG or HTML for those.
- **You cannot edit diagrams** and save the changes back to your description.
- **You cannot import diagrams from other tools.** `topo import` reads bills of materials (CycloneDX and SPDX JSON) and nothing else, and does not read XML.
- **There is no `.drawio` or Visio export.**
- **`state` and a view's `preset` are read but not used.** They do not change any picture yet.
- **`topo check` reads your workspace, not your diagrams by eye.** It compares exported files byte for byte with a fresh export. It does not look inside OpenAPI or AsyncAPI files for mistakes beyond what loading them reports.
- **The browser editor has limits.** It does not change OpenAPI or AsyncAPI files, by design: edit them in your own tool and the page reloads them when you save. It has been tested with scripted checks but has not yet been tried by hand in a browser, so please tell us what breaks.

The [product specification](../SPEC.md) describes what is planned, and has a table with the status of every requirement. The [README](../README.md) is a short overview of the project.

## Words we use

| Word | Meaning |
| --- | --- |
| Workspace | The folder of files that describes your world |
| Element | Anything you name, such as a person or a system |
| Relationship | An arrow between two elements |
| Flow | Steps that happen in order |
| Schema | The shape of a piece of data |
| View | One diagram |
| Export | Turning your description into files |
