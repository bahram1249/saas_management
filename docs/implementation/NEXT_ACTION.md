# Next Action

Current phase: **09 — Deployment and CLI (IN_PROGRESS)**
Next task: **Isolated builder, Node pipeline, rollback and deployment UI/CLI**

## Concrete next steps

1. Wire the verified builder VM into `DEPLOY_RELEASE`, add the Node/Nest/Next build pipeline, health verification and rollback; then deployment UI/history and CLI.
2. Finish deployment-side protected paths and orphan reconciliation (Phase 07), then Phase 09 deployment engine.
3. Add admin template UI and final marketplace stepper polish.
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
