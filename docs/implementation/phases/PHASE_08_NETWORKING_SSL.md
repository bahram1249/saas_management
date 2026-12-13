# Phase 08 - Networking, Domains, DNS and SSL

Status: IN_PROGRESS

## Objective

Provide automatic secure public and private connectivity.

## Dependencies

Phases 05/07.

## Scope

Private project networks/internal DNS, custom domain verification, platform subdomains, Traefik routes, WebSockets, ACME HTTP-01/DNS-01, custom certificates, expiry notifications.

## Architectural Considerations

Unique FQDN ownership, stale claim expiry, route reconciliation, cert preservation on failure, no public DB by default.

## Implementation Tasks

- [x] TASK-08-001 Private networks and internal DNS — per-environment bridge network + Docker DNS verified
- [x] TASK-08-002 Domain model, verification and takeover protection — DNS TXT verification, tenant-scoped claims, global uniqueness; stale-claim expiry remains
- [ ] TASK-08-003 Platform subdomains and configurable base domains
- [ ] TASK-08-004 Traefik route apply/remove reconciliation
- [ ] TASK-08-005 ACME HTTP-01 issuance and renewal — Pebble+lego simulator issuance verified; Traefik/API issuance and renewal pending
- [ ] TASK-08-006 DNS-01/wildcard support with PowerDNS
- [ ] TASK-08-007 Custom certificate validation and encrypted storage
- [ ] TASK-08-008 Domain/certificate UI with guided DNS — domain claim/verify UI verified; certificate state UI pending
- [ ] TASK-08-009 Private/public exposure controls
- [ ] TASK-08-010 Routing, security and certificate tests — domain/TXT and ACME simulator tests pass; routing/renewal/takeover-expiry pending

Task progress: 2/10 completed.

## UI/UX Requirements

Guided domain setup with copyable DNS records, propagation status, cert state and clear errors.

## Security Requirements

Ownership verification, unique routes, TLS private key encryption, HSTS after verification, ACME retry limits.

## Acceptance Criteria

- Platform subdomains route.
- Verified custom domains route to intended services.
- Automatic issuance verified in test environment.
- Custom certs validated.
- Unauthorized domain claims rejected; private services remain private.

## Required Tests

Domain takeover, routing, certificate parsing, ACME staging tests.

## Verification Results

- Domain claims implemented: workspace-scoped model, lowercase FQDN validation, global unique claim, platform-base-domain reservation, optional service attachment, TXT verification name/value, idempotent verify, delete requires ADMIN, audit events.
- Real DNS E2E passed: API created `app-<ts>.abarhost.test`, the test published `_abarhost.app-<ts>.abarhost.test TXT <token>` in local CoreDNS (`pnpm infra:dns`), the API resolved it through `DNS_RESOLVER=127.0.0.1:1053`, marked the domain VERIFIED, re-verified idempotently, and deleted it.
- API integration: 45 tests pass overall, including domain create/list, cross-tenant claim denial, platform-domain rejection, missing-TXT failure, tenancy denial and delete.
- Private environment networks: agent creates an idempotent `abarhost-env-<environmentId>` bridge network and attaches service containers. Real VM test: a Redis container resolved `abarhost-svc-<postgres-id>` to `172.18.0.2` via Docker DNS. Connection profiles can use the container name as an internal host.
- CoreDNS profile added (port 1053, zone `abarhost.test`); Docker Desktop requires a container restart to pick up host-side zone changes, handled by the E2E script.
- Guided domain UI added to service detail: create claim, copyable TXT name/value, verify, status and delete; browser check passed with no console errors (`/tmp/abarhost-verify/28-domain-verified.png`). Certificate state display exists but issuance is not wired to domains.
- Local ACME simulator: Pebble (`pnpm infra:acme`) issued a certificate to lego for `demo.abarhost.test`; issuer/SAN/expiry checked (`pnpm test:e2e:acme`). `PEBBLE_VA_ALWAYS_VALID=1` skips challenge reachability, so public HTTP-01/DNS-01, Traefik integration and renewal are not verified.

Not yet: Traefik route reconciliation, ACME issuance/renewal, platform subdomain routing, custom certificates, guided domain UI, wildcard DNS.

## Known Issues

- Domain verification is implemented, but verified domains are not routed yet: Traefik route apply/remove and certificate issuance are pending.
- Guided domain setup for ownership is implemented; Traefik routing, certificate status UI and TLS issuance/renewal are pending.
- Stale pending-claim expiry/takeover protection is limited to global uniqueness and token proof.
- CoreDNS is a local `.test` resolver; it does not prove public DNS propagation.
- Private networks are internal only; public routing/Traefik and external exposure remain.

## Completion Summary

Not complete: 1/10 tasks. Domain ownership verification is the only completed slice; routing, ACME, certificates, UI and exposure controls remain.
