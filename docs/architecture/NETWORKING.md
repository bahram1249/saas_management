# Networking

## Goals

Customers get secure public HTTP(S) and private service-to-service connectivity without managing proxies, DNS or certificates. Tenants cannot reach each other's private networks or the control plane.

## Private networking

- One Docker network per project/environment, named with random/internal IDs, labels recording workspace ownership.
- Services join only their environment network; internal DNS names are stable per service (e.g. `db`, `cache`) exposed as references/connection strings.
- Databases are private by default; public exposure is explicit and warned.
- Control plane network and agent management channel are separate from workload networks; agents must not route tenant traffic to control-plane endpoints.
- Cross-tenant attachment is rejected by the agent using recorded ownership labels.

## Domains

- `Domain.fqdn` is globally unique; ownership is verified via DNS TXT before activation for custom domains.
- Routers are created only for verified, active domains pointing to an authorized service port.
- Abandoned claims expire; a stale mapping cannot be hijacked. Platform subdomains use randomized, non-identifying labels.
- Removing a domain removes the router and certificate mapping, retaining audit history.

## Reverse proxy (Traefik)

- Traefik v3 on workload servers, configured from agent-generated dynamic files (not direct customer access).
- HTTP → HTTPS redirect, HSTS after verification, WebSocket support, request body limits, IP allowlists where requested.
- Health-aware routing: only healthy containers receive traffic; failed deploys do not switch routes.
- Route application is atomic file swap + provider reload; rollbacks restore prior config.
- Internal services are never published through Traefik unless explicitly marked public.

## TLS

- ACME (Let's Encrypt) HTTP-01 initially; DNS-01 for wildcard with PowerDNS in P1.
- Certificates encrypted at rest, renewal tracking, expiry notifications, bounded retry with ACME rate-limit awareness.
- Customer-provided certificates validated: key match, chain order, hostname coverage, expiry; private keys encrypted and never returned.
- Existing valid certificates are preserved during transient failures.

## DNS (platform-owned)

Platform base domains are configurable (multiple). Customers create CNAME/A records externally; the portal shows exact instructions and verification status. PowerDNS-managed zones arrive in P1.

## Firewall expectations

Public: 80/443 only (plus SSH restricted for admin). Agent uses outbound 443 to control plane. Docker API never exposed. Internal service ports not published to host unless explicitly required and controlled.
