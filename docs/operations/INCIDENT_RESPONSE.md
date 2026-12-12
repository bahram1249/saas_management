# Incident Response

## Severity

- **SEV1** — tenant data breach, cross-tenant access, platform compromise, payment duplication, widespread outage.
- **SEV2** — single-tenant outage, failed backups for >24h, certificate outage, control plane down.
- **SEV3** — degraded observability, non-critical job failure, localized bug.

## On-call first 15 minutes

1. Acknowledge, assign incident commander, open a timeline (UTC).
2. Preserve evidence: structured logs, request IDs, audit events, operation IDs. Do not delete logs/containers.
3. Contain: revoke compromised sessions/API tokens/agent credentials; rotate affected secrets; isolate server if needed.
4. Assess tenant impact; do not speculate publicly.
5. Mitigate using documented rollback/restore procedures. Prefer patient recovery over destructive shortcuts.
6. Communicate status to affected customers with facts and next update time.

## Playbooks

### Cross-tenant access suspicion
- Freeze affected admin actions; preserve audit events.
- Identify actor/session/token; revoke; rotate credentials.
- Query access logs by workspace ID; determine data exposure window.
- Notify per legal/business policy; produce postmortem with root cause and test gap.

### Agent / server compromise
- Revoke agent credential and enrollment tokens; set server maintenance/offline.
- Do not trust containers on that host; snapshot for forensics, then rebuild.
- Rotate secrets available to that server; audit operations from that agent.

### Payment anomaly
- Disable the gateway callback endpoint if forgery suspected.
- Reconcile invoices/ledger; never delete records; issue compensating entries.
- Rotate gateway keys; verify idempotency.

### Data loss
- Stop writes if feasible; restore from verified backup into an isolated environment first.
- Measure RPO/loss window; validate integrity; then cut over.
- Record cause (volume deletion, migration, bug) and add regression tests.

## Postmortem

Blameless, within 5 business days for SEV1/2: timeline, impact, root cause, detection gap, response, corrective actions with owners/dates, verification. Update threat model, tests, runbooks and ADRs as needed.

## Contacts

Fill in real on-call contacts, legal, hosting/provider support, and payment provider escalation before production launch. Not stored in this repository.
