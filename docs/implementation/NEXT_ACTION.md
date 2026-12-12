# Next Action

Current phase: **06 — Service Marketplace and Runtime Management**
Next task: **TASK-06-001 — Template schema and validation**

## Concrete next steps

1. Define a versioned template contract (JSON schema + TypeScript types):
   - category, name, icon, description, supported versions, image references/digests, default/min resources, ports, env schema (plain/secret/reference), volume definitions, healthcheck, startup command, backup strategy, supported architectures, availability.
   - Validate on write and on read; reject unknown/unsafe fields; no arbitrary host mounts/privileged options.
2. Seed the initial catalog with pinned images and licensing notes:
   - PostgreSQL, Redis, MinIO (validate image/license), Node.js, NestJS, Next.js, SQL Server (edition decision required — see BLK-008), custom image.
   - SQL Server must remain unavailable for production until licensing is selected.
3. Add admin template APIs and UI (list/create/update/enable/version).
4. Build the customer service wizard:
   - select type → configure/version → resources → storage/network → review estimated recurring cost → confirm.
   - progressive disclosure, Persian RTL, mobile, loading/error/empty states.
5. Generate configuration and credentials securely; do not store plaintext secrets in operation payloads (use encrypted secret refs; secret storage lands in Phase 07 — block secret-bearing templates until then or use one-time agent fetch).
6. Wire template provisioning through the existing trusted operation/agent/container pipeline; map runtime status and failures honestly.
7. Enforce plan/entitlement limits or explicitly gate until Phase 13; do not display fake prices.
8. Tests: template validation, version rendering, credential generation, Node version affecting build/runtime, wizard E2E, tenant isolation, licensing gates.
9. Update docs/trackers/CHANGELOG.

## Verification commands

```bash
pnpm typecheck
pnpm test:all
pnpm build
pnpm go:test
pnpm lint
node infrastructure/scripts/verify-ui.mjs
node infrastructure/scripts/verify-services.mjs   # requires running agent + Docker
```

## Do not

- Do not publish SQL Server for commercial use without a licensing decision.
- Do not store plaintext customer/database credentials in logs, API responses, or operation payloads.
- Do not claim stateful templates production-ready before volumes/backups (Phases 07/11).
- Do not enable public untrusted workloads.
