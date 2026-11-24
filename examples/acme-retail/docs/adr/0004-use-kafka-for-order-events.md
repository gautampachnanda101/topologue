---
status: accepted
date: 2026-03-14
deciders: ["@alice", "@eve"]
---
# Use Kafka for order events

## Context
Order events are consumed by several pods and need replay.

## Decision
Publish order events to Kafka topics described in AsyncAPI.

## Consequences
Consumers must be idempotent.
