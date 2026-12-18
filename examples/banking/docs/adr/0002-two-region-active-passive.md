---
status: accepted
date: 2025-11-18
deciders: ["@ravi", "@nadia"]
---
# Run two regions, one active

## Context
The regulator requires recovery within two hours of losing a region.

## Decision
London is active across two zones. Frankfurt holds replicated data and a small standby cluster, scaled up during a disaster.

## Consequences
Recovery is practised twice a year. Standby capacity costs money while it sits idle.
