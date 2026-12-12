# ADR-0008: Traefik with agent-managed dynamic configuration

Status: Accepted
Date: 2026-12-12

## Context

Need HTTP/HTTPS routing, WebSockets, automatic TLS and per-domain routes without customers touching proxy config or the Docker socket.

## Decision

Run Traefik v3 on workload servers. The agent writes validated dynamic configuration atomically (file provider) for authorized domains and reloads it. Customers never receive proxy access. Only healthy containers are routed; private services are not exposed. Certificates are managed by the control plane/agent with encrypted storage.

## Alternatives Considered

- Nginx + custom reload scripts: workable, more bespoke ACME/route logic.
- Caddy: good TLS defaults but dynamic multi-tenant routing/state less aligned with our needs.
- Traefik labels on customer containers: customer influence and Docker-socket coupling.

## Consequences

Agent must validate route configs and preserve valid certs on failure. Route state is reconciled from DB. Traefik is a critical per-server component; monitoring required.

## Affected Components

Agent, networking module, operations docs.
