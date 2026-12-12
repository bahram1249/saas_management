# User Journeys

## J1 — First project (customer)

1. Register with email/password (Persian defaults, RTL).
2. Automatically receive a personal workspace; land on dashboard with empty state.
3. Create project "فروشگاه آنلاین" with environments `production` and `staging`.
4. Open project → service marketplace (future phase).
5. Create a PostgreSQL service, choose version/plan, see monthly price before confirming.
6. Platform provisions through a durable operation; service card shows real status.
7. Copy generated connection string (LTR) into the app's environment variables.
8. Deploy frontend via CLI or Dockerfile; follow build logs; health becomes healthy.
9. Attach domain, follow guided DNS, certificate issues automatically.
10. View metrics, configure daily backups, receive deployment notifications.
11. Subscribe/renew via wallet; invoice available.
12. Invite teammate as Developer; Viewer sees no destructive controls.

Failure paths: insufficient balance, build failure, unhealthy container, domain not verified, backup failure, expired subscription with grace period. Each has a clear recovery action and preserves data.

## J2 — Invite teammate

Owner opens Team → Invite → email + role. Invitation token is single-use and expires. Invitee registers/logs in and accepts; gets access only to that workspace. Revocation removes access immediately server-side. Last owner cannot be removed.

## J3 — CLI deployment

Developer creates a scoped API token, runs `hosting login --token`, links project/service, runs `hosting deploy`. CLI uploads source to the deployment API, streams status/logs, exits non-zero on failure. Failed builds do not replace the running release; rollback selects a retained successful release.

## J4 — Admin server onboarding

Admin creates a server record, generates a one-time enrollment token, runs the documented agent install command on the server. Agent connects outbound, registers capabilities (CPU/RAM/disk/arch/OS), heartbeats. Server appears online with capacity. Admin places workloads manually or by capacity-aware scheduler. Maintenance mode drains new placements.

## J5 — Shared SQL Server allocation

Admin registers a managed SQL Server instance with capacity/licensing. Customer requests a database allocation; platform creates an isolated database + login, exposes only connection details, enforces quotas, tracks backup and price. Customer cannot access `sa` or other databases. Delegated allocation can later migrate to a dedicated service.

## J6 — Financial suspension and recovery

Subscription renewal fails → grace period with notifications → financial suspension (services stopped, data retained) → wallet top-up → renewal → reactivation with data intact. All transitions audited; no silent deletion.

## J7 — Incident recovery

Agent disconnects → control plane marks server offline, excludes it from placement, workloads keep running. On reconnect, desired vs actual reconciliation reports drift and repairs safe differences. Control-plane outage does not stop running containers. Documented in incident response.
