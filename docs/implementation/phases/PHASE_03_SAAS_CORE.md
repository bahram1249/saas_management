# Phase 03 - SaaS Core and Customer Management

Status: COMPLETED

## Objective

Implement secure multi-tenant identity, workspaces, projects, environments, teams and API tokens.

## Dependencies

Phases 01–02.

## Scope

Registration/login/logout, password reset, workspaces and switching, membership roles, invitations, project/environment CRUD with safeguards, audit events, API tokens, profile/settings, customer portal pages, admin gate/overview, tenant isolation tests.

## Architectural Considerations

Opaque hashed sessions; Argon2id; workspace-scoped queries; last-owner invariant; invitation token hashes; tokens shown once; no platform-admin role leakage into workspaces; deletion safeguards.

## Implementation Tasks

- [x] TASK-03-001 Registration, login, logout, Argon2id and session cookies
- [x] TASK-03-002 Password reset with hashed single-use tokens
- [x] TASK-03-003 Personal workspace creation and workspace switching
- [x] TASK-03-004 Membership roles and last-owner safeguards
- [x] TASK-03-005 Invitations, preview, acceptance and revocation
- [x] TASK-03-006 Projects and environments with scoped uniqueness and deletion rules
- [x] TASK-03-007 Workspace-scoped API tokens with read/write scopes and revocation
- [x] TASK-03-008 Audit events and tenant-scoped audit feed
- [x] TASK-03-009 Backend authorization guards and object-level scoping
- [x] TASK-03-010 Customer portal auth/dashboard/project/team/token/settings pages
- [x] TASK-03-011 Admin authentication gate and overview
- [x] TASK-03-012 Tenant isolation, role, token and admin integration tests

Task progress: 12/12 completed.

## UI/UX Requirements

Complete Persian RTL customer flow from registration to project/team/token management; English locale; empty/error/permission states; browser verified.

## Security Requirements

Cross-tenant denial verified; CSRF origin checks; rate limiting; hashed secrets; last owner protected; API tokens workspace-scoped and scope-enforced; admin flag checked server-side.

## Acceptance Criteria

- Customers can register, create projects and manage environments.
- Multiple workspaces supported.
- Tenant A cannot access Tenant B resources.
- Permissions enforced in backend.
- Tenant isolation covered by integration tests.

## Required Tests

14 API integration tests (auth, CSRF, tenancy/roles, token scope/revocation, projects/env safeguards, audit, admin); Playwright journey checks; typecheck/build.

## Verification Results

- All API tests pass on isolated abarhost_test database.
- Browser: owner login, project create/rename/delete, env create/delete, invite/revoke, token create/revoke, settings, admin overview and denial all passed.
- Cross-tenant requests returned 404 and tests assert it for workspaces, projects and tokens.

## Known Issues

TOTP two-factor authentication deferred to Phase 16 (optional requirement AUTH-004). Email delivery provider not configured; invitation links are shown once to the admitting admin and password-reset dev tokens are exposed only outside production. Production email is required before public launch.

## Completion Summary

Phase 03 complete for the in-scope SaaS core. 2FA and production email delivery are tracked deferred items.
