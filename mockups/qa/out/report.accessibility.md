# Mockup QA report

Generated 2026-11-23T08:39:16.435Z

## accessibility.html

### light · desktop  ([screenshot](accessibility.light.desktop.png))
**axe:**
- [serious] color-contrast (1): Elements must meet minimum color contrast ratio thresholds — .panel:nth-child(2) > table > tbody > tr:nth-child(6) > td:nth-child(2) > .sw[aria-hidden="true"]
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

### light · laptop  ([screenshot](accessibility.light.laptop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.verb "(404)"; text.vdg-branch-label "oneOf" ⟷ span.muted "Operation"; text.vdg-name "Category" ⟷ span.muted "Operation"

### light · mobile  ([screenshot](accessibility.light.mobile.png))
No issues.

### dark · desktop  ([screenshot](accessibility.dark.desktop.png))
**axe:**
- [serious] color-contrast (1): Elements must meet minimum color contrast ratio thresholds — .panel:nth-child(2) > table > tbody > tr:nth-child(6) > td:nth-child(2) > .sw[aria-hidden="true"]
**text-overlap** (3): text.vdg-name "Address" ⟷ span.tgt "Error"; text.vdg-branch-label "oneOf" ⟷ button.node-btn "POST /orders"; text.vdg-name "Category" ⟷ button.node-btn "GET /orders"

### dark · laptop  ([screenshot](accessibility.dark.laptop.png))
**text-overlap** (3): text.vdg-name "Address" ⟷ span.verb "(404)"; text.vdg-branch-label "oneOf" ⟷ span.muted "Operation"; text.vdg-name "Category" ⟷ span.muted "Operation"

### dark · mobile  ([screenshot](accessibility.dark.mobile.png))
No issues.
