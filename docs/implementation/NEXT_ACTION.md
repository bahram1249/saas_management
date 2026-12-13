# Next Action

Current phase: **14 — Platform Administration (IN_PROGRESS)**
Next task: **Admin operations, audit explorer, reports and settings**

## Concrete next steps

1. Phase 14: admin customers/infrastructure/templates/managed instances/billing oversight, revenue/cost reports, audit explorer, settings/maintenance, permission tests.
2. Phase 15: onboarding, service creation simplification, stack templates, guided domains/deployments, notifications, mobile/RTL, accessibility and performance.
3. Phases 16–18: advanced features, production readiness and final audit.
4. Resolve Phase 12 blockers: ARM64 SQL Server host/license; MinIO release with admin v3 API; finish migration drill/admin UI.
3. Phase 11: backup policies/adapters, encryption, restore pipeline, retention, UI and restore drills.
4. Phase 12: shared managed services (SQL Server, object storage allocations, quotas, suspension, migration, cost allocation).
5. Phase 13: plans/entitlements, invoices, manual payments, renewal/grace, upgrades/refunds, billing UI and reconciliation.
6. Phases 14–18: admin platform, customer experience, advanced features, production readiness and final audit.
7. Keep E2E matrix, blockers and changelog current after each verified slice.

## Verification commands

```bash
pnpm typecheck
pnpm test:all
pnpm build
pnpm go:test
pnpm lint
node infrastructure/scripts/verify-ui.mjs
node infrastructure/scripts/verify-services.mjs   # requires running agent + Docker
pnpm infra:doctor
ABARHOST_OFFLINE=1 pnpm infra:setup
pnpm test:e2e:storage
pnpm test:e2e:storage:persistence
pnpm infra:cache:verify
```

## Do not

- Do not use Docker named volumes as a quota mechanism; verify actual enforcement.
- Do not store plaintext secrets in logs, API responses, or operation payloads.
- Do not delete volumes as part of service deletion; require explicit confirmation.
- Do not enable public untrusted workloads.
