# Offline and Local Artifacts

The macOS development setup is **local-image first**. A verified Ubuntu arm64
cloud image is used for the runtime and builder VMs; network access is only an
optional fallback. This document lists every external dependency separately and
how to prefetch, import, verify and consume it offline.

Last verified: 2026-12-13 on macOS arm64 (M3, 8 GB) with Lima 2.2.1, Ubuntu
24.04.5, Docker 29.1.3 and BuildKit/buildx 0.30.1.

## Cache layout

Default location: `<repo>/.local/artifacts` (gitignored). Override with
`ABARHOST_ARTIFACT_CACHE=/path/to/cache` (use the external volume when the
system disk is tight).

```text
.local/artifacts/
  apt/
    archives/*.deb          # dependency closure for infrastructure packages
    lists/                  # APT indexes that match the cached .debs
    packages.txt            # resolved package/version report
  images/lima/
    noble-server-cloudimg-arm64.img[.part]
  images/arm64/
    redis_7.4-alpine.tar    # docker save output per architecture
    ...
  manifest.tsv              # component, item, source, digest, timestamp
```

`pnpm infra:cache:status` reports cached and missing items; it never downloads.

## VM base image

| Item | Value |
| --- | --- |
| Default path | `LIMA_IMAGE_PATH` or `.local/artifacts/images/lima/noble-server-cloudimg-arm64.img` |
| Verified image | Ubuntu 24.04.5 LTS (noble) server cloud image, arm64 |
| Format | QCOW2 v3, 3.5 GiB virtual, ~588 MiB on disk |
| SHA-256 | `50e24e1fb79e89116e939d90aa7738f7af48c442fa1bc2510131e0b39c50348e` |
| Trust source | Matches `https://cloud-images.ubuntu.com/noble/current/SHA256SUMS` |
| Pin | `infrastructure/lima/images.lock` |

Resolution order:

1. `LIMA_IMAGE_PATH` (relative paths are resolved to absolute).
2. The artifact cache path above.
3. Remote fallback **only** when `ABARHOST_ALLOW_REMOTE_IMAGE=1`; URL from
   `ABARHOST_LIMA_IMAGE_URL`, optional digest from `ABARHOST_LIMA_IMAGE_SHA256`.

Validation checks existence, readability, minimum size, QCOW2/raw format,
filename architecture and SHA-256. Boot additionally asserts `uname -m` is
`aarch64`. A sidecar `<image>.sha256` or `LIMA_IMAGE_SHA256` overrides the lock.
Unverified images require `ABARHOST_ALLOW_UNVERIFIED_IMAGE=1` and are reported.

```bash
# Use an image from anywhere:
export LIMA_IMAGE_PATH=/Volumes/bahram/VM/noble-server-cloudimg-arm64.img
pnpm infra:doctor
pnpm infra:setup

# Import into the cache, then use it without the original path:
pnpm infra:cache:import lima-image /Volumes/bahram/VM/noble-server-cloudimg-arm64.img
pnpm infra:cache:fetch lima-image https://cloud-images.ubuntu.com/noble/current/noble-server-cloudimg-arm64.img
```

`fetch lima-image` resumes a partial `.part` download with `curl -C -`, retries,
honours `ABARHOST_PROXY`/`HTTPS_PROXY`, and verifies the digest before use.

## Dependency matrix

| Dependency | Used by | Cache / offline source | Prefetch | Local status |
| --- | --- | --- | --- | --- |
| Ubuntu cloud image | Lima runtime/builder | `images/lima/*.img` | `cache:fetch lima-image` or import | **Verified** offline boot, SHA-256 matches upstream |
| APT packages + indexes | VM provisioning | `apt/archives`, `apt/lists` | `cache:prefetch apt` | **Verified**: 70 debs / 176 MB; `ABARHOST_OFFLINE=1 infra:setup` |
| `xfsprogs`, `util-linux`, `e2fsprogs` | XFS quota/loop mounts | APT cache | `cache:prefetch apt` | **Verified** (real prjquota mount) |
| Docker Engine (`docker.io`) | agent workloads | APT cache | `cache:prefetch apt` | **Verified** Docker 29.1.3 inside VM |
| BuildKit (`docker-buildx`) | builder VM | APT cache | `cache:prefetch apt` | **Verified** buildx 0.30.1, offline `FROM scratch` build |
| Workload ARM64 images | runtime containers | `images/arm64/*.tar` | `cache:prefetch images core` | **Verified** redis/nginx/postgres/minio loaded and Redis ran with `--network none` |
| DNS/ACME images | Traefik/ACME profile | `images/arm64` (`dns`) | `cache:prefetch images dns` | CoreDNS TXT + Pebble ACME simulator verified; Traefik routing/product issuance pending |
| Prometheus/Loki/Alloy/Grafana | observability profile | `images/arm64` (`observability`) | `cache:prefetch images observability` | Prometheus control-plane scrape implemented; Loki/Alloy/Grafana pending |
| MinIO + mc | backup object storage | `images/arm64` (`backup`) | `cache:prefetch images backup` | MinIO put/get/checksum E2E verified; product backup engine/restore not implemented |
| Mailpit | email E2E | host Docker image + Mailpit API | `docker pull axllent/mailpit:latest` | **Verified** password-reset and email-verification SMTP/API E2E |
| pnpm packages | host apps | pnpm store | `cache:prefetch pnpm` | Store available; offline install documented, not yet exercised in CI |

## APT offline behavior

`cache:prefetch apt` runs `ubuntu:24.04` and downloads the dependency closure
for `infrastructure/lima/packages.txt`, plus the exact APT indexes. The VM
imports the indexes and `.deb` files, then installs with:

```bash
apt-get install -y --no-download --no-upgrade --no-install-recommends ...
```

`--no-upgrade` is deliberate: the cache must not silently upgrade the cloud
image's base packages. `--no-download` fails loudly if any dependency is
missing. If online `apt-get update`/install fails, provisioning retries from
the cache before reporting an actionable error.

Set `ABARHOST_OFFLINE=1` to force the offline path and prove the cache works:

```bash
ABARHOST_OFFLINE=1 pnpm infra:setup
```

## Mirrors, proxies, retries and resume

| Setting | Purpose |
| --- | --- |
| `ABARHOST_APT_MIRROR` | APT mirror; defaults to `ports.ubuntu.com/ubuntu-ports` on arm64 |
| `ABARHOST_DOCKER_REGISTRY_MIRROR` | Docker daemon `registry-mirrors` in the VM |
| `ABARHOST_LIMA_IMAGE_URL` | Remote fallback image URL/mirror |
| `HTTPS_PROXY` / `ABARHOST_PROXY` | Guest apt/Docker proxy and host curl proxy |
| `NO_PROXY` / `ABARHOST_NO_PROXY` | Proxy bypass; local Lima hostnames are always added |
| `ABARHOST_NETWORK_TIMEOUT` | Doctor probe timeout (seconds) |

- Docker image pulls resume by layer; `cache:prefetch images` reuses pulled layers.
- APT downloads use `Acquire::Retries=5` and four outer retries; existing `.deb`
  files are kept between attempts.
- `cache:fetch lima-image` resumes an interrupted image download.
- Lima's own remote fallback does not resume; prefer the cached fetch command.

## External disk and `LIMA_HOME`

Lima stores VM disks and images in `LIMA_HOME` (default `~/.lima`). On the 8 GB
M3 host the system volume can run out of space during a builder image
conversion, so the local setup uses:

```bash
export LIMA_HOME=/Volumes/bahram/lima
```

`.local/infra.env` (gitignored) is loaded by every local infra script, so
`pnpm infra:*` see the same home. Direct `limactl` calls need the variable too:

```bash
LIMA_HOME=/Volumes/bahram/lima limactl list
```

Moving an existing VM: stop it, move its directory under the new home, copy
`_config`, set `LIMA_HOME`, then start and verify the XFS mount. Do not recreate
the instance or reformat the XFS image.

## Verification evidence

```text
pnpm infra:doctor                         PASS (image digest, cache, probes)
ABARHOST_OFFLINE=1 pnpm infra:setup      PASS (VM, Docker 29.1.3, XFS prjquota)
pnpm test:e2e:storage                     PASS (quota + resize)
pnpm test:e2e:storage:persistence         PASS (Docker bind mount + VM restart)
ABARHOST_OFFLINE=1 pnpm infra:builder:setup PASS (Docker + buildx)
docker build FROM scratch                 PASS inside hosting-builder
docker run --network none redis:7.4-alpine PASS from cached tar
```

## Missing dependencies (honest status)

The offline image removes the boot blocker; it does **not** make every external
dependency offline. DNS/ACME, observability, backups, payment gateway, public
email and native AMD64 builds still need their own implementation and/or
external verification. They are tracked in
[`../implementation/BLOCKERS.md`](../implementation/BLOCKERS.md) and the
[`E2E test matrix`](../testing/E2E_TEST_MATRIX.md).
