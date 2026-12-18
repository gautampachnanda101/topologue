---
status: accepted
date: 2025-09-02
deciders: ["@nadia", "@hugo", "@sofia"]
---
# Use Kafka for payment events

## Context
Fraud, reporting and the data platform all need every payment, and need to replay history.

## Decision
Publish payment events to Kafka topics described in AsyncAPI. Other teams read the topics and never the payments database.

## Consequences
Consumers must cope with duplicates. Schema changes need an agreement with every consumer.
