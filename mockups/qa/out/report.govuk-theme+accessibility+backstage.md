# Mockup QA report

Generated 2026-11-23T08:38:58.128Z

## govuk-theme.html

### light · desktop  ([screenshot](govuk-theme.light.desktop.png))
No issues.

### light · laptop  ([screenshot](govuk-theme.light.laptop.png))
No issues.

### light · mobile  ([screenshot](govuk-theme.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](govuk-theme.dark.desktop.png))
**axe:**
- [moderate] region (1): All page content should be contained by landmarks — #expNote

### dark · laptop  ([screenshot](govuk-theme.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](govuk-theme.dark.mobile.png))
No issues.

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

## backstage.html

### light · desktop  ([screenshot](backstage.light.desktop.png))
**word-split** (2): span "git.example.test/shop/orders-api"; span "blob/main/api/orders-api.yaml"

### light · laptop  ([screenshot](backstage.light.laptop.png))
No issues.

### light · mobile  ([screenshot](backstage.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](backstage.dark.desktop.png))
**word-split** (2): span "git.example.test/shop/orders-api"; span "blob/main/api/orders-api.yaml"

### dark · laptop  ([screenshot](backstage.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](backstage.dark.mobile.png))
No issues.
