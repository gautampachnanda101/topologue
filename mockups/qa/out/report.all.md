# Mockup QA report

Generated 2026-11-23T22:47:16.319Z

## accessibility.html

### light · desktop  ([screenshot](accessibility.light.desktop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

### light · laptop  ([screenshot](accessibility.light.laptop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.verb "(404)"; text.vdg-branch-label "oneOf" ⟷ span.muted "Operation"; text.vdg-name "Category" ⟷ span.muted "Operation"

### light · mobile  ([screenshot](accessibility.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](accessibility.dark.desktop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

### dark · laptop  ([screenshot](accessibility.dark.laptop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.verb "(404)"; text.vdg-branch-label "oneOf" ⟷ span.muted "Operation"; text.vdg-name "Category" ⟷ span.muted "Operation"

### dark · mobile  ([screenshot](accessibility.dark.mobile.png))
No issues.

## adr.html

### light · desktop  ([screenshot](adr.light.desktop.png))
No issues.

### light · laptop  ([screenshot](adr.light.laptop.png))
No issues.

### light · mobile  ([screenshot](adr.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](adr.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](adr.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](adr.dark.mobile.png))
No issues.

## ai-chat.html

### light · desktop  ([screenshot](ai-chat.light.desktop.png))
No issues.

### light · laptop  ([screenshot](ai-chat.light.laptop.png))
No issues.

### light · mobile  ([screenshot](ai-chat.light.mobile.png))
**control-offscreen-x** (1): button#tab-term "Terminal agent"
**label-wraps** (1): button "02Add a loyaltyTier enum (bronze, silver"

### dark · desktop  ([screenshot](ai-chat.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](ai-chat.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](ai-chat.dark.mobile.png))
**control-offscreen-x** (1): button#tab-term "Terminal agent"
**label-wraps** (1): button "02Add a loyaltyTier enum (bronze, silver"

## architecture-c4.html

### light · desktop  ([screenshot](architecture-c4.light.desktop.png))
No issues.

### light · laptop  ([screenshot](architecture-c4.light.laptop.png))
No issues.

### light · mobile  ([screenshot](architecture-c4.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](architecture-c4.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](architecture-c4.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](architecture-c4.dark.mobile.png))
No issues.

## backstage.html

### light · desktop  ([screenshot](backstage.light.desktop.png))
No issues.

### light · laptop  ([screenshot](backstage.light.laptop.png))
No issues.

### light · mobile  ([screenshot](backstage.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](backstage.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](backstage.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](backstage.dark.mobile.png))
No issues.

## diagram-import.html

### light · desktop  ([screenshot](diagram-import.light.desktop.png))
**svg-label-collision** (1): text "±" ⟷ text "warehouseAddress"

### light · laptop  ([screenshot](diagram-import.light.laptop.png))
**svg-label-collision** (1): text "±" ⟷ text "warehouseAddress"

### light · mobile  ([screenshot](diagram-import.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](diagram-import.dark.desktop.png))
**svg-label-collision** (1): text "±" ⟷ text "warehouseAddress"

### dark · laptop  ([screenshot](diagram-import.dark.laptop.png))
**svg-label-collision** (1): text "±" ⟷ text "warehouseAddress"

### dark · mobile  ([screenshot](diagram-import.dark.mobile.png))
No issues.

## diagram-style.html

### light · desktop  ([screenshot](diagram-style.light.desktop.png))
**target-size<24** (2): input#overlayChk 18x18; input#monoChk 18x18
**label-wraps** (1): th "Status (reserved)"

### light · laptop  ([screenshot](diagram-style.light.laptop.png))
**target-size<24** (2): input#overlayChk 18x18; input#monoChk 18x18
**label-wraps** (1): th "Status (reserved)"

### light · mobile  ([screenshot](diagram-style.light.mobile.png))
**target-size<24** (2): input#overlayChk 18x18; input#monoChk 18x18
**label-wraps** (1): th "Status (reserved)"

### dark · desktop  ([screenshot](diagram-style.dark.desktop.png))
**target-size<24** (2): input#overlayChk 18x18; input#monoChk 18x18
**label-wraps** (1): th "Status (reserved)"

### dark · laptop  ([screenshot](diagram-style.dark.laptop.png))
**target-size<24** (2): input#overlayChk 18x18; input#monoChk 18x18
**label-wraps** (1): th "Status (reserved)"

### dark · mobile  ([screenshot](diagram-style.dark.mobile.png))
**target-size<24** (2): input#overlayChk 18x18; input#monoChk 18x18
**label-wraps** (1): th "Status (reserved)"

## dsl-editor.html

### light · desktop  ([screenshot](dsl-editor.light.desktop.png))
**axe:**
- [serious] label-content-name-mismatch (1): Elements must have their visible text as part of their accessible name — g[data-id="payments.psp"]
**text-overlap** (40): pre.ce-hl "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-c "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-k "person" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-d "customer" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Customer"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Buys things online"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin" …
**word-split** (1): pre.ce-hl "// systems/shop.topo: the customer-facin"

### light · laptop  ([screenshot](dsl-editor.light.laptop.png))
**control-offscreen-x** (2): button#tab-7 "flows.topo"; button#tab-8 "governance.topo"
**text-overlap** (40): pre.ce-hl "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-c "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-k "person" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-d "customer" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Customer"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Buys things online"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin" …
**word-split** (1): pre.ce-hl "// systems/shop.topo: the customer-facin"

### light · mobile  ([screenshot](dsl-editor.light.mobile.png))
**control-offscreen-x** (9): button "Acme Logistics (imported)"; button#tab-2 "systems/shop.topo 3"; button#tab-3 "systems/catalogue.topo 2"; button#tab-4 "systems/messaging.topo 1"; button#tab-5 "systems/loyalty.topo 1"; button#tab-6 "deploy.topo" …
**text-overlap** (40): pre.ce-hl "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-c "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-k "person" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-d "customer" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Customer"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Buys things online"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin" …
**word-split** (1): pre.ce-hl "// systems/shop.topo: the customer-facin"

### dark · desktop  ([screenshot](dsl-editor.dark.desktop.png))
**axe:**
- [serious] label-content-name-mismatch (1): Elements must have their visible text as part of their accessible name — g[data-id="payments.psp"]
**text-overlap** (40): pre.ce-hl "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-c "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-k "person" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-d "customer" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Customer"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Buys things online"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin" …
**word-split** (1): pre.ce-hl "// systems/shop.topo: the customer-facin"

### dark · laptop  ([screenshot](dsl-editor.dark.laptop.png))
**control-offscreen-x** (2): button#tab-7 "flows.topo"; button#tab-8 "governance.topo"
**text-overlap** (40): pre.ce-hl "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-c "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-k "person" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-d "customer" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Customer"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Buys things online"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin" …
**word-split** (1): pre.ce-hl "// systems/shop.topo: the customer-facin"

### dark · mobile  ([screenshot](dsl-editor.dark.mobile.png))
**control-offscreen-x** (9): button "Acme Logistics (imported)"; button#tab-2 "systems/shop.topo 3"; button#tab-3 "systems/catalogue.topo 2"; button#tab-4 "systems/messaging.topo 1"; button#tab-5 "systems/loyalty.topo 1"; button#tab-6 "deploy.topo" …
**text-overlap** (40): pre.ce-hl "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-c "// systems/shop.topo: the customer-facin" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-k "person" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-d "customer" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Customer"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin"; span.tk-s ""Buys things online"" ⟷ pre.ce-sq "// systems/shop.topo: the customer-facin" …
**word-split** (1): pre.ce-hl "// systems/shop.topo: the customer-facin"

## govuk-theme.html

### light · desktop  ([screenshot](govuk-theme.light.desktop.png))
No issues.

### light · laptop  ([screenshot](govuk-theme.light.laptop.png))
No issues.

### light · mobile  ([screenshot](govuk-theme.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](govuk-theme.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](govuk-theme.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](govuk-theme.dark.mobile.png))
No issues.

## index.html

### light · desktop  ([screenshot](index.light.desktop.png))
No issues.

### light · laptop  ([screenshot](index.light.laptop.png))
No issues.

### light · mobile  ([screenshot](index.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](index.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](index.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](index.dark.mobile.png))
No issues.

## search-usages.html

### light · desktop  ([screenshot](search-usages.light.desktop.png))
**target-size<24** (1): input#onlyUses 13x13
**svg-label-collision** (1): text.vdg-name "Customer" ⟷ text "shippingAddress"

### light · laptop  ([screenshot](search-usages.light.laptop.png))
**target-size<24** (1): input#onlyUses 13x13
**svg-label-collision** (1): text.vdg-name "Customer" ⟷ text "shippingAddress"

### light · mobile  ([screenshot](search-usages.light.mobile.png))
**target-size<24** (1): input#onlyUses 13x13

### dark · desktop  ([screenshot](search-usages.dark.desktop.png))
**target-size<24** (1): input#onlyUses 13x13
**svg-label-collision** (1): text.vdg-name "Customer" ⟷ text "shippingAddress"

### dark · laptop  ([screenshot](search-usages.dark.laptop.png))
**target-size<24** (1): input#onlyUses 13x13
**svg-label-collision** (1): text.vdg-name "Customer" ⟷ text "shippingAddress"

### dark · mobile  ([screenshot](search-usages.dark.mobile.png))
**target-size<24** (1): input#onlyUses 13x13

## visual-edit.html

### light · desktop  ([screenshot](visual-edit.light.desktop.png))
No issues.

### light · laptop  ([screenshot](visual-edit.light.laptop.png))
No issues.

### light · mobile  ([screenshot](visual-edit.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](visual-edit.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](visual-edit.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](visual-edit.dark.mobile.png))
No issues.

## workspace.html

### light · desktop  ([screenshot](workspace.light.desktop.png))
No issues.

### light · laptop  ([screenshot](workspace.light.laptop.png))
No issues.

### light · mobile  ([screenshot](workspace.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](workspace.dark.desktop.png))
No issues.

### dark · laptop  ([screenshot](workspace.dark.laptop.png))
No issues.

### dark · mobile  ([screenshot](workspace.dark.mobile.png))
No issues.
