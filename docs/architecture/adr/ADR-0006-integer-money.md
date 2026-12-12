# ADR-0006: Integer IRR money with snapshot pricing

Status: Accepted
Date: 2026-12-12

## Context

Floating-point money causes drift; Iranian pricing mixes rial and toman; historical invoices must not change when prices change.

## Decision

Store authoritative amounts as integer IRR rials (`BigInt`). Convert to toman only for presentation with explicit units. Snapshot unit prices onto invoice items, subscriptions and payments. Use transactional ledger entries with unique idempotency keys. No floating-point arithmetic for authoritative calculations.

## Alternatives Considered

- `Decimal` for money: viable, but integer minor units are exact and simpler for IRR (no subunits used).
- Float: prohibited.
- USD base with FX: unnecessary initial complexity.

## Consequences

All pricing math uses integer helpers with tests. UI formatting layer owns toman conversion. Reporting must not sum floats.

## Affected Components

Billing module, schema, UI price components, tests.
