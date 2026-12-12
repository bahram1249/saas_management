# ADR-0009: Gate untrusted public workloads behind verified isolation

Status: Accepted
Date: 2026-12-12

## Context

Docker's default isolation shares the host kernel and is not sufficient for arbitrary hostile multi-tenant code. Escapes or kernel exploits could compromise all tenants.

## Decision

Enforce a strict container policy now (no privileged, host namespaces, Docker socket or unmanaged host mounts; dropped capabilities; no-new-privileges; seccomp; CPU/memory/pids limits). Keep public onboarding of arbitrary executable workloads disabled (`PLATFORM_ALLOW_UNTRUSTED_WORKLOADS=false`) until stronger isolation (gVisor/Kata/microVM/dedicated VMs) is selected and verified in Phase 17. Build environments are isolated separately. Document residual risk honestly.

## Alternatives Considered

- Standard Docker isolation only: unacceptable for hostile public workloads.
- Kubernetes: does not solve kernel isolation by itself.
- Immediate gVisor default: compatibility/perf must be tested per template; can be adopted incrementally.

## Consequences

Templates may be restricted to trusted/curated images initially. Public launch requires isolation verification; dedicated-customer servers can reduce blast radius. The flag and results are recorded in the verification matrix.

## Affected Components

Agent container policy, template catalog, Phase 17 security tests, docs.
