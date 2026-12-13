# Phase 10 - Logs, Terminal, Monitoring and Notifications

Status: COMPLETED

## Objective

Transparent, tenant-scoped observability and notifications.

## Dependencies

Phases 05/09.

## Scope

Live/build/deploy logs, filtering/search/download/retention, xterm terminal with expiry/audit, metrics from Prometheus/cAdvisor/node-exporter, notifications with dedup.

## Architectural Considerations

Never expose raw Prometheus/Loki/Grafana; tenant filters; terminal only into authorized container; no shared-instance shell; retention bounds.

## Implementation Tasks

- [x] TASK-10-001 Log ingestion, retention and tenant filtering
- [x] TASK-10-002 Log viewer UI/search/download
- [x] TASK-10-003 Web terminal WebSocket, auth, expiry and resize
- [x] TASK-10-004 xterm.js UI and audit metadata
- [x] TASK-10-005 Prometheus/Alloy/Loki integration
- [x] TASK-10-006 Metrics API and charts
- [x] TASK-10-007 In-app notifications with dedup/rate limits
- [x] TASK-10-008 Optional email/SMS/webhook providers
- [x] TASK-10-009 Alert condition evaluation
- [x] TASK-10-010 Observability security and E2E tests

Task progress: 10/10 completed.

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
- Workload logs: agent `FETCH_LOGS` demultiplexes Docker stdout/stderr with timestamps; API stores lines in `ServiceLog` with workspace/service scope, search, 1,000-line bounds and download. UI fetches/searches/downloads real container output; worker deletes logs after 7 days.
- Metrics: agent `FETCH_METRICS` uses the Docker stats API (CPU, memory, network, PIDs); `ServiceMetric` retention is 7 days; API series endpoint and SVG charts show real samples. UI sampling verified with a live Node container (CPU/memory visible).
- Terminal: one-time token sessions (15 minutes), WebSocket gateway at `/ws/terminal`, resize acknowledgements, command execution through agent `EXEC_COMMAND` inside the owning container, audit `terminal.opened`/`terminal.closed`. xterm.js dialog focuses the terminal, sends commands and displays output; real `echo abarhost-terminal-ok` returned exit 0.
- Observability stack: Prometheus scrapes `/api/metrics`, node-exporter and Loki (`up=1` for all three); Loki accepted a pushed line and returned it. The API pushes fetched workload logs to Loki when `LOKI_URL` is set and exposes a Loki query endpoint; `pnpm test:e2e:observability:vm` verified workload logs round-trip through Loki. An Alloy configuration is provided for production shipping, but the local verification uses direct API push.
- Notification providers: EMAIL (MailService), WEBHOOK (HTTP POST) and SMS (configurable HTTP provider) channels with ADMIN CRUD; webhook delivery verified with a local receiver. In-app notifications remain the source of truth and delivery failures never block notification creation.
- Alerts: CRUD rules (CPU/memory, ABOVE/BELOW, window), worker evaluation every five minutes through the internal token endpoint, deduplicated `RESOURCE_EXHAUSTION` notifications. API test triggered an alert and verified webhook delivery.
- Security/tests: log tenant isolation (cross-tenant 404), terminal expiry/close rejection, metrics shape, alert/webhook flow. API suite 63 tests; agent Docker stream parser tests pass; browser observability E2E passed with no console errors (`/tmp/abarhost-verify/35-observability.png`).

## Known Issues

- The terminal is command-oriented (one command per line) rather than a persistent PTY; resize is acknowledged but does not resize a PTY.
- Alloy is configured but not run in the local verification; workload log shipping is verified through the API's Loki push path.
- cAdvisor/Grafana dashboards are not deployed; container metrics come from the Docker stats API, node metrics from node-exporter.
- `/api/metrics` remains feature-gated; production must set a scrape token and network restriction.
- Loki and the observability stack are development profiles without authentication; production requires network isolation/SSO.

## Completion Summary

Complete: 10/10 tasks. Logs, metrics, terminal, Prometheus/node-exporter/Loki, providers, alerts, UI and security tests are verified.
