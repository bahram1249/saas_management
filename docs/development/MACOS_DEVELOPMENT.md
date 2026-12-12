# macOS Development Environment

Primary dev host: macOS, Apple Silicon M3, arm64, 8 GB RAM, ~400 GB free.

Goal: develop the control plane and web apps natively on macOS, run untrusted/runtime workloads in a Lima Linux VM, and verify Linux-only storage, Docker, networking and observability behavior locally.

## Architecture

```text
macOS host
  ├─ Next.js customer/admin (native)
  ├─ NestJS API + BullMQ worker (native)
  ├─ PostgreSQL/Redis (Docker Desktop, dev only)
  ├─ Playwright/Chrome
  └─ Lima VM "hosting-runtime" (Ubuntu arm64, vz)
       ├─ Docker Engine (rootful)
       ├─ abarhost-agent (Linux arm64)
       ├─ XFS loopback dataset with project quotas
       └─ workload containers, Traefik/observability as profiles
```

Control plane remains native for fast reload. The agent connects outbound to `host.lima.internal:4000` (development only). Production uses HTTPS.

## Resource budget (8 GB)

| Component | Budget |
| --- | --- |
| macOS + tools + browser | ~3.5 GB |
| API + worker + Postgres + Redis | ~1.5 GB |
| `hosting-runtime` VM | 3 GB / 2 vCPU |
| Build/observability/backup VMs | only on demand, one at a time |

Do not run `hosting-builder`, observability and backup stacks simultaneously by default. Use profiles and stop VMs when idle. Close Docker Desktop workloads not in use.

## Prerequisites

- macOS 14+, Apple Silicon
- Homebrew, Node 24+, pnpm 12+, Go 1.24+
- Docker Desktop (host dev services only)
- Lima 2.x (`brew install lima`), native `vz` driver
- Free ports: 3000, 3101, 4000, 55432, 56379, 80/443 when proxy profile is active

## Commands (target)

```bash
pnpm infra:doctor
pnpm infra:setup            # create/start runtime VM + XFS dataset
pnpm infra:status
pnpm infra:logs
pnpm infra:stop
pnpm infra:reset            # requires explicit confirmation

pnpm test:e2e:storage
pnpm test:e2e:security
pnpm test:e2e:local
```

The runtime VM is disposable. Never treat its data as production data. The XFS image lives inside the VM ext4 root (`/var/lib/abarhost/xfs.img`), never on `/Users` shared folders.

## Current provisioning status

- Lima VM definition and idempotent scripts implemented (`pnpm infra:setup`).
- `hosting-runtime` image download is currently network-limited (~37 KB/s), so the VM/XFS E2E suite is `SKIPPED_WITH_REASON` until the image can be fetched or an offline Ubuntu arm64 cloud image is supplied.
- Mailpit email transport is implemented and verified locally.
- Docker Desktop kernel cannot mount XFS; the VM is required for XFS project-quota tests.

## Current limitations

- macOS Docker Desktop cannot mount XFS; the runtime VM is required.
- Agent runs inside the VM; container volume paths exist only in the VM.
- Control-plane API is reached via Lima host gateway. TLS is terminated by the host proxy for production, not locally.
- SQL Server cannot run natively on arm64; emulation is best-effort and never proof of AMD64 production compatibility.
- Public ACME, DNS propagation, payment gateways and email delivery remain external production gates.

## Troubleshooting

| Symptom | Fix |
| --- | --- |
| `limactl` not found | `brew install lima`; ensure `~/.local/bin` is on PATH |
| VM fails to start | `limactl stop -f hosting-runtime`; inspect `~/.lima/hosting-runtime/` logs; ensure ≥8 GB free RAM |
| API unreachable from VM | confirm API listens on `0.0.0.0:4000`; test `limactl shell hosting-runtime -- curl -s http://host.lima.internal:4000/api/health` |
| XFS mount fails | check kernel XFS support, loop devices, `prjquota`; run `pnpm infra:doctor` |
| Quota not enforced | verify mount options include `prjquota`; run the storage Linux test inside the VM |
| Low memory | stop the VM/observability, close Docker Desktop heavy containers |
