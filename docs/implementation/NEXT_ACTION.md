# Next Action

Current phase: **06 — Service Marketplace and Runtime Management (IN_PROGRESS)**
Next task: **Database template sequencing + generated credentials**

## Concrete next steps

1. Sequence stateful template provisioning: create service + volume operations, wait for volume READY, then enqueue `CREATE_SERVICE`; handle failure/cleanup without orphans.
2. Generate database credentials server-side, encrypt them, expose connection strings; never store plaintext in operation payloads.
3. Add safe startup command support for MinIO/other images (allowlisted per template).
4. Enable PostgreSQL and verify a real database service on the Linux VM; keep SQL Server/MinIO licensing/availability explicit.
5. Enroll the VM agent against the host control plane and run a real `CREATE_VOLUME` → `CREATE_SERVICE` journey inside the VM (closes BLK-010).
6. Complete Phase 07 orphan reconciliation, protected-path/file-browser/service-reference tasks.
7. Wire the builder VM into the Phase 09 deployment engine (source upload, buildx, registry, rollback).
8. Continue Phase 08: stale-claim expiry, Traefik route reconciliation, Pebble ACME issuance and certificate state UI. Then add workload logs/metrics (Loki/Alloy/cAdvisor) and the backup/restore engine. Local MinIO storage is verified, but no backup policies/restores exist. The payment simulator is implemented (wallet top-up only, no plans/invoices/entitlements/real gateway); the baseline security suite exists, with SSRF/archive/terminal/billing/dependency checks remaining. Domain ownership and email verification are implemented and locally verified; production DNS/ACME and SMTP remain external.
9. Add volume resize browser verification and offline-install verification (`pnpm install --offline`) to the E2E matrix.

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
