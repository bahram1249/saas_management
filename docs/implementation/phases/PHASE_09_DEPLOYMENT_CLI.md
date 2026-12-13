# Phase 09 - Deployment Engine and Professional CLI

Status: COMPLETED

## Objective

Reliable versioned deployments with build logs and rollback, plus a real CLI.

## Dependencies

Phases 05/07/08 (routing for activation).

## Scope

Source upload, Dockerfile/managed runtime/image deploys, immutable artifacts, queue/concurrency, logs, progress, cancel, history, rollback, retention, build isolation, CLI login/link/deploy/logs/rollback/json.

## Architectural Considerations

Failed builds never replace active release; protected paths enforced server-side; stateful replacement rules; CLI uses API tokens only.

## Implementation Tasks

- [x] TASK-09-001 Deployment model/queue and concurrency control
- [x] TASK-09-002 Source upload with traversal and size validation
- [x] TASK-09-003 Isolated builder and artifact storage
- [x] TASK-09-004 Managed Node/NestJS/Next.js build pipeline
- [x] TASK-09-005 Dockerfile/image deployment
- [x] TASK-09-006 Start/health/switch/rollback
- [x] TASK-09-007 Build/runtime log capture and retention
- [x] TASK-09-008 Deployment UI and history
- [x] TASK-09-009 CLI deploy/link/logs/rollback
- [x] TASK-09-010 Failed-build and concurrent-deploy tests

Task progress: 10/10 completed.

## UI/UX Requirements

Deployment timeline, live logs, progress, rollback confirmation and retained versions.

## Security Requirements

Build isolation, no platform secrets, archive safety, artifact immutability, scoped tokens.

## Acceptance Criteria

- Scoped token + CLI deploy works.
- Node and Dockerfile builds supported.
- Progress/logs visible.
- Failed builds leave active release intact.
- Rollback works; unauthorized deploys rejected.

## Required Tests

Build/deploy E2E with real Docker; CLI integration; rollback.

## Verification Results

- Deployment queue implemented: source archive upload, deployment/version rows, `DEPLOY_RELEASE` operation, one-active-deployment guard, source download for the owning agent, build log storage, image/artifact record, and automatic `APPLY_CONFIG` after build.
- Source validation: gzip requirement, 8 MiB compressed / 64 MiB expanded / 2000-entry bounds, absolute/traversal path rejection.
- Real Dockerfile E2E on the Linux VM: uploaded a tar.gz with `Dockerfile` + `hello.txt`, agent streamed it to Docker build, produced `abarhost-deploy:BdySjKg540xartc9` (`sha256:842b…`), stored the build log, applied the image, and the service container is running with the built image.
- API tests: 50 pass, including deployment concurrency, source download, build result, APPLY_CONFIG transition and final SUCCEEDED state.
- Deployment UI: upload tar.gz, history, build-log dialog, active badge and rollback action; browser E2E queued v2 and observed SUCCEEDED with no console errors (`/tmp/abarhost-verify/32-*`, `33-*`).
- CLI: `link`, `deploy`, `deployments list/logs/rollback` implemented and verified against the live API; CLI deploy created v3 and rollback created v4 with the previous image.
- Failure/concurrency tests: duplicate active deployment rejected; failed build stores log/error and releases the slot; API suite now 51 tests.
- Isolated builder verified: the runtime agent builds on `hosting-builder` over the Lima-forwarded Docker API, exports the image and imports it into the runtime daemon. Build log records `[abarhost] image built on isolated builder and imported into runtime daemon`.
- Node pipeline verified: an archive with `package.json` and no Dockerfile was accepted (`buildStrategy: NODE`), a Dockerfile was generated and appended, `node:22-alpine` built the app on the builder, and the resulting container served `abarhost node ok` on port 3000.
- Health verification: the agent polls the configured HTTP health path through the container network and rejects restarting/exited containers. A crashing release failed with `CONTAINER_START_FAILED` after the 90s deadline; the API reverted the service image to the previous successful artifact and enqueued `APPLY_CONFIG` with `reason: HEALTH_CHECK_ROLLBACK`; the previous container returned to `RUNNING`.
- Build-log retention: the worker clears build logs older than `BUILD_LOG_RETENTION_DAYS` (default 30) while keeping deployment records; worker test covers the new cleanup table.
- API suite: 54 tests pass, including Node build-context generation, missing-manifest rejection and health-failure rollback.

## Known Issues

- The builder Docker API is exposed on the guest loopback and forwarded by Lima for development. Production must use mutual TLS or an SSH tunnel.
- Deployment source archives are stored on the API host under `.local/deployments`; built image artifacts are transferred builder→runtime and recorded in `DeploymentArtifact`.
- Build-log retention is time-based (30 days default); per-service log count limits are not enforced.
- Node base images must exist on the builder (offline cache or registry mirror). The local builder uses `node:22-alpine` from the configured mirror.
- Next.js standalone output is used when present; otherwise `npm start` is required.

## Completion Summary

Complete: 10/10 tasks. Source→build→health→apply→rollback, isolated builder, Node pipeline, UI, CLI, retention and failure matrices are verified.
