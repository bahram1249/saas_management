# Multi-Tenancy

## Model

Workspace is the tenant boundary. A user can belong to many workspaces with different roles. Data owned by customers always includes or derives from `workspaceId`.

Hierarchy: `Workspace → Project → Environment → Service → (Deployment|Volume|Domain|EnvVar|Backup)`.

## Enforcement layers

1. **Authentication** resolves a session or API token to an actor.
2. **Workspace membership guard** resolves `(actor, workspaceId)` and attaches role to the request. Missing membership → `404` for resource lookup (avoid existence leaks) or `403` for explicit workspace access, consistently.
3. **Role guard** checks required permission by action.
4. **Service-layer scope** always uses `where: { workspaceId }` (plus the resource id), never a bare id lookup for tenant data.
5. **Database constraints** enforce tenant-scoped uniqueness and FK integrity.
6. **Tests** perform cross-tenant requests for every resource family.

## Permissions (initial)

| Action | OWNER | ADMIN | DEVELOPER | VIEWER |
| --- | --- | --- | --- | --- |
| Read workspace/projects/services | ✓ | ✓ | ✓ | ✓ |
| Create/update projects, deploy | ✓ | ✓ | ✓ | — |
| Delete projects/services | ✓ | ✓ | ✓ | — |
| Manage env secrets / domains | ✓ | ✓ | ✓ | — |
| Invite/remove members, change roles | ✓ | ✓ | — | — |
| API tokens | ✓ | ✓ | — | — |
| Billing/subscription | ✓ | ✓ | — | — |
| Delete workspace | ✓ | — | — | — |

Last-owner invariant: the workspace must always retain at least one OWNER.

## Caches, jobs, logs, metrics

- Cache keys include workspace id; no cross-tenant shared entries.
- Jobs carry workspace id and revalidate ownership; token scoping is checked at enqueue and execution.
- Object storage paths use `workspaces/{workspaceId}/...` with signed URLs scoped to the tenant.
- Logs/metrics queries filter by authorized service IDs; the customer never gets raw Prometheus/Loki/Grafana access.
- Agent payloads carry workspace id for audit, and target only resources previously recorded as owned by that tenant.

## Platform admins

Platform admin actions use dedicated admin endpoints (`/admin/*`), are permission-checked against `isPlatformAdmin`, and write audit events. Admin endpoints do not bypass workspace resource ownership rules; support actions that mutate tenant resources require an explicit, audited action—no silent impersonation.

## Known limitations (current)

Membership/session layers are implemented. Resource-level tables for services/domains/etc. exist in the schema but their APIs arrive in later phases; those APIs must follow the same guard pattern.
