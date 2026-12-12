# Next Action

Current phase: **06 — Service Marketplace and Runtime Management (IN_PROGRESS)**
Next task: **Database template sequencing + generated credentials**

## Concrete next steps

1. Sequence stateful template provisioning: create service + volume operations, wait for volume READY, then enqueue `CREATE_SERVICE`; handle failure/cleanup without orphans.
2. Generate database credentials server-side, encrypt them, expose connection strings; never store plaintext in operation payloads.
3. Add safe startup command support for MinIO/other images (allowlisted per template).
4. Enable PostgreSQL and verify a real database service on a Linux loopback host; keep SQL Server/MinIO licensing/availability explicit.
5. Node/NestJS/Next.js templates: wire to Phase 09 build engine when available; do not launch empty images.
6. Add admin template UI and replace the two-step marketplace dialog with the polished stepper wizard.
7. Complete Phase 07 remaining protected-path/file-browser/expansion/reference tasks and Linux-host volume→container E2E.
8. Continue Phase 08 domains/TLS, then 09 deployments/CLI.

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

- Do not use Docker named volumes as a quota mechanism; verify actual enforcement.
- Do not store plaintext secrets in logs, API responses, or operation payloads.
- Do not delete volumes as part of service deletion; require explicit confirmation.
- Do not enable public untrusted workloads.
