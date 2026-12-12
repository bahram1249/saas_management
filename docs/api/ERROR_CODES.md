# Error Codes

Stable codes returned in `error.code`. Clients translate them; the English `message` is a fallback. New codes must be added here when introduced.

## Generic

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VALIDATION_FAILED` | 400 | DTO/field validation failed (details array) |
| `UNAUTHENTICATED` | 401 | Missing/invalid session or token |
| `SESSION_EXPIRED` | 401 | Session expired/revoked |
| `FORBIDDEN` | 403 | Authenticated but not allowed |
| `NOT_FOUND` | 404 | Resource not found in the authorized scope |
| `CONFLICT` | 409 | Unique/state conflict |
| `RATE_LIMITED` | 429 | Too many requests |
| `CSRF_ORIGIN_REJECTED` | 403 | Untrusted origin for unsafe request |
| `INTERNAL_ERROR` | 500 | Unexpected error (no internals exposed) |
| `PLATFORM_DISABLED` | 503 | Feature gated (e.g. untrusted workloads) |

## Auth

| Code | HTTP | Meaning |
| --- | --- | --- |
| `INVALID_CREDENTIALS` | 401 | Wrong email or password (generic) |
| `EMAIL_TAKEN` | 409 | Registration email already exists |
| `WEAK_PASSWORD` | 400 | Password policy not met |
| `INVALID_RESET_TOKEN` | 400 | Reset token invalid/used/expired |
| `PASSWORD_UNCHANGED` | 400 | New password equals current |

## Workspace/tenancy

| Code | HTTP | Meaning |
| --- | --- | --- |
| `WORKSPACE_NOT_FOUND` | 404 | No access or missing workspace |
| `WORKSPACE_ROLE_REQUIRED` | 403 | Role insufficient for action |
| `LAST_OWNER_REQUIRED` | 409 | Cannot remove/demote last owner |
| `MEMBERSHIP_EXISTS` | 409 | User already a member |
| `INVITATION_INVALID` | 400 | Invitation expired/used/mismatched email |
| `INVITATION_PENDING_EXISTS` | 409 | Pending invitation for email |
| `CANNOT_REMOVE_SELF` | 409 | Use leave flow instead |
| `SLUG_TAKEN` | 409 | Slug already used in tenant |

## Projects/environments

| Code | HTTP | Meaning |
| --- | --- | --- |
| `PROJECT_NOT_FOUND` | 404 | Not in authorized workspace |
| `PROJECT_HAS_SERVICES` | 409 | Delete blocked while services exist |
| `PROJECT_HAS_ENVIRONMENTS` | 409 | Cannot delete project with environments |
| `ENVIRONMENT_NOT_FOUND` | 404 | Not in authorized project |
| `ENVIRONMENT_HAS_SERVICES` | 409 | Delete blocked while services exist |
| `ENVIRONMENT_LAST` | 409 | Cannot delete the final environment |

## Tokens/admin

| Code | HTTP | Meaning |
| --- | --- | --- |
| `TOKEN_NOT_FOUND` | 404 | Unknown/revoked token (management) |
| `TOKEN_EXPIRED` | 401 | API token expired |
| `TOKEN_SCOPE_DENIED` | 403 | Token lacks scope |
| `ADMIN_REQUIRED` | 403 | Platform admin privilege required |

## Infrastructure / agent (Phase 04, implemented)

| Code | HTTP | Meaning |
| --- | --- | --- |
| `SERVER_NOT_FOUND` | 404 | Server not found |
| `SERVER_HOSTNAME_TAKEN` | 409 | Hostname already registered |
| `SERVER_HAS_RESOURCES` | 409 | Server still has services/volumes |
| `SERVER_OFFLINE` | 409 | Server offline or no active agent |
| `AGENT_NOT_ENROLLED` | 404 | Revoke requested with no agent |
| `AGENT_ENROLLMENT_INVALID` | 401 | Token invalid/used/expired |
| `AGENT_ALREADY_ENROLLED` | 409 | Active agent exists; revoke first |
| `AGENT_PROTOCOL_MISMATCH` | 400 | Unsupported agent protocol version |
| `AGENT_UNAUTHORIZED` | 401 | Invalid/revoked credential or missing nonce |
| `AGENT_TIMESTAMP_INVALID` | 401 | Missing/out-of-window timestamp |
| `AGENT_NONCE_REPLAYED` | 409 | Replayed nonce |
| `OPERATION_NOT_FOUND` | 404 | Operation not owned by this agent |
| `OPERATION_STATE_INVALID` | 409 | Result reported before claim / invalid transition |

## Services (Phase 05)

| Code | HTTP | Meaning |
| --- | --- | --- |
| `SERVICE_NOT_FOUND` | 404 | Service not in authorized project/workspace |
| `NO_CAPACITY` | 409 | No online server has enough unreserved capacity |
| `SERVICE_HAS_VOLUMES` | 409 | Delete blocked while volumes exist |
| `OPERATION_IN_PROGRESS` | 409 | Another operation is active for the service |

## Variables / volumes (Phase 07)

| Code | HTTP | Meaning |
| --- | --- | --- |
| `VARIABLE_NOT_FOUND` | 404 | Variable not in this workspace |
| `VARIABLE_TYPE_UNSUPPORTED` | 400 | Reference variables not implemented |
| `VOLUME_NOT_FOUND` | 404 | Volume not in this workspace |
| `VOLUME_HAS_DATA` | 409 | Delete blocked while volume has data/attachments |
| `QUOTA_UNSUPPORTED` | 409 | Server lacks real storage quota enforcement |
| `VOLUME_IN_USE` | 409 | Volume still attached/detach required |
| `VOLUME_SERVER_MISMATCH` | 409 | Volume and service on different servers |

## Reserved (phases 06+)

`OPERATION_NOT_FOUND`, `OPERATION_CONFLICT`, `SERVER_OFFLINE`, `INSUFFICIENT_CAPACITY`, `SERVICE_NOT_FOUND`, `SERVICE_STATE_INVALID`, `VOLUME_IN_USE`, `VOLUME_HAS_BACKUPS`, `DEPLOYMENT_NOT_FOUND`, `DEPLOYMENT_STATE_INVALID`, `DOMAIN_TAKEN`, `DOMAIN_NOT_VERIFIED`, `CERTIFICATE_INVALID`, `PLAN_LIMIT_REACHED`, `INSUFFICIENT_BALANCE`, `PAYMENT_ALREADY_PROCESSED`, `SUBSCRIPTION_INACTIVE`. These are not returned until their modules are implemented.
