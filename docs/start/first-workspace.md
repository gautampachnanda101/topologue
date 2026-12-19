---
title: Your first workspace
description: Describe a small online shop and see it drawn, in about ten minutes.
---

# Your first workspace

In ten minutes you will describe a small online shop in a text file and open the pictures Topologue draws from it. No drawing tool is involved.

## 1. Make a folder

```sh
mkdir my-shop
```

## 2. Write the description

Create `my-shop/workspace.topo` and paste this in:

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

Read it top to bottom, the way you would read a page. A team called Checkout owns a Shop. The shop has three parts. A customer uses it. The arrows say who talks to whom.

## 3. Draw it

```sh
npm run topo -- export my-shop --format html --out my-shop/output
```

Topologue prints where it wrote the file:

```text
my-shop/output/architecture.html
```

Open that file in your browser. You get one tab for each view: the whole landscape, the shop from outside, the shop from inside, and the checkout flow. It is a single file, so you can email it or put it on a shared drive.

## 4. Change it in the browser

```sh
npm run topo -- serve my-shop
```

Open the address it prints. Click a box, choose **Edit**, change something, and press **Save to files**. Your `.topo` file changes, and only the lines that had to.

[Tour of the editor](editor.md){ .md-button }

## What to try next

- Add a second system and connect it to the first.
- Export `svg` and `pdf` and look at them.
- Add a `deployment` to show where it runs. [Deployment](../concepts/deployment.md) shows how.
- Read the [language reference](../dsl.md) when you want every option.
