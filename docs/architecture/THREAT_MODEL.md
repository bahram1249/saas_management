# Threat Model

Assets: tenant source code, secrets/env values, databases/volumes, backups, TLS keys, customer PII, financial ledger, platform credentials, agent identities, infrastructure availability.

## Threats & mitigations

| # | Threat | Impact | Mitigation | Status |
| --- | --- | --- | --- | --- |
| T1 | Cross-tenant IDOR | Data breach | Membership + workspace scoping in services, object-level tests | Partial (Phase 03 core) |
| T2 | Stolen session cookie | Account takeover | httpOnly/SameSite/Secure, hashed server sessions, revocation, rate limit, audit | Implemented |
| T3 | Credential stuffing | Account takeover | Argon2id, rate limits, generic errors; 2FA planned | Partial |
| T4 | CSRF on mutations | Unauthorized actions | SameSite Lax + Origin/Sec-Fetch-Site validation + JSON content type | Implemented |
| T5 | API token leak | Deploy/data access | Hash at rest, scoped, expiring, revocable, shown once | Implemented (foundation) |
| T6 | Secret exposure in logs/API | Credential leak | Encryption, masking, redaction, no secret DTOs | Partial |
| T7 | Malicious container escapes host | Full compromise | Container policy, no privileged/socket, caps drop, stronger isolation required | Planned (gated) |
| T8 | Malicious Dockerfile/build | Build host compromise | Isolated builders, no secrets, limits, restricted mounts | Planned |
| T9 | Zip-slip / symlink traversal upload | File overwrite/read | Path normalization, archive validation, agent-side protected paths | Planned |
| T10 | Domain takeover | Phishing/route hijack | FQDN ownership verification, stale claim expiry, unique routes | Planned |
| T11 | SSRF via registry/git/webhook URLs | Internal access | URL validation, DNS/IP deny rules, no control-plane egress | Planned |
| T12 | Agent impersonation/replay | Infrastructure control | TLS, per-agent credentials, nonce/timestamp, replay window, version check | Planned |
| T13 | Payment callback forgery/replay | Financial loss | Signature verification, idempotency keys, reconciliation | Planned |
| T14 | Privilege escalation via roles | Unauthorized admin | Role matrix, last-owner invariant, separate platform admin, tests | Partial (Phase 03) |
| T15 | Backup cross-tenant access | Data breach | Tenant-scoped keys, signed URLs, authorization tests | Planned |
| T16 | Resource exhaustion / noisy neighbor | Outage | CPU/RAM/pids limits, quotas, rate limits, capacity reservation | Planned |
| T17 | Database compromise via app | Data breach | Least-privilege DB role, no dynamic SQL, secrets manager | Planned |
| T18 | Supply-chain dependency compromise | Broad | Pinned versions, lockfile, audit scanning, minimal deps | Partial |
| T19 | Admin account compromise | Platform-wide | MFA for admins (planned), audit, least privilege, IP allowlist option | Planned |
| T20 | Control-plane outage affecting workloads | Availability | Outbound agents, workloads independent, documented recovery | Architecture |

## Assumptions

- Host OS and Docker Engine are patched and hardened by operators.
- TLS termination and certificate storage are configured correctly.
- Backups are stored in a separate trust/failure domain.
- Public untrusted workload hosting is disabled until T7/T8/T9 verified.

## Open risks

1. Standard Docker isolation is insufficient for hostile multi-tenant code; gating is deliberate.
2. Email delivery is a dev adapter until a provider is configured; password reset tokens are logged only in development.
3. No WAF yet; rate limiting is application-level initially.
4. Screening of user-supplied images/registries is not implemented until the build engine phase.
