# Mockup QA report

Generated 2026-11-23T08:37:57.006Z

## backstage.html

### light · desktop  ([screenshot](backstage.light.desktop.png))
**target-size<24** (1): a "orders-service" 89x20
**word-split** (1): dd.mono "url:https://git.example.test/shop/orders"

### light · laptop  ([screenshot](backstage.light.laptop.png))
**target-size<24** (1): a "orders-service" 89x20
**word-split** (1): dd.mono "url:https://git.example.test/shop/orders"

### light · mobile  ([screenshot](backstage.light.mobile.png))
**control-offscreen-x** (1): a "Decisions (6)"
**target-size<24** (1): a "orders-service" 89x20
**word-split** (1): dd.mono "url:https://git.example.test/shop/orders"

### dark · desktop  ([screenshot](backstage.dark.desktop.png))
**target-size<24** (1): a "orders-service" 89x20
**word-split** (1): dd.mono "url:https://git.example.test/shop/orders"

### dark · laptop  ([screenshot](backstage.dark.laptop.png))
**target-size<24** (1): a "orders-service" 89x20
**word-split** (1): dd.mono "url:https://git.example.test/shop/orders"

### dark · mobile  ([screenshot](backstage.dark.mobile.png))
**control-offscreen-x** (1): a "Decisions (6)"
**target-size<24** (1): a "orders-service" 89x20
**word-split** (1): dd.mono "url:https://git.example.test/shop/orders"

## govuk-theme.html

### light · desktop  ([screenshot](govuk-theme.light.desktop.png))
No issues.

### light · laptop  ([screenshot](govuk-theme.light.laptop.png))
No issues.

### light · mobile  ([screenshot](govuk-theme.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](govuk-theme.dark.desktop.png))
**light-fill-in-dark** (16): div.page-bg "BetaThis is a new service. Help us impro" fill rgb(255, 255, 255) 1440x1353; a#t-graph.govuk-tabs__tab "Graph" fill rgb(255, 255, 255) 95x51; a#t-tree.govuk-tabs__tab "Tree" fill rgb(243, 242, 241) 80x47; a#t-edit.govuk-tabs__tab "Edit" fill rgb(243, 242, 241) 75x47; div#graph.g.vdg "cycleGET/orders List orders POST/orders " fill rgb(255, 255, 255) 789x518; path.vdg-shape fill rgb(255, 255, 255) 248x150 …

### dark · laptop  ([screenshot](govuk-theme.dark.laptop.png))
**light-fill-in-dark** (8): div.page-bg "BetaThis is a new service. Help us impro" fill rgb(255, 255, 255) 1180x1353; a#t-graph.govuk-tabs__tab "Graph" fill rgb(255, 255, 255) 95x51; a#t-tree.govuk-tabs__tab "Tree" fill rgb(243, 242, 241) 80x47; a#t-edit.govuk-tabs__tab "Edit" fill rgb(243, 242, 241) 75x47; div#graph.g.vdg "cycleGET/orders List orders POST/orders " fill rgb(255, 255, 255) 774x518; path.vdg-shape fill rgb(255, 255, 255) 243x147 …

### dark · mobile  ([screenshot](govuk-theme.dark.mobile.png))
**light-fill-in-dark** (1): div.page-bg "BetaThis is a new service. Help us impro" fill rgb(255, 255, 255) 390x1948

## accessibility.html

### light · desktop  ([screenshot](accessibility.light.desktop.png))
**axe:**
- [serious] color-contrast (4): Elements must meet minimum color contrast ratio thresholds — .panel:nth-child(1) > table > tbody > tr:nth-child(19) > td:nth-child(2) > .sw[aria-hidden="true"] | .panel:nth-child(1) > table > tbody > tr:nth-child(26) > td:nth-child(2) > .sw[aria-hidden="true"] | .panel:nth-child(2) > table > tbody > tr:nth-child(6) > td:nth-child(2) > .sw[aria-hidden="true"] | .panel:nth-child(2) > table > tbody > tr:nth-child(19) > td:nth-child(2) > .sw[aria-hidden="true"]
**target-size<24** (2): input#tsToggle 18x18; input#rmToggle 18x18
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"
**focus-not-visible** (9): g "GET /orders produces Order, 200 (array)"; g "POST /orders consumes Order, request body"; g "GET /orders/{id} produces Order, 200"; g "OrderCreated references Order via payload. Crosses documents."; g "Order references Customer via customer. Crosses documents."; g "Order references OrderLine via lines[]" …

### light · laptop  ([screenshot](accessibility.light.laptop.png))
**target-size<24** (2): input#tsToggle 18x18; input#rmToggle 18x18
**text-overlap** (3): text.vdg-name "Address" ⟷ span.verb "(404)"; text.vdg-branch-label "oneOf" ⟷ span.muted "Operation"; text.vdg-name "Category" ⟷ span.muted "Operation"

### light · mobile  ([screenshot](accessibility.light.mobile.png))
**target-size<24** (2): input#tsToggle 18x18; input#rmToggle 18x18
**label-wraps** (2): th "Eyebrows (deep gold) on paper"; th "Eyebrows (deep gold) on paper"

### dark · desktop  ([screenshot](accessibility.dark.desktop.png))
**axe:**
- [serious] color-contrast (4): Elements must meet minimum color contrast ratio thresholds — .panel:nth-child(1) > table > tbody > tr:nth-child(19) > td:nth-child(2) > .sw[aria-hidden="true"] | .panel:nth-child(1) > table > tbody > tr:nth-child(26) > td:nth-child(2) > .sw[aria-hidden="true"] | .panel:nth-child(2) > table > tbody > tr:nth-child(6) > td:nth-child(2) > .sw[aria-hidden="true"] | .panel:nth-child(2) > table > tbody > tr:nth-child(19) > td:nth-child(2) > .sw[aria-hidden="true"]
**target-size<24** (2): input#tsToggle 18x18; input#rmToggle 18x18
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

### dark · laptop  ([screenshot](accessibility.dark.laptop.png))
**target-size<24** (2): input#tsToggle 18x18; input#rmToggle 18x18
**text-overlap** (3): text.vdg-name "Address" ⟷ span.verb "(404)"; text.vdg-branch-label "oneOf" ⟷ span.muted "Operation"; text.vdg-name "Category" ⟷ span.muted "Operation"

### dark · mobile  ([screenshot](accessibility.dark.mobile.png))
**target-size<24** (2): input#tsToggle 18x18; input#rmToggle 18x18
**label-wraps** (2): th "Eyebrows (deep gold) on paper"; th "Eyebrows (deep gold) on paper"
