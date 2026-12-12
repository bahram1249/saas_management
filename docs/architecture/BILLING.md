# Billing

## Money representation

- Authoritative amounts: integer **IRR rials** (`BigInt` in PostgreSQL/Prisma).
- Toman display = rial ÷ 10; UI labels must always state the unit. No floats anywhere in calculation.
- Historical prices are snapshotted on subscriptions/invoice items.

## Model

- **Plan** — resource entitlements (CPU millicores, RAM MB, storage MB, backup MB, projects/services/domains/members limits, retention) + monthly/annual prices.
- **Subscription** — one active per workspace; lifecycle `TRIALING | ACTIVE | GRACE | SUSPENDED | CANCELLED | EXPIRED`; period start/end; price snapshot; grace end.
- **Wallet** — per workspace; balance is a cached value backed by immutable `WalletTransaction` ledger.
- **Invoice/InvoiceItem** — generated at period start or purchase; snapshot prices; status `DRAFT|OPEN|PAID|VOID|OVERDUE`.
- **Payment** — gateway or manual; idempotency key unique; callback verification; audit actor.
- **UsageRecord** — reserved for P2 metered billing, disabled until accuracy verified.

## Flows

1. **Purchase**: choose plan → estimate → check wallet/entitlements → create subscription/invoice in a transaction → debit wallet (ledger) → activate.
2. **Renewal**: at period end, invoice; wallet debit; extend period. Success exactly once (idempotency).
3. **Top-up**: gateway init → callback verified → credit wallet idempotently (unique gateway ref).
4. **Insufficient balance**: grace window → notifications → financial suspension (workloads stopped, data retained) → top-up/reactivate.
5. **Upgrade/downgrade**: prorated calculation documented; no floating point; explicit effective time.
6. **Cancel**: at period end by default; immediate cancellation with policy-defined handling; data retention policy applies.
7. **Refund/credit**: authorized admin action, ledger entry, audit.

## Entitlements

Plans are enforced at provisioning and action time: project/service/domain/member limits, CPU/RAM/storage reservations, backup quota, deployment/log retention. Descriptive fields without enforcement are a bug; every limit check has a test.

## Pricing policy

Initial: predictable reserved-resource pricing (plan or custom plan), plus dedicated/shared service prices and storage add-ons. Trial and promotional credits supported. Customer price does not change silently when internal cost allocation changes.

## Shared services cost allocation

Admins record instance costs (infra/license/storage/backup/ops), markup and allocation weights (equal/fixed/weighted/reserved). Internal cost reports use these; customer prices are explicit and stable.

## Failure handling

- Gateway callbacks: verified signature, idempotent by gateway reference, exactly-once ledger effect.
- Manual payments: admin-only, reason + audit, idempotency key.
- Reconciliation job compares invoices, payments, ledger balances.
- Never delete financial records; corrections are compensating entries.

## Current state

Schema includes plans, subscriptions, wallets, transactions, invoices, payments; business logic and UI are scheduled for Phase 13. No billing capability is claimed working yet.
