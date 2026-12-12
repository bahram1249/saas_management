# Acceptance Tests

Critical journeys. Full status in `PROGRESS.md`; this file defines the expected checks.

## Customer

### AC-01 Registration → workspace → project
- Register fa user, receive OWNER membership, see empty dashboard.
- Create workspace, create project with auto Production environment.
- Reload: persisted; audit events exist.
- **Verified (API + browser).**

### AC-02 Team roles
- Invite viewer, accept, read-only project access.
- Viewer cannot create/deploy; promote to developer can.
- Last owner cannot be demoted/removed.
- **Verified (API integration).**

### AC-03 API tokens
- Create token (secret once), use bearer to read, write requires scope, revoke blocks immediately, cross-workspace denied.
- **Verified (API integration).**

### AC-04 Project/environment safeguards
- Environment removal blocked when services exist and for the final environment.
- Project deletion blocked with services; allowed without, removing environments.
- **Verified (API + browser).**

### AC-05 Service provisioning
- Create PostgreSQL from marketplace with plan/cost preview; status progresses; credentials issued; cross-tenant controls denied.
- **Planned (05/06/13).**

### AC-06 Deployment
- CLI deploy Node app; build logs; successful release; failed build leaves old release; rollback.
- **Planned (09).**

### AC-07 Domain + TLS
- Add custom domain, verify DNS, route to service, certificate issued/renewed; stale claim cannot be hijacked.
- **Planned (08).**

### AC-08 Environment variables
- Add secret scoped var, masked in responses/logs, apply restarts container, protected file survives deploy.
- **Planned (07).**

### AC-09 Backup/restore
- Schedule backup, verify artifact, restore to new service; cross-tenant denied.
- **Planned (11).**

### AC-10 Billing
- Subscribe, insufficient balance → grace → suspension (data retained) → top-up/renew → reactivation; duplicate callback credits once.
- **Planned (13).**

## Administration

- AC-20 Server enrollment → online capabilities → maintenance excludes scheduling → credential revoke. **Verified for enrollment/heartbeat/probe/revoke/placement; container scheduling in Phase 05.**
- AC-21 Create shared SQL allocation isolated from another tenant; no sa access. **Planned (12).**
- AC-22 Admin audit for sensitive actions; non-admin denied; no silent impersonation. **Partially verified (admin gate, audit; broader admin actions Phase 14).**

## Non-functional gates

- AC-30 Tenant isolation security suite (Phase 17).
- AC-31 Backup restore drill with recorded RPO/RTO.
- AC-32 Load test against documented environment/targets.
- AC-33 Clean install + agent enrollment on a disposable host.
- AC-34 Full RTL/LTR, dark/light, mobile, keyboard E2E.
- AC-35 No critical dependency vulnerabilities.

## Running current acceptance tests

```bash
pnpm test:all
pnpm build
node infrastructure/scripts/verify-ui.mjs
```

Do not mark a journey verified from a screenshot alone; backend effects must be asserted.
