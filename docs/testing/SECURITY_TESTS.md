# Security Tests

Mandatory tests mapped to the threat model. `PASS` only with recorded evidence; planned phases are not claims.

| ID | Test | Method | Phase | Status |
| --- | --- | --- | --- | --- |
| SEC-T01 | Cross-tenant workspace/project/service/volume/domain/backup access denied | API integration per resource family | 03+ | PARTIAL (workspace/project/audit/token/volume/domain verified; backups pending) |
| SEC-T02 | Role escalation and object-level authorization | Integration matrix | 03 | PASS for workspace roles/projects/tokens |
| SEC-T03 | Session fixation/revocation, password reset invalidation | Integration | 03 | PASS |
| SEC-T04 | CSRF origin rejection | Integration | 03 | PASS |
| SEC-T05 | API token scope/expiry/revocation/workspace binding | Integration | 03 | PASS |
| SEC-T06 | Agent impersonation, bad credential, revoked credential | Integration | 04 | PASS |
| SEC-T07 | Replay protection (nonce/timestamp) | Integration + Go tests | 04 | PASS (DB nonce + timestamp window) |
| SEC-T08 | No privileged/host namespace/Docker socket/unmanaged mounts | Go policy unit tests + real Docker inspect | 05 | PASS (policy + CapDrop ALL, no mounts) |
| SEC-T09 | Resource limits enforced (CPU/RAM/pids) | Docker inspect + container run | 05 | PASS (limits configured; stress test in Phase 17) |
| SEC-T10 | Unsafe Dockerfile/build isolation | Disposable builder tests | 09 | PLANNED |
| SEC-T11 | Archive traversal/zip bomb/symlink escape | Unit + integration | 07/09 | PLANNED |
| SEC-T12 | SSRF via image/registry/git/webhook URLs | Integration with mock resolver | 09/16 | PLANNED |
| SEC-T13 | Secret absence in logs/errors/audit/API | Automated grep + API assertions | 03+ | PARTIAL (DTO/token tests; metrics output checked for tenant/credential identifiers) |
| SEC-T14 | Tenant log/metric access denied | API integration | 10 | PLANNED |
| SEC-T15 | Terminal authorization/expiry/no host access | E2E with disposable container | 10 | PLANNED |
| SEC-T16 | Domain takeover/stale claims | Integration | 08 | PARTIAL (global uniqueness + TXT proof verified; stale-claim expiry pending) |
| SEC-T17 | Payment callback forgery/replay | Integration with signed fixtures | 13 | PARTIAL (simulator HMAC/expiry/replay verified; real gateway pending) |
| SEC-T18 | Billing entitlement bypass | Integration | 13 | PLANNED (no entitlements yet) |
| SEC-T19 | Backup cross-tenant access | Integration + signed URL tests | 11 | PLANNED |
| SEC-T20 | Dependency vulnerability scan | CI audit tool (to be added) | 17 | PLANNED |
| SEC-T21 | Public untrusted workload gate remains closed | Config test + runtime flag | 05/17 | PASS (health reports false) |
| SEC-T22 | Container escape suite (gVisor/Kata/dedicated VM) | Host isolation test | 17 | BLOCKED (isolation choice) |
| SEC-T23 | Baseline HTTP headers, CORS, auth boundaries, metrics PII | `pnpm test:e2e:security` | 03+ | PASS (headers, CORS origin, 401 boundaries, CSRF, no tenant metrics) |

## Test data rules

- Use generated emails/IDs; never real customer data.
- Test secrets are fake and clearly marked.
- Cross-tenant tests create two isolated workspaces/users and attempt every access path.
- Do not assert only HTTP status for security; verify no data leak in response bodies.

## Evidence

Record command, environment, date and observed result in `VERIFICATION_MATRIX.md` and the relevant phase file. A planned or partially covered test must remain visible here.
