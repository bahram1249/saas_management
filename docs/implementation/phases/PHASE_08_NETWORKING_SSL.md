# Phase 08 - Networking, Domains, DNS and SSL

Status: NOT_STARTED

## Objective

Provide automatic secure public and private connectivity.

## Dependencies

Phases 05/07.

## Scope

Private project networks/internal DNS, custom domain verification, platform subdomains, Traefik routes, WebSockets, ACME HTTP-01/DNS-01, custom certificates, expiry notifications.

## Architectural Considerations

Unique FQDN ownership, stale claim expiry, route reconciliation, cert preservation on failure, no public DB by default.

## Implementation Tasks

- [ ] TASK-08-001 Private networks and internal DNS
- [ ] TASK-08-002 Domain model, verification and takeover protection
- [ ] TASK-08-003 Platform subdomains and configurable base domains
- [ ] TASK-08-004 Traefik route apply/remove reconciliation
- [ ] TASK-08-005 ACME HTTP-01 issuance and renewal
- [ ] TASK-08-006 DNS-01/wildcard support with PowerDNS
- [ ] TASK-08-007 Custom certificate validation and encrypted storage
- [ ] TASK-08-008 Domain/certificate UI with guided DNS
- [ ] TASK-08-009 Private/public exposure controls
- [ ] TASK-08-010 Routing, security and certificate tests

Task progress: 0/10 completed.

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

Not started.

## Known Issues

None recorded.

## Completion Summary

Not complete.
