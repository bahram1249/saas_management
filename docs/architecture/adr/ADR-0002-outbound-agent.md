# ADR-0002: Outbound, allowlisted server agent

Status: Accepted
Date: 2026-12-12

## Context

Workload servers must be managed without exposing management ports or SSH. Customer workloads are untrusted and must not gain infrastructure access via the control plane.

## Decision

Each server runs a Go agent that connects outbound to the control plane over authenticated TLS. Enrollment uses a single-use token; thereafter a per-agent credential signs requests with nonce/timestamp replay protection. Commands are an explicit allowlist of infrastructure operations tied to durable `Operation` records. No generic remote shell API is exposed. Agents never accept inbound management connections.

## Alternatives Considered

- Inbound SSH/agent with port exposure: larger attack surface, firewall burden.
- Direct Docker API over TLS: too powerful, no operation allowlist.
- Kubernetes: unnecessary complexity for initial product.

## Consequences

Requires durable operation/command queue and reconnection reconciliation. Agent credentials must be protected on hosts. Terminal access is a separate, narrowly scoped capability.

## Affected Components

`apps/agent`, operation orchestration in `apps/api`, docs/architecture/SERVER_AGENT.md, THREAT_MODEL.
