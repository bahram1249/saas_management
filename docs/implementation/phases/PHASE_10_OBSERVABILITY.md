# Phase 10 - Logs, Terminal, Monitoring and Notifications

Status: IN_PROGRESS

## Objective

Transparent, tenant-scoped observability and notifications.

## Dependencies

Phases 05/09.

## Scope

Live/build/deploy logs, filtering/search/download/retention, xterm terminal with expiry/audit, metrics from Prometheus/cAdvisor/node-exporter, notifications with dedup.

## Architectural Considerations

Never expose raw Prometheus/Loki/Grafana; tenant filters; terminal only into authorized container; no shared-instance shell; retention bounds.

## Implementation Tasks

- [ ] TASK-10-001 Log ingestion, retention and tenant filtering
- [ ] TASK-10-002 Log viewer UI/search/download
- [ ] TASK-10-003 Web terminal WebSocket, auth, expiry and resize
- [ ] TASK-10-004 xterm.js UI and audit metadata
- [ ] TASK-10-005 Prometheus/Alloy/Loki integration
- [ ] TASK-10-006 Metrics API and charts
- [x] TASK-10-007 In-app notifications with dedup/rate limits
- [ ] TASK-10-008 Optional email/SMS/webhook providers
- [ ] TASK-10-009 Alert condition evaluation
- [ ] TASK-10-010 Observability security and E2E tests

Task progress: 1/10 completed.

## UI/UX Requirements

Service logs/metrics tabs, terminal, notification center; real data only.

## Security Requirements

Tenant-scoped access; terminal authorization/expiry/audit; secret redaction; resource bounds.

## Acceptance Criteria

- Logs/metrics from real workloads.
- Only own data visible.
- Terminal authorized and expires.
- Storage bounded; alerts from verified conditions.

## Required Tests

Log access isolation; terminal auth/expiry; metrics API; notifications.

## Verification Results

- Control-plane Prometheus metrics implemented: `/api/metrics` behind `METRICS_ENABLED` (optional `METRICS_TOKEN`), default process metrics, HTTP request counter/histogram with bounded method/route/status labels, and no tenant identifiers.
- API test verifies the endpoint is public but feature-gated, exposes counters, and does not leak workspace/email values (35 API tests total).
- Local Prometheus profile (`pnpm infra:observability`) scrapes `/api/metrics` at `host.docker.internal:4000`; `pnpm test:e2e:observability` verifies `up{job="abarhost-api"} == 1` and a scraped request counter.
- In-app notifications implemented: dedup keys, 20-per-type-per-hour rate limit, workspace/user scoping, unread counts, mark-read/mark-all, failure hook for `CREATE_SERVICE`, notification center UI and browser E2E.
- Real failure test: invalid image failed the service, created `SERVICE_UNHEALTHY`, displayed “Broken Notify” in the UI, marked read with no console errors (`/tmp/abarhost-verify/31-notifications.png`).
- Not implemented: workload logs ingestion/viewer, Loki, Alloy, cAdvisor/node-exporter per-workload metrics, Grafana dashboards, metrics API/charts, terminal, email/SMS/webhook providers, alert evaluation.

## Known Issues

- TASK-01-013 terminal component deferred here.
- Observability is control-plane only: workload metrics/logs, Loki/Alloy, Grafana and tenant-scoped charts remain.
- `/api/metrics` is intentionally feature-gated; production must set a scrape token and network restriction.
- Notifications are in-app only; email/SMS/webhook delivery and alert-condition evaluation remain.

## Completion Summary

Not complete: 0/10 tasks. Control-plane metrics and local Prometheus scraping are a partial foundation; logs, workload metrics, UI and alerts remain.
