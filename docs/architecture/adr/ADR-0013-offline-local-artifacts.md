# ADR-0013: Offline-first local VMs and a shared artifact cache

Status: Accepted
Date: 2026-12-13

## Context

The macOS development host is an 8 GB Apple Silicon machine. Remote Ubuntu
cloud-image downloads were limited to roughly 37 KB/s, blocking Lima VM
creation, XFS project-quota tests and the builder. The system disk is also
small, while a large external volume is available. Developing with an implicit
network dependency makes provisioning slow and unreproducible, and hides which
dependencies are genuinely missing.

## Decision

1. **Local image first.** `LIMA_IMAGE_PATH` points at a verified Ubuntu arm64
   cloud image. Relative paths are made absolute. The image must be QCOW2/raw,
   arm64, large enough to be a cloud image, and match a trusted SHA-256 from
   `infrastructure/lima/images.lock`, a sidecar, or `LIMA_IMAGE_SHA256`. Remote
   downloads are an explicit fallback (`ABARHOST_ALLOW_REMOTE_IMAGE=1`).
2. **Same image for runtime and builder.** Runtime and builder VMs share the
   verified image; their CPU/RAM/disk differ, not their base.
3. **Never recreate existing instances.** `infra:setup` creates only when the
   instance is absent. Existing VM disks and the XFS image are preserved.
4. **External `LIMA_HOME`.** VM disks live under a configurable `LIMA_HOME`
   (external volume on this host). Direct `limactl` use requires the variable;
   scripts load it from gitignored `.local/infra.env`.
5. **Rootful Docker in the VM.** The VM installs Ubuntu's `docker.io` +
   `docker-buildx` packages and runs rootful Docker, matching the agent's
   `/var/run/docker.sock` default. Lima's rootless Docker template is not used.
6. **Reusable artifact cache.** `.local/artifacts` (or
   `ABARHOST_ARTIFACT_CACHE`) holds the verified image, APT `.deb` files plus
   matching indexes, ARM64 image tarballs, and a manifest. Prefetch is explicit;
   `infra:doctor` reports cached/missing items and network probes.
7. **Offline APT is strict.** The guest imports cached indexes and packages and
   installs with `--no-download --no-upgrade --no-install-recommends`. Missing
   packages fail with the exact prefetch command instead of silently fetching or
   upgrading base packages.
8. **Proxies, mirrors and resume are first-class.** Host/guest proxy settings,
   APT/registry mirrors, Docker layer reuse and `curl -C -` image resume are
   honoured. Node pnpm stores and Go module caches remain additional caches.
9. **Dependency reporting is separate per dependency.** The image, APT,
   xfsprogs, Docker, BuildKit, workload images, DNS/ACME, observability,
   backups, Mailpit and application packages each have their own cache and
   status; solving one never implies the others are solved.

## Alternatives Considered

- Continue relying on remote Lima downloads: proven unreliable and slow.
- Use Docker Desktop for XFS tests: its kernel lacks XFS; mocking quota was rejected.
- Recreate the VM with a larger disk to work around host disk pressure: destroys
  data and does not address the system-volume limit.
- Automatically fetch every image on setup: slow, opaque, and masks missing
  artifacts. Prefetch stays explicit and reported.

## Consequences

Provisioning is reproducible and fast after a one-time prefetch. The setup has
more validation code and a cache to maintain. Offline installs must be tested
after dependency changes. DNS/ACME, observability and backups still require
their own profiles and verification; an offline base image is not a claim that
those stacks work offline.

## Affected Components

`infrastructure/scripts/local/*`, `infrastructure/lima/*`, Lima VM configs,
agent storage tests, builder, doctor, E2E matrix, blocker register.
