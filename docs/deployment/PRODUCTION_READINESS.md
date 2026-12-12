# Production Readiness

This is separate from local development completion. Local simulators do not prove production readiness.

## Status model

- Implemented
- Local integration verified
- Local E2E verified
- Simulator E2E verified
- External integration pending
- Production verification pending

## Activation checklist

### Native Linux / architecture

- [ ] Native AMD64 Linux validation for all services that require it (SQL Server, AMD64-only images)
- [ ] ARM64 validation for runtime and build images
- [ ] Cross-platform build verification (no claim from emulated builds)
- [ ] Kernel/container isolation assessment (gVisor/Kata/microVM or dedicated VMs) and security verification
- [ ] Host firewall, clock sync, unattended patching

### Storage

- [ ] Real XFS project quotas or approved loopback on production hosts, quota enforcement verified
- [ ] Volume backup/restore and deletion drills
- [ ] Capacity and disk exhaustion alerts
- [ ] Native disk handling policy: never auto-format existing devices

### Networking / TLS

- [ ] Production DNS provider/zone ownership
- [ ] Publicly trusted ACME (HTTP-01/DNS-01/wildcard) issuance and renewal
- [ ] Custom certificate upload and rotation
- [ ] Traefik routing, WebSocket, rate/body limits under load
- [ ] Private network isolation and control-plane endpoint protection

### Build platform

- [ ] Dedicated hardened build hosts, no runtime socket sharing
- [ ] Build concurrency/time/disk/network limits
- [ ] Registry authentication/retention/scanning
- [ ] Source upload and archive safety verified in production config

### Observability

- [ ] Prometheus/Loki/Alloy sizing, retention, HA/backup
- [ ] Tenant-scoped log/metric access verified
- [ ] Alert routing and on-call
- [ ] No unrestricted customer access to internal dashboards

### Backups / DR

- [ ] Off-site encrypted object storage in a separate failure domain
- [ ] Database-native backups and verified restores
- [ ] RPO/RTO measured in production-like environment
- [ ] Regional disaster recovery drill
- [ ] Key/secret recovery procedure

### Commerce / communications

- [ ] Real payment gateway sandbox and production certification
- [ ] Callback signatures/idempotency/reconciliation verified
- [ ] Production transactional email/SMS provider, SPF/DKIM/DMARC
- [ ] Invoice/tax/refund policy review
- [ ] SQL Server and object storage licensing approved

### Security

- [ ] External penetration test / production security assessment
- [ ] Dependency and image vulnerability scanning in CI
- [ ] Secrets manager/rotation
- [ ] Admin MFA and least privilege
- [ ] Incident response and audit retention

### Operations

- [ ] Clean installation and agent enrollment on native hosts
- [ ] Upgrade/rollback drills
- [ ] Monitoring/backup/restore runbooks
- [ ] Capacity plan and cost baseline
- [ ] Load tests with recorded environment/results

## Honest statement

The platform is not production-ready until every applicable item above is verified in the target environment. Compilation, local simulations and macOS tests do not satisfy these gates.
