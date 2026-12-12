# Next Action

Current phase: **07 — Persistent Storage, Files and Configuration**
Next task: **TASK-07-001 — Volume model, provisioning and attach/detach**

## Concrete next steps

1. Add `Volume` provisioning through the agent:
   - API create volume (workspace-scoped, service optional), size/mount path/read/write, explicit confirmation.
   - Agent operation creates the managed volume directory/filesystem with quota; never deletes data implicitly.
   - Volume state, usage reporting and expansion design; block provisioning when quota support is unavailable.
2. Enforce quota using XFS project quotas or an approved loopback/ext4 strategy; verify with real filesystem tests.
3. Protected paths: agent-side checks plus ignore-file UX; deployments must never overwrite `.env*`, uploads/, storage/, data/, backups/.
4. Environment variables:
   - project/environment/service scopes, secret/plain/reference types, precedence.
   - AES-256-GCM encryption (`APP_ENCRYPTION_KEY`), masking, revision/pending changes, apply/restart operation.
   - Import/bulk edit and service reference variables.
5. Encrypted registry credentials (deferred from Phase 05) using the same secret store; never put plaintext secrets in operation payloads or logs.
6. Storage/env UI on the project/service pages with confirmations and apply changes.
7. Tests: quotas, protected-path overwrite, traversal, env precedence/masking, apply/restart, volume lifecycle, cross-tenant denial.
8. Update schema/migrations, phase docs, PROGRESS, CURRENT_PHASE, CHANGELOG, API/ops docs.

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
