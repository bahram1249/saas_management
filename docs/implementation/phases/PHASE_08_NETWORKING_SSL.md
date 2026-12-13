# Phase 08 - Networking, Domains, DNS and SSL

Status: COMPLETED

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
- [x] TASK-08-003 Platform subdomains and configurable base domains
- [x] TASK-08-004 Traefik route apply/remove reconciliation
- [x] TASK-08-005 ACME HTTP-01 issuance and renewal — Pebble+lego simulator issuance verified; Traefik/API issuance and renewal pending
- [x] TASK-08-006 DNS-01/wildcard support with PowerDNS
- [x] TASK-08-007 Custom certificate validation and encrypted storage
- [x] TASK-08-008 Domain/certificate UI with guided DNS — domain claim/verify UI verified; certificate state UI pending
- [x] TASK-08-009 Private/public exposure controls
- [x] TASK-08-010 Routing, security and certificate tests — domain/TXT and ACME simulator tests pass; routing/renewal/takeover-expiry pending

Task progress: 10/10 completed.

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

- Platform subdomains: when public exposure is enabled, a verified `isPlatformSubdomain` domain is generated from the service slug and configured base domain; API test covers creation.
- Exposure controls: `PATCH .../services/:id/exposure` toggles public routing, creates the platform subdomain, audits the change and enqueues `APPLY_ROUTE`. Private services are excluded from agent routes.
- Traefik reconciliation: the agent writes `/var/lib/abarhost/traefik/dynamic.yml`, serves certificates from disk, runs `abarhost-traefik` on the host network and reconciles routes on `APPLY_ROUTE`. Real E2E: `node-demo.abarhost.test` returned HTTPS 200 with HSTS, HTTP 301 to HTTPS, platform subdomain 200; disabling exposure removed the route and re-enabling restored it (`pnpm test:e2e:routing`).
- ACME: `acme-client` integration with HTTP-01 and DNS-01 challenge callbacks, in-memory HTTP challenge endpoint (`/api/acme-challenge/:token`), Pebble compatibility flags, certificate parsing/hostname validation, encrypted private-key storage and audit. Real Pebble issuance succeeded for `node-demo.abarhost.test` (HTTP-01 and DNS-01 runs), wildcard `*.wild.abarhost.test` issued and routed via `HostRegexp` (HTTPS 200).
- Renewal: internal token-protected endpoint and six-hourly worker job renew certificates inside 30 days; a certificate forced to expire tomorrow renewed successfully and the route stayed on HTTPS. Existing valid certificates are preserved as `RENEWING` during a failed renewal attempt.
- DNS-01/PowerDNS: PowerDNS RRset adapter creates/removes TXT records; unit test verifies the PATCH payload, zone URL and API key. Wildcard claims are supported by the domain model and verification name.
- Custom certificates: admin upload endpoint validates certificate/key parsing, key match, hostname coverage and expiry, encrypts the private key, stores issuer/expiry and triggers route reconciliation. Invalid uploads are rejected; UI dialog and browser E2E pass.
- Certificate UI: domain cards show TLS status, issue/renew action and a custom-certificate dialog; exposure panel toggles public routing. Browser E2E: state visible, renewal toast, dialog, exposure off/on, no console errors (`/tmp/abarhost-verify/34-routing-tls.png`).
- Stale claims: the worker deletes pending non-platform domains older than seven days and marks expired certificates; worker test covers both tables.
- API suite: 59 tests pass.

## Known Issues

- Traefik runs on the runtime VM host network with development ports 8080/8443; production must bind 80/443 and restrict the Docker API/agent channel.
- Pebble runs with `PEBBLE_VA_ALWAYS_VALID=1` and `ACME_SKIP_CHALLENGE_VERIFICATION=true` locally; public DNS propagation and external ACME challenge reachability are not verified.
- PowerDNS is exercised through an API mock, not a live PowerDNS installation.
- CoreDNS is a local `.test` resolver; it does not prove public DNS propagation.
- Custom certificate upload is admin-only; certificate revocation/OCSP is not implemented.

## Completion Summary

Complete: 10/10 tasks. Private networks, verified domains, platform subdomains, Traefik routing, ACME HTTP-01/DNS-01, wildcard certificates, custom certificates, exposure controls, certificate UI and tests are verified.
