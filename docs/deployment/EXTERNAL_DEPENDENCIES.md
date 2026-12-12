# External Dependencies

| Dependency | Local substitute | Local limitation | Production requirement | Status |
| --- | --- | --- | --- | --- |
| Public DNS | CoreDNS `.test` | No public propagation | Real DNS provider/zones + nameservers | EXTERNAL_VERIFICATION_PENDING |
| Trusted TLS | Pebble ACME + local CA | Not browser-trusted | Let's Encrypt/public CA, renewal, rate limits | EXTERNAL_VERIFICATION_PENDING |
| SQL Server | optional AMD64 emulation / native AMD64 host | Apple Silicon cannot run natively; licensing | Licensed SQL Server edition on AMD64 | EXTERNAL_VERIFICATION_PENDING |
| Object storage | MinIO local/backup instance | Not off-site | S3-compatible production bucket, lifecycle, credentials | EXTERNAL_VERIFICATION_PENDING |
| Backups | separate local MinIO + volume | Same machine/failure domain | Off-site independent storage + restore drills | PRODUCTION_VERIFICATION_PENDING |
| Payment gateway | local simulator | Not real money | Provider sandbox → production certification | EXTERNAL_VERIFICATION_PENDING |
| Email | Mailpit | No external delivery | SMTP/API provider + SPF/DKIM/DMARC | EXTERNAL_VERIFICATION_PENDING |
| Observability | local Prometheus/Grafana/Loki/Alloy | Single host, short retention | Sized HA/backup, alerting, on-call | PRODUCTION_VERIFICATION_PENDING |
| Build host | Lima builder VM | Local isolation only | Hardened dedicated build infrastructure | PRODUCTION_VERIFICATION_PENDING |
| Workload isolation | Docker + policy/local VM | Shared kernel | gVisor/Kata/microVM/dedicated VMs verified | PRODUCTION_VERIFICATION_PENDING |
| AMD64 compatibility | cross-build/emulation | Not native proof | Native AMD64 regression suite | EXTERNAL_VERIFICATION_PENDING |
| Domain email/legal | — | — | Business/legal review (terms, privacy, tax) | EXTERNAL_VERIFICATION_PENDING |

## Rules

- Local substitutes must be labelled SIMULATOR/LOCAL in verification reports.
- Never store production credentials in the repo or local scripts.
- Production configuration must be environment-driven and fail closed.
- Simulator endpoints must be disabled when `NODE_ENV=production`.
