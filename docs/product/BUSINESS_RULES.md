# Business Rules

## Tenancy & roles

- BR-TEN-01: Every project belongs to exactly one workspace. Cross-workspace IDs are rejected even for platform admins in customer APIs.
- BR-TEN-02: Workspace roles: OWNER > ADMIN > DEVELOPER > VIEWER. Only OWNER/ ADMIN may manage members, billing, API tokens. DEVELOPER may deploy and manage services. VIEWER is read-only.
- BR-TEN-03: The last OWNER of a workspace can never be removed or demoted.
- BR-TEN-04: Platform admin capability is a user-level flag, separate from workspace roles; admin access is audited and never silently impersonates.

## Lifecycles (kept distinct)

- BR-LC-01: Runtime status: `PROVISIONING | RUNNING | STOPPED | UNHEALTHY | FAILED | SUSPENDED`.
- BR-LC-02: Deployment status: `QUEUED | UPLOADING | BUILDING | STARTING | VERIFYING | SUCCEEDED | FAILED | CANCELLED`.
- BR-LC-03: Subscription status: `TRIALING | ACTIVE | GRACE | SUSPENDED | CANCELLED | EXPIRED`.
- BR-LC-04: These states never substitute for each other in UI or logic.

## Resources & placement

- BR-RES-01: A service's requested CPU/RAM/storage is reserved from its plan before provisioning; rejection is explicit.
- BR-RES-02: Servers in maintenance/offline never receive new workloads; existing workloads are not silently migrated.
- BR-RES-03: Deleting a service does not delete volumes unless the customer explicitly confirms volume deletion; volumes are listed separately and require destructive confirmation.
- BR-RES-04: Storage quotas are enforced at the filesystem/volume layer; Docker volumes without quota are not sufficient.

## Deployments

- BR-DEP-01: Only successful artifacts become active releases; failed builds leave the previous release untouched.
- BR-DEP-02: Artifacts are immutable once successful and addressed by version + content hash.
- BR-DEP-03: A service runs one active release at a time (except documented blue/green phase).
- BR-DEP-04: Protected paths (`.env*`, uploads, storage, data, backups) are never overwritten by deployments.
- BR-DEP-05: Two instances must never concurrently write the same stateful volume.

## Domains & TLS

- BR-NET-01: A fully-qualified domain route belongs to exactly one verified destination; ownership verification precedes activation.
- BR-NET-02: Stale/unverified claims expire and cannot be hijacked; platform subdomains use randomized identifiers.
- BR-NET-03: Valid certificates are retained through transient ACME/DNS failures.
- BR-NET-04: Private services are not publicly routed by default.

## Money & billing

- BR-BIL-01: All authoritative amounts are integer IRR rials. Toman is a presentation conversion (÷10) and must be labelled consistently.
- BR-BIL-02: Prices are snapshotted onto invoices/subscriptions; later price changes do not mutate history.
- BR-BIL-03: Wallet credits/debits are immutable ledger entries; balances are derived/updated in the same DB transaction.
- BR-BIL-04: Payment callbacks are idempotent; a repeated callback cannot credit twice.
- BR-BIL-05: Financial suspension preserves data for a configurable grace window; deletion requires explicit policy and advance notice.
- BR-BIL-06: Discounts/credits require authorization and an audit trail.

## Backups

- BR-BKP-01: A backup is successful only after artifact integrity verification; tests restore representative backups.
- BR-BKP-02: Backups are encrypted at rest in storage independent of the workload volume.
- BR-BKP-03: Retention deletion is explicit and bounded; backup storage usage counts against the customer plan.
- BR-BKP-04: Cross-tenant backup access is always denied.

## Operations & audit

- BR-OPS-01: Every infrastructure mutation is represented by an `Operation` with idempotency key and correlation id.
- BR-OPS-02: Retries are bounded with backoff; duplicate delivery is safe.
- BR-OPS-03: Destructive actions require an authenticated actor and produce an audit event (no secrets).
- BR-OPS-04: Agent commands come from an explicit allowlist; no generic shell/RCE endpoint.
- BR-OPS-05: A control-plane outage must not stop already-running customer workloads.
