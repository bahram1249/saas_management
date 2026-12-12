# Deployment Engine

## Goals

Reliable, versioned, immutable deployments with visible logs, safe failure behavior and rollback — for managed runtimes (Node.js/NestJS/Next.js), Dockerfiles and prebuilt images.

## Flow

```text
queued → uploading → building → starting → verifying → succeeded
                    ↘ failed / cancelled (active release untouched)
```

1. Create `Deployment` (version, source mode) inside the service transaction; enqueue job with idempotency key.
2. Source upload: tarball, compressed, bounded size; resumable/chunked planned; traversal/symlink/absolute-path rejection; protected paths filtered and then enforced again on server.
3. Build: isolated builder container on a build-capable server; no platform secrets; CPU/RAM/time limits; cache scoped per workspace/service. Dockerfile builds use BuildKit with restricted network policy.
4. Artifact: image digest + content hash stored; artifact retained in registry/object storage. Successful artifact immutable.
5. Start: agent creates/replaces container with the new image, managed volumes, env config, resource limits.
6. Verify: health check with timeout; only then mark active release and route traffic.
7. Logs: build and runtime logs streamed/persisted with retention and tenant scoping.
8. Rollback: select retained successful deployment; recreate container from its immutable artifact. Stateful services require an explicit compatibility/safe-replacement procedure.

## Managed runtime builders

Node.js/NestJS/Next.js: detect lockfile/package manager, version selection (Node 20/22/24), install/build/start commands, root directory, monorepo support, build vs runtime resource profiles, runtime port, health path. Build environment is separate from runtime.

## Isolation

Build containers are untrusted. No host Docker socket inside builds, no privileged builds, restricted mounts, network egress controls, resource limits, cache poisoning prevention. Build servers may be dedicated.

## Data safety

- Deployments never write host bind paths; only managed volumes at declared mount paths.
- Protected paths (`.env*`, uploads/, storage/, data/, backups/) are preserved; agent verifies before replacement.
- Stateful services: document single-writer behavior; do not run two instances against the same writable volume. Blue/green only for stateless compatible services (P1).

## Retention

Configurable per plan: number of retained releases and days; cleanup removes unreferenced artifacts and old build caches, never volumes or backups.

## Current state

Container runtime operations exist (Phase 05): hardened create/start/stop/restart/delete, image pull/digest, resource limits, heartbeat reconciliation and custom-container UI. The versioned deployment engine (source upload, isolated builds, immutable artifacts, logs, rollback, CLI) is Phase 09 and has not been implemented. Schema fields for deployment artifacts remain planned.
