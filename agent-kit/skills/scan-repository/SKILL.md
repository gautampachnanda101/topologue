---
name: scan-repository
description: Scan a code repository for evidence of its architecture and draft a Topologue workspace from it, marking what was inferred. Use when asked to document, reverse-engineer, map or onboard onto an existing codebase, or when no .topo file exists yet.
---

# Scan a repository into a Topologue workspace

Read the repository, collect evidence, and draft a workspace that a person can confirm. Every element must come from something you found. Mark what you inferred, and ask about what you could not find.

## 0. Match the program

The language and the commands change between versions. Read them from the program you will run, not from a copy.

```sh
topo --version
topo language
```

Use `topo`. If it is not on the PATH, say so and stop: do not install it and do not try another way to run it. Tell the person how to install it themselves: `brew install gautampachnanda101/tap/topo` (macOS and Linux), `scoop install topo` on Windows (after `scoop bucket add gautampachnanda101 https://github.com/gautampachnanda101/scoop-bucket`), or `npm install --global @gpachnanda/topologue`. However it was installed, the command is the same. If this skill is older or newer than the program, `topo agent check` says so, and `topo agent install` brings the skills up to date.

## Ground rules

- **Read only.** Do not run the code, install anything or call a network service.
- **Never open secrets.** Skip `.env*`, `*.pem`, `*.key`, `*credentials*`, `*secret*` and anything under a vault folder. Read the names of settings, never their values. Never copy a host name, password or token into a `.topo` file.
- **Stay in the repository.** Do not follow links to other repositories. Draw what they are as `external`, and say so.
- **Keep a list of evidence.** For each element and connection, note the file that shows it. You will report it at the end.

## How deep to go

Ask the person, or take what they said. If they said nothing, use **standard**.

| Depth | Reads | Draws | Use when |
| --- | --- | --- | --- |
| quick | The top-level folders, the README and the package or build files | The systems and the people who use them, and nothing inside a system | They want a first picture in minutes |
| standard | Everything quick reads, plus the entry points, the settings names, the deployment files and the data stores | Systems, their containers, data stores, external systems and the main connections | Most requests |
| thorough | Everything standard reads, plus the code that makes each connection | Standard, plus every connection with its protocol and each team's ownership | They will publish or review the result |

Say which depth you used in the report, and what the next depth would add. A
quicker depth never invents what a deeper one would have found: leave it out
and say it is not scanned.

## 1. Map the repository

```sh
git ls-files | head -300
git ls-files | sed 's#/[^/]*$##' | sort | uniq -c | sort -rn | head -40
```

Note the top-level folders that look like separate deployable things: `services/`, `apps/`, `packages/`, `cmd/`, one folder per service.

## 2. Find the evidence

Run each search. Each one that matches tells you something.

```sh
git ls-files | grep -Ei '(^|/)(docker-compose[^/]*\.ya?ml|compose\.ya?ml)$'
git ls-files | grep -Ei '(^|/)(Dockerfile[^/]*|Chart\.yaml|kustomization\.ya?ml)$'
git ls-files | grep -Ei '\.(tf|bicep)$|(^|/)(serverless|template)\.ya?ml$|(^|/)cdk\.json$'
git ls-files | grep -Ei '(openapi|swagger|asyncapi)[^/]*\.(ya?ml|json)$'
git ls-files | grep -Ei '(^|/)(CODEOWNERS|OWNERS)$|(^|/)catalog-info\.ya?ml$'
git ls-files | grep -Ei '(^|/)(docs?/)?(adr|decisions?)/.*\.md$'
git ls-files | grep -E '(^|/)(package\.json|go\.mod|pom\.xml|build\.gradle(\.kts)?|pyproject\.toml|requirements[^/]*\.txt|Cargo\.toml)$'
```

| You find | It means | Draw it as |
| --- | --- | --- |
| A service in `docker-compose` or a Kubernetes `Deployment` | a running thing | a `container` inside a `system`, with its image or language as `technology` |
| An image such as `postgres`, `mysql`, `mongo`, `redis` | a datastore | a `datastore` |
| An image or dependency such as `kafka`, `rabbitmq`, `nats`, an SQS or Pub/Sub name | a message broker | a `container` with `technology` set to the broker; connect with `~>` |
| `depends_on`, a service URL variable name, a client library | a connection | `a -> b "what it does"` |
| An `openapi` or `asyncapi` file | a contract | `provides api` or `provides events` on the container that serves it |
| `CODEOWNERS` entries, a `catalog-info.yaml` owner | who owns it | a `team`, and `owner <team>` on the system |
| A folder under `adr/` or `decisions/` | a decision | a `decision` that `affects` the elements it names |
| Terraform `aws_*`, `google_*` or `azurerm_*` resources | where it runs | a `deployment` (see the draw skill) |
| An SDK for a payment, mail or identity provider | someone else's system | an `external` |

## 3. Draft the workspace

Name things by what they are, not by their folder. Give every element a short id, a title and, if the code says it, `technology`.

Tag anything you inferred rather than read directly, so a person can find it:

```topo
workspace scanned "Orders platform (drafted from the repository)"

team orders-team "Orders team"

system orders "Orders" "Takes and tracks customer orders" {
  owner orders-team
  tags [inferred]

  container api "Orders API" {
    technology "Go"
  }
  container worker "Order worker" {
    technology "Go"
    tags [inferred]
  }
  datastore db "Orders database" {
    technology "PostgreSQL"
  }
}

external mail "Mail provider" "Sends order emails"

orders.api -> orders.db "reads and writes"
orders.api ~> orders.worker "queues work"
orders.worker -> mail "sends confirmations"
```

When the repository is large, put each service in its own file under `systems/` and import them from `workspace.topo`.

## 4. Ask about the gaps

Before you write the final workspace, list for the user:

1. Each element or connection you **inferred**, with the file that made you think so.
2. Each thing you **could not tell**: the owner of a service, what talks to a datastore, what is external.
3. Anything in the repository that **looks abandoned**: a service with no caller, a folder with no build.

Wait for answers. Do not fill gaps with guesses.

## 5. Check and report

```sh
topo check scanned
topo export scanned --format svg --out diagrams
```

Fix every error. Then report the elements you drew, the evidence for each, what you left out and why, and what is still unconfirmed.
