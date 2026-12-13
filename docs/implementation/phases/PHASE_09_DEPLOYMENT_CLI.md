# Phase 09 - Deployment Engine and Professional CLI

Status: IN_PROGRESS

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
- [ ] TASK-09-003 Isolated builder and artifact storage
- [ ] TASK-09-004 Managed Node/NestJS/Next.js build pipeline
- [x] TASK-09-005 Dockerfile/image deployment
- [ ] TASK-09-006 Start/health/switch/rollback
- [ ] TASK-09-007 Build/runtime log capture and retention
- [x] TASK-09-008 Deployment UI and history
- [x] TASK-09-009 CLI deploy/link/logs/rollback
- [x] TASK-09-010 Failed-build and concurrent-deploy tests

Task progress: 6/10 completed.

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
- Still not implemented: isolated builder VM wiring, Node/Nest/Next build pipeline, health checks, build-log retention.

## Known Issues

- Builds run on the runtime VM Docker daemon; the verified builder VM is not wired yet (TASK-09-003 partial).
- Artifacts are stored on the API host disk under `.local/deployments`, not object storage.
- Build logs are captured but retention/rotation is not scheduled.
- Rollback is verified; active health verification and deployment health checks remain.
- Builds still use the runtime VM Docker daemon, not the isolated builder VM.

## Completion Summary

Not complete: 3/10 tasks. Source→Dockerfile build→apply works end to end; builder isolation, Node pipeline, health/rollback, UI/CLI and failure matrices remain.
