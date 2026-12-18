/** A workspace that uses every statement shape and element kind, for the exporters. */
import { loadSources, type Model } from '@topologue/core';

export const load = (source: string, extra: Record<string, string> = {}): Model =>
  loadSources({ '/w/workspace.topo': source, ...extra }, '/w/workspace.topo');

const openapi = 'openapi: 3.0.3\ninfo: { title: Orders, version: "1" }\npaths:\n  /orders:\n    post: { responses: { "201": { description: ok } } }\n';

export const everything = `workspace all "Everything €" {
}
enterprise acme "Acme" {
  org retail "Retail" {
    domain commerce "Commerce" {
      pod checkout "Checkout" {
        lead "@a"
        channel "#c"
      }
      team search
    }
  }
}
person shopper "Shopper" "Buys things"
person anon "Ünknown ☃ |"
person pipe "|"
external bank "Bank" "Not ours"

system shop "Shop" "The shop" {
  owner acme.retail.commerce.checkout
  lifecycle production
  tags [customer-facing, pci]
  icon tech:shop
  website web "Web" {
    technology "Next.js"
  }
  container orders "Orders \\"main\\"" "Takes orders" {
    technology "Go"
    icon aws:ecs
    tags [core]
    provides api orders-api "Orders API" {
      openapi "./openapi.yaml"
      visibility internal
    }
    component pricing "Pricing" {
      technology "Go"
    }
    component tax
  }
  datastore db "Orders DB" {
    technology "PostgreSQL"
  }
  queue jobs "Jobs"
  library money
  container bare
}
system plain

shopper -> shop.web "places orders" { protocol https }
shopper -> shop.web "places orders"
anon -> shop.web
shop.web -> shop.orders.orders-api."POST /orders" "creates"
shop.web -> shop.orders.orders-api
shop.orders -> shop.db "reads and writes"
shop.orders ~> shop.jobs
shop.orders -> bank "charges"
shop.orders.pricing -> shop.orders.tax "asks"
plain -> shop "uses"
shop -> Order "reads"

flow buy "Buying" {
  shopper -> shop.web "clicks"
  shop.web -> shop.orders.orders-api "posts"
  shop.orders ~> shop.jobs
}
deployment production "Production" {
  region eu {
    cluster main "Main" "The cluster" {
      run shop.web replicas=2
      run shop.orders
    }
    database rds {
      run shop.db
      run shop.orders
    }
  }
}
schema Order "An order" {
  id: uuid required
  lines: Line[] required min=1 max=9
  customer: Customer
  billing: Customer required
  total: decimal required x-unit="GBP" description="Total"
  note: string nullable deprecated min=1 max=20 pattern="^.*$" owner="ops"
  mystery: Blob
  count: integer format="int32" default=1 example=2
}
schema Line {
  id: string
  qty: number
}
schema Customer "A customer" "Who pays" {
  name: string required
  seen: datetime
  born: date
  active: boolean
  extra: object
  tags: string[]
}
schema Empty
system nameless {
  container x
}
view nameless-inside {
  type container
  scope nameless
}
view every-step {
  type dynamic
}
flow one "One step" {
  anon -> plain "asks"
}
view ctx "Context" {
  type context
  scope shop
}
view inside "Inside" {
  type container
  scope shop
}
view parts {
  type component
  scope shop.orders
}
view land "Land" {
  type landscape
}
`;

export const all = (): Model => load(everything, { '/w/openapi.yaml': openapi });
