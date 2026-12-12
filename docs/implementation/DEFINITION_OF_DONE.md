# Definition of Done

A task is complete only when every applicable condition is satisfied and recorded.

## Implementation

- [ ] Code implements the requirement across API/UI/agent/worker as applicable.
- [ ] Follows module boundaries, naming and conventions in AGENTS.md.
- [ ] Business rules and tenant authorization enforced server-side.
- [ ] Security requirements satisfied (secrets, CSRF, isolation, audit).
- [ ] Database migration included and applied; indexes/constraints reviewed.
- [ ] API contract and error codes documented; OpenAPI updated automatically.
- [ ] Frontend wired to the real API (no mock production data).
- [ ] Persian localization complete; English dictionary updated; technical values LTR.
- [ ] Loading, empty, error and permission-denied states implemented.
- [ ] Destructive actions confirmed and auditable.
- [ ] Background/long operations durable and observable.

## Verification

- [ ] Unit tests for business rules/authorization where applicable.
- [ ] Integration tests for tenant isolation and persistence.
- [ ] E2E/browser verification for UI phases (actual browser, screenshots when possible).
- [ ] Typecheck passes.
- [ ] Lint/format check passes.
- [ ] Build passes for affected apps.
- [ ] Relevant tests pass; failures investigated, not disabled.
- [ ] Actual behavior verified against the running stack where possible.

## Documentation

- [ ] Phase checklist updated with evidence.
- [ ] PROGRESS.md counts/status updated.
- [ ] CURRENT_PHASE.md and NEXT_ACTION.md updated.
- [ ] CHANGELOG.md updated for meaningful changes.
- [ ] Architecture/ADR updated if a decision changed.
- [ ] BLOCKERS.md updated for external dependencies.
- [ ] VERIFICATION_MATRIX.md updated with commands/results.

## Honesty

- [ ] No unverified feature is marked COMPLETED.
- [ ] Deferred/BLOCKED items state reason, dependencies and target phase.
- [ ] Known limitations documented.
- [ ] No production readiness claim without Phase 17 evidence.
