---
status: proposed
date: 2026-01-20
deciders: ["@sofia"]
---
# Screen every payment before it is sent

## Context
Screening after sending cannot stop a payment.

## Decision
The payments service calls the fraud engine and waits for the answer. A slow fraud engine slows payments.

## Consequences
The fraud engine has the same availability target as payments.
