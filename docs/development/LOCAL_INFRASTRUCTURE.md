# Local Infrastructure

Local stack is split into independently runnable profiles so an 8 GB machine never runs everything at once.

## Profiles

| Profile | Components | Purpose |
| --- | --- | --- |
| `core` | macOS PostgreSQL/Redis, API, worker, web, admin, local agent (host Docker for basic container tests) | SaaS/API/UI development |
| `storage` | Lima runtime VM, XFS project-quota dataset, Docker agent | Volume/quota E2E |
| `dns` | CoreDNS, Traefik, Pebble ACME | TXT ownership and ACME simulator issuance verified; routing/TLS wiring planned |
| `build` | `hosting-builder` Lima VM, BuildKit, local registry | Deployment/build tests (planned) |
| `observability` | Prometheus (implemented), Grafana, Loki, Alloy | Control-plane scrape verified; workload metrics/logs planned |
| `backup` | MinIO object store (dev credentials) | Put/get/checksum verified; backup engine planned |
| `billing` | Local wallet top-up simulator in the API | Simulator E2E verified; plans/invoices/real gateway planned |
| `notifications` | Mailpit | Email E2E (planned) |
| `security` | Security test harness only | Isolation/abuse tests |

Only one heavyweight profile (`storage`, `build`, `observability`, `backup`) at a time.

## Runtime VM

- Name: `hosting-runtime`
- Driver: Lima `vz` (Apple virtualization)
- 2 vCPU, 3 GiB RAM, 30 GiB disk
- Base: verified Ubuntu 24.04.5 arm64 cloud image (`LIMA_IMAGE_PATH`)
- Docker: Ubuntu `docker.io`, rootful, BuildKit/buildx installed from the APT cache
- XFS image: `/var/lib/abarhost/xfs.img`, 16 GiB sparse, mounted at `/var/lib/abarhost/volumes` with `prjquota`
- Agent state: `/var/lib/abarhost-agent` (systemd `StateDirectory`, 0700)
- Docker data: VM-local ext4
- No macOS home mount by default; no Docker socket exposed beyond the VM.
- `LIMA_HOME` defaults to `~/.lima`; on this host it is set to
  `/Volumes/bahram/lima` to keep multi-gigabyte VM disks off the system volume.
- Builder: `hosting-builder` uses the same verified image (2 vCPU / 3 GiB /
  40 GiB) and is started only when the runtime VM is stopped.

Production equivalent: a real XFS filesystem mounted with `prjquota`, or the approved loopback ext4 backend. The platform never reformats physical disks automatically.

## Host ports

| Service | Port |
| --- | --- |
| customer web | 3000 |
| admin web | 3101 |
| API | 4000 |
| dev Postgres | 55432 |
| dev Redis | 56379 |
| CoreDNS (profile dns) | 1053 |
| Traefik (profile dns) | 80/443 |
| Pebble ACME | 14000 |
| Mailpit | 8025/1025 |
| MinIO (profile backup) | 9000/9001 |
| Pebble ACME (profile acme) | 14000/15000 |
| local registry | 5001 |
| Prometheus (profile observability) | 9090 |
| Grafana (planned) | 3300 |

## Idempotency

`infra:setup` must be safe to re-run: create VM only if absent, keep the XFS image if present, never reformat an existing data image, reinstall only missing packages, and preserve agent credentials. `infra:reset` deletes only `hosting-runtime` resources after typed confirmation and refuses non-local API URLs.

## Data safety

- The VM is disposable.
- XFS images are never stored on shared macOS folders.
- Quota is enforced by the filesystem (XFS project quotas / loopback ext4), not Docker labels.
- Volume deletion remains an explicit API action; reset scripts are local-only and require confirmation.

## Current verified state

- Offline image provisioning: verified Ubuntu 24.04.5 arm64 image boots with
  `vz`; QCOW2 format, aarch64, SHA-256 matches upstream.
- Offline dependency install: `ABARHOST_OFFLINE=1 pnpm infra:setup` installed
  APT packages, Docker 29.1.3 and BuildKit buildx 0.30.1 from the cache.
- Real XFS project quota: `TestXFSProjectQuota` passed inside the VM
  (64 MB limit rejected an 80 MB write; resize to 128 MB allowed the next write).
- Persistence: `pnpm test:e2e:storage:persistence` mounted the XFS volume into a
  real Redis container, restarted the VM, and verified both markers plus quota.
- Workload images: redis/nginx/postgres/minio were saved as ARM64 tarballs,
  loaded into the VM, and Redis ran with `--network none`.
- Builder: same image, Docker/buildx provisioned offline, `FROM scratch`
  BuildKit build passed.
- Mailpit profile starts locally; password-reset email verified via real SMTP
  and Mailpit API (fa RTL HTML, LTR reset link).
- Loopback ext4 quota backend verified in a privileged Linux container (64 MB
  volume; 80 MB write rejected).
- APT/artifact cache inventory and network probes are reported by
  `pnpm infra:doctor`.

## Local substitutes

| Production dependency | Local substitute | Verified as |
| --- | --- | --- |
| Public DNS | CoreDNS `.test` zone | Local integration verified for TXT ownership checks |
| Let's Encrypt | Pebble | Not implemented (planned Phase 08) |
| Object storage backups | MinIO with separate credentials/volume | Local integration (planned) |
| Payment gateway | Local gateway simulator | Simulator E2E only |
| Transactional email | Mailpit SMTP/API | Local integration (planned) |
| SQL Server | native AMD64 CI/VM; optional emulation | external/pending |

Simulators are never represented as production verification.
