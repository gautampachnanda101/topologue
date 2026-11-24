# Mockup QA report

Generated 2026-11-23T08:39:41.353Z

## accessibility.html

### light · desktop  ([screenshot](accessibility.light.desktop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

### dark · desktop  ([screenshot](accessibility.dark.desktop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

## govuk-theme.html

### light · desktop  ([screenshot](govuk-theme.light.desktop.png))
No issues.

### dark · desktop  ([screenshot](govuk-theme.dark.desktop.png))
No issues.

## backstage.html

### light · desktop  ([screenshot](backstage.light.desktop.png))
**text-overlap** (1): span "shop/orders-api" ⟷ span "api/orders-api.yaml"
**word-split** (1): span "api/orders-api.yaml"

### dark · desktop  ([screenshot](backstage.dark.desktop.png))
**text-overlap** (1): span "shop/orders-api" ⟷ span "api/orders-api.yaml"
**word-split** (1): span "api/orders-api.yaml"
