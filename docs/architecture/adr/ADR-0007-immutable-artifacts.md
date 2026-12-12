# ADR-0007: Immutable deployment artifacts and versioned releases

Status: Accepted
Date: 2026-12-12

## Context

Rollback and failure safety require an exact record of what ran. Rebuilding tags is not reproducible.

## Decision

Every successful deployment produces an immutable artifact identified by content hash and (where applicable) image digest. `Deployment` records version, artifact reference, status and timings. Failed builds never become active releases. Rollback recreates from a retained artifact. Retention cleans unreferenced artifacts only.

## Alternatives Considered

- Mutable `latest` tags: not reproducible, dangerous rollback.
- Rebuild on rollback: slow and non-deterministic.
- Git SHA only: misses build environment changes.

## Consequences

Storage/registry retention required. Stateful services need documented safe replacement. Artifacts are tenant-scoped.

## Affected Components

Deployment engine, agent container operations, storage retention, CLI.
