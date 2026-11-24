# Mockup QA report

Generated 2026-11-23T08:29:11.868Z

## backstage.html

### light · desktop  ([screenshot](backstage.light.desktop.png))
**axe:**
- [moderate] region (5): All page content should be contained by landmarks — .crumbs | h1 | .ent-title > .tag:nth-child(2) | .tag:nth-child(3)

### light · laptop  ([screenshot](backstage.light.laptop.png))
No issues.

### light · mobile  ([screenshot](backstage.light.mobile.png))
**page-overflow-x** (1): document is 636px wide in a 390px viewport
**control-offscreen-x** (5): a.side-brand "dpDeveloper portalexample-shop internal"; a "Docs"; a "Schema graph"; a "Settings"; button#themeQuick.btn.ghost "Light"

### dark · desktop  ([screenshot](backstage.dark.desktop.png))
**axe:**
- [moderate] region (5): All page content should be contained by landmarks — .crumbs | h1 | .ent-title > .tag:nth-child(2) | .tag:nth-child(3)

### dark · laptop  ([screenshot](backstage.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](backstage.dark.mobile.png))
**page-overflow-x** (1): document is 636px wide in a 390px viewport
**control-offscreen-x** (5): a.side-brand "dpDeveloper portalexample-shop internal"; a "Docs"; a "Schema graph"; a "Settings"; button#themeQuick.btn.ghost "Dark"

## govuk-theme.html

### light · desktop  ([screenshot](govuk-theme.light.desktop.png))
**axe:**
- [serious] label-content-name-mismatch (9): Elements must have their visible text as part of their accessible name — g[data-id="op_list"] | g[data-id="op_create"] | g[data-id="op_get"] | g[data-id="op_cust"]
- [moderate] region (2): All page content should be contained by landmarks — .govuk-phase-banner | .crown-note
**target-size<24** (3): a "Home" 43x21; a "Orders API" 78x21; a#crumbKind "Schemas" 67x21

### light · laptop  ([screenshot](govuk-theme.light.laptop.png))
**target-size<24** (3): a "Home" 43x21; a "Orders API" 78x21; a#crumbKind "Schemas" 67x21

### light · mobile  ([screenshot](govuk-theme.light.mobile.png))
**target-size<24** (3): a "Home" 43x21; a "Orders API" 78x21; a#crumbKind "Schemas" 67x21
**word-split** (1): code "theme-govuk"

### dark · desktop  ([screenshot](govuk-theme.dark.desktop.png))
**axe:**
- [serious] label-content-name-mismatch (9): Elements must have their visible text as part of their accessible name — g[data-id="op_list"] | g[data-id="op_create"] | g[data-id="op_get"] | g[data-id="op_cust"]
- [moderate] region (2): All page content should be contained by landmarks — .govuk-phase-banner | .crown-note
**target-size<24** (3): a "Home" 43x21; a "Orders API" 78x21; a#crumbKind "Schemas" 67x21
**light-fill-in-dark** (10): div.page-bg "BetaThis is a new service. Help us impro" fill rgb(255, 255, 255) 1440x1349; a#t-graph.govuk-tabs__tab "Graph" fill rgb(255, 255, 255) 95x51; a#t-tree.govuk-tabs__tab "Tree" fill rgb(243, 242, 241) 80x47; a#t-edit.govuk-tabs__tab "Edit" fill rgb(243, 242, 241) 75x47; div#graph.g.vdg "200 (array)request body400200404200404cu" fill rgb(255, 255, 255) 789x518; path.vdg-shape fill rgb(255, 255, 255) 400x222 …

### dark · laptop  ([screenshot](govuk-theme.dark.laptop.png))
**target-size<24** (3): a "Home" 43x21; a "Orders API" 78x21; a#crumbKind "Schemas" 67x21
**light-fill-in-dark** (5): div.page-bg "BetaThis is a new service. Help us impro" fill rgb(255, 255, 255) 1180x1349; a#t-graph.govuk-tabs__tab "Graph" fill rgb(255, 255, 255) 95x51; a#t-tree.govuk-tabs__tab "Tree" fill rgb(243, 242, 241) 80x47; a#t-edit.govuk-tabs__tab "Edit" fill rgb(243, 242, 241) 75x47; div#graph.g.vdg "200 (array)request body400200404200404cu" fill rgb(255, 255, 255) 774x518

### dark · mobile  ([screenshot](govuk-theme.dark.mobile.png))
**target-size<24** (3): a "Home" 43x21; a "Orders API" 78x21; a#crumbKind "Schemas" 67x21
**light-fill-in-dark** (1): div.page-bg "BetaThis is a new service. Help us impro" fill rgb(255, 255, 255) 390x1944
**word-split** (1): code "theme-govuk"
