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
pnpm infra:setup            # create/start runtime VM + XFS dataset (offline-capable)
pnpm infra:status
pnpm infra:logs
pnpm infra:stop
pnpm infra:reset            # requires explicit confirmation

pnpm infra:cache:status
pnpm infra:cache:prefetch apt
pnpm infra:cache:prefetch images core
pnpm infra:cache:verify

pnpm infra:dns              # CoreDNS on 127.0.0.1:1053
pnpm test:e2e:domains
pnpm test:e2e:domains:ui
pnpm infra:acme
pnpm test:e2e:acme
pnpm infra:observability
pnpm test:e2e:observability

pnpm infra:builder:setup    # optional, one heavyweight VM at a time
pnpm infra:builder:start
pnpm infra:builder:stop

pnpm test:e2e:storage
pnpm test:e2e:storage:persistence
pnpm test:e2e:notifications
pnpm test:e2e:security
pnpm test:e2e:local
```

`LIMA_IMAGE_PATH` selects the verified Ubuntu image; `LIMA_HOME` may point at
an external volume. Both can live in gitignored `.local/infra.env`, loaded by
every `pnpm infra:*` script:

```bash
LIMA_HOME=/Volumes/bahram/lima
LIMA_IMAGE_PATH=/Volumes/bahram/VM/noble-server-cloudimg-arm64.img
```

Direct `limactl` calls need `LIMA_HOME` in the environment. See
[`OFFLINE_ARTIFACTS.md`](OFFLINE_ARTIFACTS.md) for the complete dependency and
prefetch matrix.

The runtime VM is disposable. Never treat its data as production data. The XFS image lives inside the VM ext4 root (`/var/lib/abarhost/xfs.img`), never on `/Users` shared folders.

## Current provisioning status

- `hosting-runtime` boots from the local Ubuntu 24.04.5 arm64 image; its SHA-256
  matches the upstream `noble/current` SHA256SUMS. Offline setup is verified.
- Runtime: Lima `vz`, 2 vCPU / 3 GiB / 30 GiB, rootful Docker 29.1.3, BuildKit
  buildx 0.30.1, XFS loop dataset mounted with `prjquota`.
- Real XFS quota, resize, Docker bind-mount persistence and VM-restart
  persistence tests pass inside the VM (`pnpm test:e2e:storage`,
  `pnpm test:e2e:storage:persistence`).
- `hosting-builder` uses the same verified image and provisions Docker/buildx
  offline; an offline `FROM scratch` BuildKit build passed. It is optional and
  must not run alongside the runtime VM on the 8 GB host.
- APT, xfsprogs, Docker, buildx and core ARM64 images are cached under
  `.local/artifacts`; `ABARHOST_OFFLINE=1 pnpm infra:setup` passed.
- Domain ownership verification uses local CoreDNS + a configurable DNS resolver;
  API and guided-UI E2E pass. Traefik routing and ACME/TLS are not implemented.
- Mailpit email transport is implemented and verified locally.
- Docker Desktop's kernel cannot mount XFS; the VM remains required for XFS.
- VM disks live under an external `LIMA_HOME` to avoid exhausting the macOS
  system volume during image conversion.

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
| VM fails to start | `LIMA_HOME=... limactl stop -f hosting-runtime`; inspect `$LIMA_HOME/hosting-runtime/` logs; ensure ≥8 GB free RAM |
| `limactl` cannot find the VM | Export `LIMA_HOME`; scripts read it from `.local/infra.env` |
| Disk full during image conversion | Put `LIMA_HOME` on the external volume; never recreate the VM to fix host disk pressure |
| API unreachable from VM | confirm API listens on `0.0.0.0:4000`; test `limactl shell hosting-runtime -- curl -s http://host.lima.internal:4000/api/health` |
| XFS mount fails | check kernel XFS support, loop devices, `prjquota`; run `pnpm infra:doctor` |
| Quota not enforced | verify mount options include `prjquota`; run the storage Linux test inside the VM |
| Low memory | stop the VM/observability, close Docker Desktop heavy containers |
