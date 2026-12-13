# Next Action

Current phase: **08 — Networking, Domains, DNS and SSL (IN_PROGRESS)**
Next task: **Traefik routing, ACME issuance and certificate UI**

## Concrete next steps

1. Phase 08: platform subdomains, Traefik route reconciliation, Pebble ACME issuance/renewal, custom certificates, exposure controls and routing tests.
2. Phase 10: workload log ingestion/viewer, WebSocket terminal, Loki/Alloy/cAdvisor metrics, charts, alert evaluation and provider delivery.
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
