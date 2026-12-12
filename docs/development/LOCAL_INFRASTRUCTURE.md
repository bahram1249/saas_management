# Local Infrastructure

Local stack is split into independently runnable profiles so an 8 GB machine never runs everything at once.

## Profiles

| Profile | Components | Purpose |
| --- | --- | --- |
| `core` | macOS PostgreSQL/Redis, API, worker, web, admin, local agent (host Docker for basic container tests) | SaaS/API/UI development |
| `storage` | Lima runtime VM, XFS project-quota dataset, Docker agent | Volume/quota E2E |
| `dns` | CoreDNS, Traefik, Pebble ACME | Domain/TLS tests (planned) |
| `build` | `hosting-builder` Lima VM, BuildKit, local registry | Deployment/build tests (planned) |
| `observability` | Prometheus, Grafana, Loki, Alloy | Metrics/logs E2E (planned) |
| `backup` | MinIO backup instance (separate volume/credentials) | Backup/restore E2E (planned) |
| `billing` | Payment simulator | Billing journey E2E (planned) |
| `notifications` | Mailpit | Email E2E (planned) |
| `security` | Security test harness only | Isolation/abuse tests |

Only one heavyweight profile (`storage`, `build`, `observability`, `backup`) at a time.

## Runtime VM

- Name: `hosting-runtime`
- Driver: Lima `vz` (Apple virtualization)
- 2 vCPU, 3 GiB RAM, 30 GiB disk
- Template: Docker
- XFS image: `/var/lib/abarhost/xfs.img`, 16–20 GiB sparse, mounted at `/var/lib/abarhost/volumes` with `prjquota`
- Agent state: `/var/lib/abarhost-agent` (0600)
- Docker data: VM-local ext4
- No macOS home mount by default; no Docker socket exposed beyond the VM.

Production equivalent: a real XFS filesystem mounted with `prjquota`, or the approved loopback ext4 backend. The platform never reformats physical disks automatically.

## Host ports

| Service | Port |
| --- | --- |
| customer web | 3000 |
| admin web | 3101 |
| API | 4000 |
| dev Postgres | 55432 |
| dev Redis | 56379 |
| Traefik (profile dns) | 80/443 |
| Pebble ACME | 14000 |
| Mailpit | 8025/1025 |
| local registry | 5001 |
| Prometheus/Grafana | 9090/3300 |

## Idempotency

`infra:setup` must be safe to re-run: create VM only if absent, keep the XFS image if present, never reformat an existing data image, reinstall only missing packages, and preserve agent credentials. `infra:reset` deletes only `hosting-runtime` resources after typed confirmation and refuses non-local API URLs.

## Data safety

- The VM is disposable.
- XFS images are never stored on shared macOS folders.
- Quota is enforced by the filesystem (XFS project quotas / loopback ext4), not Docker labels.
- Volume deletion remains an explicit API action; reset scripts are local-only and require confirmation.

## Current verified state

- Mailpit profile starts locally; password-reset email verified via real SMTP and Mailpit API (fa RTL HTML, LTR reset link).
- Loopback ext4 quota backend verified in a privileged Linux container (64MB volume; 80MB write rejected).
- XFS backend/test implemented; real XFS mount E2E pending because the Lima image download is network-limited and Docker Desktop lacks XFS.
- Runtime VM scripts are idempotent; VM creation is implemented but not yet verified end-to-end on this network.

## Local substitutes

| Production dependency | Local substitute | Verified as |
| --- | --- | --- |
| Public DNS | CoreDNS `.test` zone | Local integration (planned) |
| Let's Encrypt | Pebble | Local ACME simulator (planned) |
| Object storage backups | MinIO with separate credentials/volume | Local integration (planned) |
| Payment gateway | Local gateway simulator | Simulator E2E only |
| Transactional email | Mailpit SMTP/API | Local integration (planned) |
| SQL Server | native AMD64 CI/VM; optional emulation | external/pending |

Simulators are never represented as production verification.
