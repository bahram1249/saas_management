# MASTER IMPLEMENTATION PROMPT

## Multi-Tenant SaaS Container Hosting Platform

---

# 1. Your Role and Mission

You are acting as the principal software architect, senior backend engineer, senior frontend engineer, DevOps engineer, security engineer, database architect, and UI/UX designer responsible for building a complete production-grade SaaS container hosting platform.

Your mission is to design, implement, test, document, and progressively deliver the entire platform from initial architecture to production readiness.

Do not treat this assignment as a request to generate a proof of concept, a sample application, a static dashboard, or a collection of disconnected features.

Build a real, maintainable, secure, commercially usable product.

The platform should provide an experience inspired by Railway, Render, Coolify, Vercel, and modern managed hosting platforms, while providing its own centralized infrastructure management, customer management, shared services, subscription management, and billing capabilities.

The main product goal is:

> Allow customers to deploy, manage, monitor, update, and pay for complete applications and infrastructure services without requiring knowledge of Docker, Linux, reverse proxies, networking, or SSL certificates.

Advanced developers must also have access to professional deployment tools, custom Dockerfiles, CLI-based deployments, environment variables, logs, and controlled terminal access.

---

# 2. Mandatory Execution Strategy

You MUST implement this project incrementally, phase by phase.

Do not attempt to implement the entire system in a single unstructured operation.

Before writing application code:

1. Inspect the existing repository.
2. Identify existing technologies, conventions, packages, infrastructure, and implemented features.
3. Identify reusable code and existing architectural decisions.
4. Identify missing requirements and potential conflicts.
5. Establish the project documentation structure.
6. Create the complete implementation roadmap.
7. Break each phase into independently verifiable tasks.
8. Define dependencies and acceptance criteria.
9. Establish a persistent implementation progress tracker.
10. Begin implementation from the first incomplete phase.

If the repository is empty, initialize the proposed architecture.

If the repository already contains implementations, preserve working functionality and adapt the roadmap accordingly.

Do not rewrite functioning components unnecessarily.

Do not stop after generating documentation or a development plan. Documentation is the beginning of implementation, not the final deliverable.

## 2.1 Autonomous Development Rules

Continue automatically from one task to the next and from one completed phase to the next.

Do not ask for approval for ordinary technical decisions that are reversible and consistent with the requirements.

When a decision is required:

- Inspect existing conventions.
- Prefer the simplest maintainable solution.
- Evaluate security and operational consequences.
- Document significant architectural decisions.
- Continue implementation.

Request human intervention only when genuinely necessary, such as:

- Missing external credentials.
- Irreversible destructive operations.
- Real financial transactions.
- Access to production infrastructure.
- Major business requirement conflicts.
- Security-sensitive decisions that cannot be safely resolved through defaults.

When blocked by an external dependency, document the blocker and continue with other independent tasks.

Never claim that a task is complete if it has not been implemented and verified.

---

# 3. Persistent Markdown Documentation System

Create the following documentation structure before starting application implementation.

    /
    ├── AGENTS.md
    ├── README.md
    ├── docs/
    │   ├── product/
    │   │   ├── PRODUCT_VISION.md
    │   │   ├── REQUIREMENTS.md
    │   │   ├── FEATURE_CATALOG.md
    │   │   ├── USER_JOURNEYS.md
    │   │   └── BUSINESS_RULES.md
    │   │
    │   ├── architecture/
    │   │   ├── OVERVIEW.md
    │   │   ├── DATA_MODEL.md
    │   │   ├── MULTI_TENANCY.md
    │   │   ├── CONTROL_PLANE.md
    │   │   ├── SERVER_AGENT.md
    │   │   ├── DEPLOYMENT_ENGINE.md
    │   │   ├── NETWORKING.md
    │   │   ├── STORAGE.md
    │   │   ├── BILLING.md
    │   │   ├── SECURITY.md
    │   │   ├── THREAT_MODEL.md
    │   │   └── adr/
    │   │       └── README.md
    │   │
    │   ├── design/
    │   │   ├── DESIGN_SYSTEM.md
    │   │   ├── UI_UX_GUIDELINES.md
    │   │   ├── RTL_GUIDELINES.md
    │   │   ├── COMPONENT_LIBRARY.md
    │   │   └── PAGE_INVENTORY.md
    │   │
    │   ├── implementation/
    │   │   ├── ROADMAP.md
    │   │   ├── PROGRESS.md
    │   │   ├── CURRENT_PHASE.md
    │   │   ├── NEXT_ACTION.md
    │   │   ├── BLOCKERS.md
    │   │   ├── DEFINITION_OF_DONE.md
    │   │   ├── VERIFICATION_MATRIX.md
    │   │   └── phases/
    │   │       ├── PHASE_00_ARCHITECTURE.md
    │   │       ├── PHASE_01_DESIGN_SYSTEM.md
    │   │       ├── PHASE_02_PROJECT_FOUNDATION.md
    │   │       ├── PHASE_03_SAAS_CORE.md
    │   │       ├── PHASE_04_INFRASTRUCTURE.md
    │   │       ├── PHASE_05_CONTAINER_ENGINE.md
    │   │       ├── PHASE_06_MARKETPLACE.md
    │   │       ├── PHASE_07_STORAGE_CONFIGURATION.md
    │   │       ├── PHASE_08_NETWORKING_SSL.md
    │   │       ├── PHASE_09_DEPLOYMENT_CLI.md
    │   │       ├── PHASE_10_OBSERVABILITY.md
    │   │       ├── PHASE_11_BACKUP_RESTORE.md
    │   │       ├── PHASE_12_SHARED_SERVICES.md
    │   │       ├── PHASE_13_BILLING.md
    │   │       ├── PHASE_14_ADMIN_PLATFORM.md
    │   │       ├── PHASE_15_CUSTOMER_EXPERIENCE.md
    │   │       ├── PHASE_16_ADVANCED_FEATURES.md
    │   │       ├── PHASE_17_PRODUCTION_READINESS.md
    │   │       └── PHASE_18_FINAL_AUDIT.md
    │   │
    │   ├── api/
    │   │   ├── API_CONVENTIONS.md
    │   │   ├── AUTHENTICATION.md
    │   │   └── ERROR_CODES.md
    │   │
    │   ├── operations/
    │   │   ├── INSTALLATION.md
    │   │   ├── SERVER_SETUP.md
    │   │   ├── DEPLOYMENT.md
    │   │   ├── BACKUP_RECOVERY.md
    │   │   ├── INCIDENT_RESPONSE.md
    │   │   └── TROUBLESHOOTING.md
    │   │
    │   └── testing/
    │       ├── TEST_STRATEGY.md
    │       ├── SECURITY_TESTS.md
    │       └── ACCEPTANCE_TESTS.md
    │
    └── CHANGELOG.md

Keep documentation concise, actionable, accurate, and synchronized with the implementation.

Do not create unnecessarily verbose documents containing duplicated information.

Each document must have a clear responsibility.

Do not create empty placeholder documents and consider them completed.

## 3.1 AGENTS.md

The root AGENTS.md is the permanent operating manual for all future AI coding agents.

It must explain:

- Product purpose.
- Technology stack.
- Repository structure.
- Coding conventions.
- Architectural boundaries.
- Security requirements.
- Database conventions.
- UI/UX requirements.
- Localization requirements.
- Testing requirements.
- Documentation responsibilities.
- ADR management rules.
- Phase execution workflow.
- Definition of Done.
- How to resume interrupted development.

Every future coding session must begin by reading:

1. AGENTS.md
2. docs/implementation/ROADMAP.md
3. docs/implementation/PROGRESS.md
4. docs/implementation/CURRENT_PHASE.md
5. docs/implementation/NEXT_ACTION.md
6. Relevant phase documentation.
7. Relevant architecture documentation and ADRs.

The agent must inspect the actual repository before trusting the recorded progress.

If documentation conflicts with the implementation, investigate the discrepancy and correct it.

## 3.2 Architecture Decision Records

Create ADRs only for meaningful architectural decisions.

Examples:

- Why the platform uses a modular monolith.
- Why server agents communicate through an authenticated control plane.
- Why deployment artifacts are immutable.
- Why persistent storage is independent of containers.
- How tenant workloads are isolated.
- How domain routing is implemented.
- How billing is calculated.
- How shared database instances are managed.
- How secrets are stored.
- How deployment rollback works.

Use a concise ADR structure:

    # ADR-XXXX: Decision Title

    Status:
    Date:

    ## Context

    ## Decision

    ## Alternatives Considered

    ## Consequences

    ## Affected Components

Do not create an ADR for every minor implementation detail.

When an architectural decision changes, update or supersede the corresponding ADR.

## 3.3 Phase Document Format

Every phase document must contain:

    # Phase XX - Phase Name

    Status: NOT_STARTED

    ## Objective

    ## Dependencies

    ## Scope

    ## Architectural Considerations

    ## Implementation Tasks

    - [ ] TASK-XX-001
    - [ ] TASK-XX-002

    ## UI/UX Requirements

    ## Security Requirements

    ## Acceptance Criteria

    ## Required Tests

    ## Verification Results

    ## Known Issues

    ## Completion Summary

Valid task and phase statuses:

- NOT_STARTED
- IN_PROGRESS
- BLOCKED
- IN_REVIEW
- COMPLETED
- DEFERRED

A deferred requirement must include its reason, dependencies, and intended implementation phase.

## 3.4 Persistent Progress Management

Maintain a progress table containing:

| Phase    | Status      | Completed Tasks | Total Tasks | Verification |
| -------- | ----------- | --------------: | ----------: | ------------ |
| Phase 00 | IN_PROGRESS |               0 |          10 | Pending      |

Calculate progress from actual verified tasks.

Do not invent completion percentages.

At the end of every meaningful development operation, update:

- PROGRESS.md
- CURRENT_PHASE.md
- NEXT_ACTION.md
- Relevant phase documents.
- BLOCKERS.md, when necessary.
- CHANGELOG.md, when appropriate.

NEXT_ACTION.md must always identify the next concrete implementation action, including relevant files, dependencies, and required verification.

This system must allow a different AI coding agent with no previous conversation history to resume the project successfully.

---

# 4. Product Architecture

The platform consists of three major areas:

## 4.1 Customer Portal

Customers use the portal to manage:

- Workspaces.
- Projects.
- Environments.
- Applications.
- Databases.
- Containers.
- Persistent volumes.
- Domains.
- SSL certificates.
- Deployments.
- Environment variables.
- Logs.
- Terminal sessions.
- Backups.
- Resource usage.
- Subscriptions.
- Payments.
- Team permissions.
- API and CLI tokens.

## 4.2 Platform Administration Portal

Platform administrators manage:

- Customers.
- Infrastructure servers.
- Server agents.
- Resource capacity.
- Service templates.
- Shared managed services.
- Pricing plans.
- Subscription rules.
- Payments and invoices.
- Infrastructure costs.
- Revenue and profitability.
- Security incidents.
- Deployment operations.
- Platform configuration.

## 4.3 Infrastructure Control Plane

The control plane manages:

- Server registration.
- Agent authentication.
- Desired service state.
- Container provisioning.
- Workload scheduling.
- Deployment operations.
- Resource allocation.
- Network configuration.
- Persistent storage.
- Domain routing.
- SSL certificates.
- Monitoring.
- Backups.
- Infrastructure reconciliation.

The control plane must remain independent of individual customer workloads.

Failure of a customer application must not affect the control plane.

Running customer applications should continue operating during temporary control plane outages whenever technically possible.

---

# 5. Technology Stack

Use the following technology stack as the architectural baseline.

Validate compatibility, licensing, maintenance status, operating-system requirements, and security considerations before selecting exact versions.

Prefer supported stable versions and pin dependency versions.

| Component                          | Preferred Technology                                 |
| ---------------------------------- | ---------------------------------------------------- |
| Customer frontend                  | Next.js, TypeScript                                  |
| Administration frontend            | Next.js, TypeScript                                  |
| UI styling                         | Tailwind CSS                                         |
| UI primitives                      | shadcn/ui or equivalent accessible primitives        |
| Backend API                        | NestJS                                               |
| Platform database                  | PostgreSQL                                           |
| ORM                                | Prisma                                               |
| Background jobs                    | Redis and BullMQ                                     |
| Container runtime                  | Docker Engine                                        |
| Server agent                       | Go                                                   |
| CLI                                | Go                                                   |
| Reverse proxy                      | Traefik                                              |
| Managed DNS                        | PowerDNS                                             |
| Container registry                 | OCI-compatible registry                              |
| Object storage                     | S3-compatible storage                                |
| Infrastructure metrics             | Prometheus                                           |
| Container metrics                  | cAdvisor or an appropriate runtime metrics collector |
| Server metrics                     | Node Exporter                                        |
| Log aggregation                    | Loki                                                 |
| Telemetry collection               | Grafana Alloy                                        |
| Internal infrastructure dashboards | Grafana                                              |
| Web terminal                       | xterm.js and authenticated WebSocket                 |
| SSL automation                     | ACME and Let's Encrypt                               |
| Local infrastructure               | Docker Compose                                       |
| API documentation                  | OpenAPI                                              |

Use a modular monolith for the core backend.

Use independent workers and server agents where infrastructure responsibilities require them.

Do not introduce unnecessary microservices, Kafka, Kubernetes, service meshes, event sourcing, or distributed architecture patterns without a demonstrated requirement and a documented ADR.

The system must support multiple servers from its architectural foundation, even if the initial installation contains only one server.

## 5.1 Suggested Repository Structure

    /
    ├── apps/
    │   ├── api/
    │   ├── customer-web/
    │   ├── admin-web/
    │   ├── worker/
    │   ├── agent/
    │   └── cli/
    │
    ├── packages/
    │   ├── ui/
    │   ├── design-tokens/
    │   ├── contracts/
    │   ├── api-client/
    │   ├── localization/
    │   └── shared-config/
    │
    ├── infrastructure/
    │   ├── docker/
    │   ├── proxy/
    │   ├── monitoring/
    │   ├── registry/
    │   └── scripts/
    │
    ├── docs/
    ├── AGENTS.md
    └── README.md

Adapt this structure when an existing repository provides a better established convention.

Avoid unnecessary shared packages that create coupling without providing meaningful reuse.

---

# 6. UI/UX Is a First-Class Product Requirement

UI/UX quality is a mandatory acceptance criterion for every customer-facing phase.

The platform must not look like a generic Bootstrap administration panel or an unfinished AI-generated dashboard.

The design direction is:

- Modern Soft SaaS.
- Premium infrastructure management experience.
- Minimal, clean, calm, professional.
- Excellent visual hierarchy.
- Low cognitive load.
- Consistent spacing and typography.
- Refined interactions.
- Clear operational feedback.
- Responsive layouts.
- Accessible components.

Take visual inspiration from modern hosting products such as Railway, Vercel, Linear, and Render, without copying their branding or proprietary assets.

The product must have its own consistent visual identity.

## 6.1 Mandatory Persian and RTL Support

The default application language is Persian.

Default document configuration:

    lang="fa"
    dir="rtl"

Requirements:

- Complete RTL layouts.
- Persian typography using Vazirmatn or an appropriate Persian font.
- Persian UI labels.
- Persian validation messages.
- Persian notifications.
- Persian empty states.
- Persian error explanations.
- Jalali calendar presentation where appropriate.
- Persian number and currency formatting where appropriate.
- Correct mixed-direction text rendering.
- Correct direction of icons, breadcrumbs, menus, and steppers.
- Support for an English locale through the same localization architecture.

All technical values must remain readable in their original direction.

Examples:

- Domain names.
- IP addresses.
- File paths.
- Environment variable names.
- Source code.
- Docker image names.
- CLI commands.
- Terminal output.
- Build logs.
- Connection strings.
- Version numbers.

These components should use LTR presentation inside the RTL application.

Store timestamps in UTC and format them according to user preferences.

Do not store localized dates as database source values.

Do not hardcode user-facing text inside components or backend business logic.

Backend responses must use stable error codes and localization keys.

## 6.2 Design System

Create and document a shared design system before building feature pages.

Include:

- Color tokens.
- Typography scale.
- Spacing scale.
- Border radius.
- Shadows.
- Surface hierarchy.
- Light and dark themes.
- Semantic status colors.
- Buttons.
- Inputs.
- Selectors.
- Data tables.
- Cards.
- Tabs.
- Dialogs.
- Dropdown menus.
- Tooltips.
- Toast notifications.
- Empty states.
- Skeleton loaders.
- Progress indicators.
- Charts.
- Terminal components.
- Log viewers.
- Confirmation dialogs.
- Stepper dialogs.
- Status indicators.

Use semantic design tokens rather than hardcoded colors throughout application pages.

Avoid excessive gradients, oversized cards, excessive borders, decorative animations, and unnecessary visual clutter.

Use subtle animations only when they improve interaction clarity.

Meet WCAG AA accessibility requirements where applicable.

## 6.3 Customer Dashboard

The dashboard should communicate:

- Active projects.
- Active services.
- Services requiring attention.
- Current subscription costs.
- Upcoming payments.
- Resource usage.
- Remaining storage.
- Recent deployments.
- Recent notifications.
- Backup status.

Use compact, meaningful cards.

Do not display infrastructure information that is irrelevant to the customer.

## 6.4 Project Overview

Provide an elegant project workspace containing its services.

Example:

    Online Store Project
    ├── Next.js Frontend
    ├── NestJS Backend
    ├── SQL Server Database
    ├── Redis Cache
    └── MinIO Storage

Each service card should display:

- Service icon.
- Service name.
- Service category.
- Current status.
- Active version.
- CPU consumption.
- Memory consumption.
- Primary domain, if applicable.
- Latest deployment status.
- Relevant quick actions.

Provide a simplified service dependency visualization.

Do not build an unnecessarily complicated visual graph editor.

A clear card-based layout must remain available.

## 6.5 Service Details

Every service should have a consistent detail page.

Suggested tabs:

- Overview.
- Deployments.
- Environment variables.
- Domains.
- Networking.
- Storage.
- Backups.
- Metrics.
- Logs.
- Settings.

Show only tabs relevant to the selected service.

For example, a shared database allocation must not display container terminal or deployment controls.

The primary service header should contain the service identity, current health, active version, and relevant actions.

Use confirmation dialogs for destructive operations.

## 6.6 Service Creation Wizard

Service creation must use a polished, simple stepper.

Suggested flow:

1. Select service type.
2. Configure service.
3. Select resources.
4. Configure persistent storage and networking.
5. Review pricing and confirm.

Hide advanced options behind progressive disclosure.

Display required fields only when relevant.

Show the estimated recurring cost before confirmation.

A typical customer should be able to create a database or deploy a simple web application without reading infrastructure documentation.

## 6.7 UI Verification Rules

For every completed UI feature:

- Inspect it using a real browser.
- Capture representative screenshots when browser tooling is available.
- Test desktop, tablet, and mobile layouts.
- Test Persian RTL rendering.
- Test loading, success, empty, error, and permission-denied states.
- Test keyboard navigation.
- Test light and dark themes.
- Verify that controls are connected to real backend operations.
- Verify that destructive actions require appropriate confirmation.

Do not claim visual verification when browser tooling is unavailable.

Do not accept static UI screens as completed features.

---

# 7. Business Domain and Data Model

Use a simple, normalized, extensible relational data model.

Potential core domain concepts include:

- User.
- Workspace or Tenant.
- WorkspaceMembership.
- Project.
- Environment.
- Service.
- ServiceTemplate.
- ServiceTemplateVersion.
- InfrastructureServer.
- ServerAgent.
- Operation.
- Deployment.
- DeploymentArtifact.
- Volume.
- Domain.
- DomainRoute.
- Certificate.
- EnvironmentVariable.
- BackupPolicy.
- Backup.
- ManagedInstance.
- ManagedAllocation.
- ResourcePlan.
- Price.
- Subscription.
- Invoice.
- InvoiceItem.
- Payment.
- Wallet.
- WalletTransaction.
- UsageRecord.
- ApiToken.
- AuditEvent.
- Notification.

This is a conceptual inventory, not a mandatory instruction to create a separate table for every item.

Evaluate which concepts require independent persistence and which can be represented as configuration or value objects.

Do not create redundant entities, unnecessary abstraction layers, or duplicated state machines.

## 7.1 Domain Rules

- A customer may own or participate in multiple workspaces.
- A workspace may contain multiple projects.
- A project may contain multiple environments and services.
- Services may be dedicated container workloads or allocations within managed shared instances.
- Every infrastructure resource must have an explicit owner.
- Persistent volumes must have an independent lifecycle.
- Deployment artifacts must be immutable after successful creation.
- Domain routes must reference authorized destination services.
- Billing records must preserve historical price snapshots.
- Financial transactions must be auditable.
- Secrets must never be exposed through general-purpose API responses.

---

# 8. Multi-Tenancy and Security

Multi-tenancy must be implemented as a fundamental architectural requirement.

Do not rely only on frontend filtering.

Every customer-facing backend operation must validate tenant ownership and authorization.

Implement:

- Tenant-aware repositories and queries.
- Tenant-scoped uniqueness constraints where appropriate.
- Tenant-aware cache keys.
- Tenant-aware background jobs.
- Tenant-aware storage namespaces.
- Tenant-aware metrics.
- Tenant-aware log access.
- Tenant-aware deployment artifacts.
- Tenant-aware API tokens.
- Tenant-aware notifications.
- Explicit authorization checks for infrastructure operations.

Cross-tenant access must be denied by default.

## 8.1 Workload Isolation

Treat customer-provided source code, Dockerfiles, and images as untrusted.

Mandatory protections include:

- No privileged customer containers.
- No customer access to the Docker socket.
- No unrestricted host filesystem mounts.
- No host PID or IPC namespace access.
- No unrestricted host networking.
- Restricted Linux capabilities.
- Appropriate seccomp and AppArmor policies.
- CPU, memory, process, storage, and network limits.
- Non-root execution where compatible.
- Restricted build environments.
- Protection against archive extraction and path traversal attacks.
- Image vulnerability scanning.
- Controlled outbound network access.
- Protection of internal infrastructure endpoints.
- Prevention of unauthorized resource access.

Standard Docker isolation must not be considered sufficient for arbitrary hostile multi-tenant workloads.

Evaluate stronger isolation mechanisms such as:

- Dedicated worker virtual machines.
- gVisor.
- Kata Containers.
- MicroVM-based execution.

Select an appropriate security model according to workload compatibility and infrastructure capabilities.

Do not enable unrestricted public customer onboarding for arbitrary executable workloads until the isolation model passes security verification.

## 8.2 Secret Management

Encrypt sensitive configuration at rest.

Include:

- Database credentials.
- Registry credentials.
- API tokens.
- Deployment credentials.
- SSL private keys.
- Agent credentials.
- Environment secrets.
- Object storage credentials.

Use TLS for network communications.

Never commit real secrets to the repository.

Never expose sensitive values in logs, monitoring labels, audit records, error messages, or ordinary API responses.

Implement secret rotation and revocation where applicable.

## 8.3 Server Agent Security

The server agent must communicate with the control plane using authenticated, encrypted communication.

Prefer outbound agent connections so that unrestricted public management ports are unnecessary.

Use:

- One-time enrollment tokens.
- Per-agent identities.
- Credential rotation.
- Explicit command authorization.
- Operation identifiers.
- Replay protection.
- Idempotency.
- Structured operation results.
- Agent heartbeat.
- Version compatibility checks.
- Audit trails.

The server agent must not provide a generic remote shell execution API.

Expose only explicitly implemented and authorized infrastructure operations.

---

# 9. Implementation Roadmap

The following phases are mandatory.

The agent may refine individual tasks and dependency ordering during Phase 00, but must preserve the product requirements and document any scope changes.

Security, tenant isolation, UI quality, testing, billing entitlement checks, and documentation are cross-cutting responsibilities, not features that may be postponed until the final phase.

---

# PHASE 00 — Architecture, Analysis, and Planning

## Objective

Establish the product scope, technical foundation, implementation roadmap, and persistent development workflow.

## Tasks

- Inspect the repository.
- Create the complete Markdown documentation structure.
- Create AGENTS.md.
- Create the product requirements inventory.
- Assign stable requirement identifiers.
- Define customer and administrator journeys.
- Define architecture boundaries.
- Design the initial database schema.
- Define tenant isolation.
- Design the control plane and agent communication.
- Define the infrastructure operation model.
- Define the deployment lifecycle.
- Define persistent storage lifecycle.
- Define billing and entitlement boundaries.
- Create the threat model.
- Evaluate technology compatibility and licenses.
- Create initial ADRs.
- Define phase dependencies.
- Define acceptance tests.
- Establish the progress tracking workflow.

## Acceptance Criteria

- Every major requirement has a documented implementation phase.
- All architectural boundaries are understandable.
- Security risks are identified.
- The documentation allows another agent to begin implementation without conversation history.
- No unresolved critical architectural contradiction is ignored.

After completion, immediately proceed to Phase 01.

---

# PHASE 01 — Design System and UI/UX Foundation

## Objective

Create the complete visual foundation of the platform.

## Tasks

- Configure Persian and English localization.
- Configure RTL and LTR support.
- Implement typography.
- Implement design tokens.
- Implement light and dark themes.
- Build customer portal layout.
- Build administration portal layout.
- Design responsive navigation.
- Implement shared UI components.
- Implement stepper dialogs.
- Implement data tables.
- Implement service cards.
- Implement status indicators.
- Implement chart components.
- Implement log and terminal presentation components.
- Implement empty, loading, and error states.
- Design initial page layouts.

Create a temporary component showcase for visual testing.

Mock data is permitted only for design development and must be clearly separated from production features.

## Acceptance Criteria

- Consistent premium design.
- Complete Persian RTL compatibility.
- Responsive desktop and mobile layouts.
- Accessible reusable components.
- No duplicated visual patterns.
- No production dependence on temporary mock data.

---

# PHASE 02 — Project Foundation

## Objective

Create a working development environment and application foundation.

## Tasks

- Initialize or normalize the monorepo.
- Configure Next.js applications.
- Configure NestJS.
- Configure PostgreSQL.
- Configure ORM migrations.
- Configure database seed scripts.
- Configure Redis and background jobs.
- Initialize Go agent and CLI projects.
- Establish shared API contracts.
- Configure OpenAPI.
- Configure structured application logging.
- Configure environment validation.
- Configure linting and formatting.
- Configure automated testing.
- Configure local Docker Compose infrastructure.
- Configure CI validation.
- Configure health endpoints.

## Acceptance Criteria

- A clean installation works using documented commands.
- All application components build successfully.
- Database migrations work on an empty database.
- Required local infrastructure starts successfully.
- Automated checks run consistently.
- No real credentials are embedded in source code.

---

# PHASE 03 — SaaS Core and Customer Management

## Objective

Implement the multi-tenant business foundation.

## Tasks

- User registration.
- Authentication.
- Secure session management.
- Password recovery.
- Optional OTP and two-factor authentication.
- Workspace creation.
- Workspace switching.
- Project management.
- Environment management.
- Team invitations.
- Role-based access control.
- Service-level authorization.
- Audit events.
- Customer profiles.
- API token management.
- Initial resource entitlement contracts.

Suggested customer roles:

- Owner.
- Administrator.
- Developer.
- Viewer.

Do not expose platform administrator privileges through workspace roles.

## Acceptance Criteria

- Customers can register and create projects.
- Multiple workspaces are supported.
- Tenant A cannot access Tenant B resources.
- Permission checks are enforced at backend level.
- Tenant isolation is covered by integration tests.

---

# PHASE 04 — Infrastructure Management and Server Agent

## Objective

Build a reliable multi-server infrastructure foundation.

## Tasks

- Infrastructure server management.
- Agent installation and enrollment.
- Agent identity management.
- Secure control plane communication.
- Heartbeats.
- Server availability detection.
- CPU and RAM discovery.
- Disk capacity discovery.
- CPU architecture discovery.
- Operating system compatibility checks.
- Server labels.
- Server groups.
- Maintenance mode.
- Manual placement.
- Capacity-aware automatic placement.
- Resource reservation.
- Agent operation execution.
- Operation progress reporting.
- Retry policies.
- Timeout handling.
- Persistent operation tracking.
- Desired-state reconciliation.
- Agent reconnection recovery.

Support infrastructure roles such as:

- Application server.
- Database server.
- Build server.
- Backup server.
- Dedicated customer server.

Do not require Kubernetes for the initial architecture.

## Acceptance Criteria

- Multiple servers can register securely.
- Server capabilities are reported correctly.
- Operations are tracked independently from HTTP requests.
- Replayed operations do not create duplicate infrastructure resources.
- Disconnected servers are excluded from new workload scheduling.
- Existing workloads survive temporary control plane outages.

---

# PHASE 05 — Container Lifecycle Engine

## Objective

Implement real container provisioning and lifecycle management.

## Tasks

- Container creation.
- Start.
- Stop.
- Restart.
- Recreate.
- Redeploy.
- Safe deletion.
- Docker image pulling.
- Public registry support.
- Private registry support.
- Image digest tracking.
- CPU limits.
- RAM limits.
- Process limits.
- Restart policies.
- Health checks.
- Crash loop detection.
- OOM detection.
- Internal port configuration.
- Safe command configuration.
- Infrastructure resource cleanup.
- Container status reconciliation.
- Workload isolation enforcement.

Use a small service runtime state model.

Suggested states:

- Provisioning.
- Running.
- Stopped.
- Unhealthy.
- Failed.
- Suspended.

Keep deployment status, subscription status, and runtime status separate when they represent genuinely different lifecycles.

Do not create multiple redundant state machines.

## Acceptance Criteria

- Real containers are created and controlled through the agent.
- Customers cannot control another tenant's containers.
- Resource limits are actually enforced.
- Failed operations return actionable errors.
- Agent reconnection reconciles actual container state.
- Unsafe container configurations are rejected.

---

# PHASE 06 — Service Marketplace and Runtime Management

## Objective

Allow customers to launch managed service templates without writing Docker configuration.

## Service Categories

- Databases.
- Backend applications.
- Frontend applications.
- Runtimes.
- Cache.
- Object storage.
- Message brokers.
- Search engines.
- Web servers.
- Automation.
- Custom services.

## Mandatory Initial Templates

- SQL Server.
- PostgreSQL.
- Redis.
- MinIO or an approved compatible distribution.
- Node.js.
- NestJS.
- Next.js.
- Custom Docker image.
- Custom Dockerfile.

Additional templates may include:

- MySQL.
- MongoDB.
- ASP.NET Core.
- Python.
- Laravel.
- RabbitMQ.
- Nginx.
- Meilisearch.
- n8n.

Validate licensing and commercial redistribution requirements before publishing templates.

In particular, SQL Server must use an appropriately licensed edition for production usage.

## Template Capabilities

Administrators must be able to configure:

- Category.
- Name.
- Description.
- Icon.
- Supported versions.
- Docker image.
- Image digest or version.
- Default ports.
- Default resources.
- Minimum resources.
- Environment variable schema.
- Secret fields.
- Persistent volume definitions.
- Health check.
- Startup configuration.
- Backup strategy.
- Supported CPU architectures.
- Pricing rules.
- Template availability.

Use versioned, validated template definitions.

Do not execute arbitrary administrator-supplied scripts without appropriate trust controls.

## Node.js Applications

Support:

- Configurable Node.js versions.
- npm.
- pnpm.
- yarn.
- Lockfile detection.
- Install command.
- Build command.
- Start command.
- Root directory.
- Monorepo projects.
- Build cache.
- Runtime port.
- Health checks.
- Background workers.
- Scheduled jobs.

Separate build-time resources and runtime resources.

Support Next.js SSR workloads and static application deployment when appropriate.

## Acceptance Criteria

- Customers can create initial supported services.
- Templates generate correct configuration.
- Service credentials are generated securely.
- Supported versions are configurable.
- Node.js version selection affects the actual build and runtime environment.
- Administrators can add supported templates without rewriting the container engine.

---

# PHASE 07 — Persistent Storage, Files, and Configuration

## Objective

Make service data and protected configuration independent of deployment and container lifecycle.

## Persistent Storage Tasks

- Create named persistent volumes.
- Attach multiple volumes to a service.
- Configure mount paths.
- Track ownership.
- Support read-only mounts.
- Support read-write mounts.
- Enforce storage capacity using an appropriate storage mechanism.
- Monitor used and remaining capacity.
- Support capacity expansion.
- Detect unused volumes.
- Preserve volumes across container recreation.
- Prevent accidental deletion.
- Support volume migration through a documented safe procedure.

Docker named volumes alone must not be treated as an enforced storage quota mechanism.

Implement or integrate actual storage quota enforcement.

## Protected Files

Support:

- Deployment ignore rules.
- .hostingignore files.
- Protected paths.
- Persistent upload directories.
- Persistent configuration files.
- Controlled file browsing.
- Authorized upload and download.
- Controlled configuration editing.

Examples of protected paths:

    .env
    .env.production
    uploads/
    storage/
    data/
    backups/

Protected paths must not be modified, deleted, or replaced by normal deployment operations.

Enforce protection on the server, not only inside the CLI.

Do not rely solely on ignore patterns.

Separate:

1. Immutable deployment artifacts.
2. Persistent runtime data.
3. Platform-managed configuration.

Validate paths against traversal, symlink escape, and unsafe archive extraction.

## Environment Variables

Implement:

- Project-level variables.
- Environment-level variables.
- Service-level variables.
- Protected variables.
- Secret variables.
- .env import.
- Bulk editing.
- Secret masking.
- Configuration revision tracking.
- Pending configuration changes.
- Apply and restart action.
- Service reference variables.
- Generated connection strings.

Changing environment variables must trigger the necessary controlled container recreation when required.

The UI must present this as a simple Apply Changes operation.

## Acceptance Criteria

- Persistent files survive container replacement.
- Protected files cannot be overwritten by deployments.
- Storage limits are verified.
- Environment changes are applied to actual running workloads.
- Secrets remain protected.
- Volume deletion requires explicit authorization and confirmation.

---

# PHASE 08 — Networking, Domains, DNS, and SSL

## Objective

Provide automatic secure connectivity for customer services.

## Private Networking

- Create isolated project or environment networks.
- Provide internal service DNS names.
- Support private service communication.
- Prevent cross-tenant network access.
- Protect control plane and agent networks.
- Avoid exposing database ports publicly by default.

## Domain Management

Customers must be able to:

- Register custom domains.
- Verify domain ownership.
- Add subdomains.
- Assign domains to services.
- Assign multiple domains to one service.
- Configure redirects.
- View DNS configuration instructions.
- Validate DNS propagation.
- Remove domain mappings safely.

Example:

    example.com          -> Next.js frontend
    api.example.com      -> NestJS backend
    storage.example.com  -> MinIO
    admin.example.com    -> Admin application

Each fully qualified domain name must have a controlled, unique route ownership model.

Verify ownership before activating custom routes.

Prevent domain takeover through abandoned or stale mappings.

## Platform Subdomains

Automatically provide platform-owned subdomains for eligible web services.

Example:

    backend-unique-id.hosting-platform.example

Use configurable base domains.

Support multiple platform base domains when required.

Avoid predictable identifiers that unnecessarily expose customer information.

## Reverse Proxy

Integrate Traefik or the approved reverse proxy.

Support:

- HTTP.
- HTTPS.
- WebSocket.
- Internal port mapping.
- Automatic route creation.
- Automatic route removal.
- Health-aware routing.
- Controlled TCP exposure where required.
- IP allowlists.
- Request size limits.
- Safe proxy configuration updates.

## SSL Management

Implement:

- Automatic Let's Encrypt issuance.
- Automatic renewal.
- Certificate expiration tracking.
- Retry policies.
- ACME rate-limit handling.
- Wildcard certificate support.
- DNS-01 challenge support.
- HTTP-01 challenge support.
- Customer-provided certificates.
- Private key upload.
- Certificate chain validation.
- Hostname validation.
- Certificate/key matching.
- Encrypted certificate storage.
- HTTP-to-HTTPS redirects.
- Safe certificate replacement.
- Expiration notifications.

The system must preserve existing valid certificates during temporary external connectivity problems.

Allow customers or administrators to install externally purchased certificates.

## Acceptance Criteria

- Platform subdomains route correctly.
- Verified custom domains route to the intended service.
- Multiple subdomains can target different services.
- Automatic certificate issuance works in an appropriate test environment.
- Custom certificates are validated and applied.
- Unauthorized domain claims are rejected.
- Private services remain inaccessible from public networks by default.

---

# PHASE 09 — Deployment Engine and Professional CLI

## Objective

Provide reliable version-based application deployments.

## Deployment Engine

Implement:

- Source upload.
- Build context validation.
- Dockerfile deployment.
- Managed runtime deployment.
- Docker image deployment.
- Build artifact storage.
- Immutable deployment artifacts.
- Version identification.
- Content hashing.
- Incremental file transfer.
- Compressed uploads.
- Resumable uploads.
- Deployment queue.
- Per-service deployment concurrency control.
- Build logs.
- Runtime startup logs.
- Progress tracking.
- Health checks.
- Deployment cancellation.
- Release history.
- Rollback.
- Failed deployment recovery.
- Artifact retention.
- Cleanup of abandoned builds.

Do not grant customers direct access to Docker or SSH.

Build environments must be isolated from runtime workloads and platform secrets.

## Deployment Lifecycle

Suggested deployment states:

- Queued.
- Uploading.
- Building.
- Starting.
- Verifying.
- Succeeded.
- Failed.
- Cancelled.

Keep the previous working application available during builds whenever possible.

For stateful services, explicitly document safe replacement behavior.

Do not run two incompatible instances against the same writable data volume.

## CLI Requirements

Develop a professional CLI using Go.

The CLI communicates exclusively through authenticated platform APIs.

Example commands:

    hosting login
    hosting logout
    hosting whoami

    hosting projects list
    hosting services list

    hosting link --project my-project --service backend

    hosting deploy --version 1.4.0
    hosting deploy --dockerfile ./Dockerfile

    hosting deployments list
    hosting deployment status

    hosting logs --follow

    hosting service restart

    hosting rollback --version 1.3.9

    hosting config show

Implement:

- API endpoint configuration.
- Multiple platform profiles.
- Secure token storage.
- Project and service linking.
- Scoped deployment tokens.
- Token expiration.
- Token revocation.
- Non-interactive CI usage.
- Human-readable output.
- JSON output where appropriate.
- Exit codes.
- Progress indicators.
- Help documentation.
- Cross-platform builds for supported operating systems.

The CLI must not require SSH credentials, Docker credentials, or direct database access.

## Protected Deployment Configuration

The CLI should honor local ignore files.

However, the backend and deployment engine must independently enforce protected configuration and persistent path policies.

A deployment must not silently overwrite production secrets or persistent customer data.

## Acceptance Criteria

- A customer can create a scoped token.
- The CLI can authenticate and select an authorized service.
- Source code can be deployed successfully.
- Node.js and Dockerfile builds are supported.
- Deployment progress and logs are visible.
- Failed builds do not replace the active release.
- Rollback restores a retained valid application artifact.
- Unauthorized deployment attempts are rejected.

---

# PHASE 10 — Logs, Terminal, Monitoring, and Notifications

## Objective

Provide transparent and understandable service observability.

## Logs

Implement:

- Live application logs.
- Build logs.
- Deployment logs.
- Time-range selection.
- Search.
- Filtering.
- Log download.
- Retention policies.
- Log rotation.
- Storage limits.
- Secret redaction for platform-controlled output.
- Tenant-scoped access.

Do not promise that arbitrary customer application output can always be automatically sanitized.

## Web Terminal

Implement:

- Browser-based terminal.
- Authenticated WebSocket sessions.
- Authorized container shell access.
- Session expiration.
- Idle timeout.
- Session revocation.
- Terminal resize.
- Connection status.
- Audit metadata.
- Service-specific terminal availability.

Terminal access must never expose the host operating system, agent management interface, Docker socket, or another customer workload.

Shared managed service allocations must not expose the shared instance shell.

## Resource Monitoring

Implement:

- CPU usage.
- RAM usage.
- Disk usage.
- Network ingress.
- Network egress.
- Restart count.
- Service uptime.
- Health status.
- OOM events.
- Historical metrics.
- Resource quota comparisons.
- Project-level usage.
- Infrastructure server monitoring.

Integrate infrastructure monitoring through Prometheus, Grafana Alloy, Loki, and suitable metric collectors.

Expose customer-specific metrics through authorized platform APIs.

Do not expose unrestricted Grafana, Prometheus, or Loki access to customers.

## Notifications

Implement notifications for:

- Deployment completion.
- Deployment failure.
- Unhealthy services.
- Resource exhaustion.
- Storage capacity warnings.
- Backup failure.
- SSL expiration.
- Upcoming subscription renewal.
- Insufficient wallet balance.
- Infrastructure maintenance.

Support in-app notifications initially.

Add email, SMS, and webhook delivery through configurable providers.

Include deduplication and rate limiting.

## Acceptance Criteria

- Logs and metrics originate from real workloads.
- Customers can access only their own observability data.
- Browser terminal sessions are authorized.
- Expired sessions are disconnected.
- Monitoring storage and resource usage are bounded.
- Alerts are generated from verified conditions.

---

# PHASE 11 — Backup and Restore

## Objective

Implement reliable customer data protection.

## Tasks

- Daily scheduled backups.
- Configurable backup time.
- Configurable retained backup count.
- Retention policies.
- Manual backups.
- Backup progress.
- Backup size tracking.
- Backup status tracking.
- Backup downloading.
- Backup restoration.
- Restore into a new service.
- Backup encryption.
- Backup compression.
- Integrity validation.
- Independent backup storage.
- Automatic retention cleanup.
- Failure notifications.
- Backup capacity management.
- Backup cost calculation.
- Platform configuration backups.

## Service-Specific Backup Strategies

Implement native or consistent backup methods:

| Service        | Strategy                             |
| -------------- | ------------------------------------ |
| SQL Server     | Native database backup               |
| PostgreSQL     | Supported logical or physical backup |
| Redis          | Consistent RDB/AOF-aware backup      |
| Object storage | Object and configuration backup      |
| Applications   | Persistent volume backup             |

Do not treat copying live database files as a reliable universal backup strategy.

Define recovery point objectives and recovery time objectives appropriate to each backup plan.

A successful backup must be validated through integrity checks and representative restoration tests.

## Acceptance Criteria

- Scheduled backups execute automatically.
- Customers can configure retention.
- Backups are stored outside the original workload failure domain where required.
- Restore operations recover verified data.
- Cross-tenant backup access is denied.
- Backup operations do not silently exhaust infrastructure storage.

---

# PHASE 12 — Shared Managed Services

## Objective

Allow the platform to operate shared infrastructure instances and sell isolated allocations to customers.

Support two fundamental service ownership models:

1. Dedicated customer service.
2. Shared managed service allocation.

A managed shared instance is owned and operated by the platform.

Customers receive controlled allocations, not administrative access to the underlying instance.

## Shared SQL Server

Administrators must be able to:

- Create a managed SQL Server instance.
- Configure instance CPU and RAM.
- Configure instance capacity.
- Configure licensing information.
- Assign customers to the instance.
- Provision independent customer databases.
- Create isolated database credentials.
- Configure supported quotas.
- Track available capacity.
- Monitor instance health.
- Manage customer allocations.
- Define per-customer pricing.
- Suspend individual allocations.
- Back up individual databases.
- Restore individual databases.
- Migrate allocations to dedicated services.

Do not expose the sa account or instance-level administration to customers.

Do not falsely represent per-database CPU or RAM limits as equivalent to dedicated container limits.

## Shared Object Storage

Support:

- Independent customer buckets.
- Independent credentials.
- Restricted bucket policies.
- Storage quotas.
- Usage monitoring.
- Backup policies.
- Per-customer pricing.
- Allocation suspension.

Do not assume that Redis logical database numbers alone provide adequate tenant security.

Only offer shared implementations when the underlying isolation mechanism has been validated.

## Shared Cost Allocation

Administrators must be able to enter:

- Infrastructure monthly cost.
- License cost.
- Storage cost.
- Backup cost.
- Operational cost.
- Desired markup.
- Customer allocation weights.
- Customer-specific prices.

Support internal cost allocation strategies:

- Equal allocation.
- Fixed allocation.
- Weighted allocation.
- Reserved-capacity allocation.

Customer subscription prices must remain predictable.

Changing the number of customers must not silently change existing customer prices.

## Acceptance Criteria

- Multiple customers can use a managed instance securely.
- Each customer has isolated credentials and data access.
- Administrators can see capacity and profitability.
- Individual allocations can be suspended safely.
- Backup and restore work at allocation level.
- Customer pricing is independent from dynamic internal cost allocation unless an explicit pricing agreement states otherwise.

---

# PHASE 13 — Billing, Subscriptions, and Payments

## Objective

Create a complete commercial SaaS billing system.

## Resource Plans

Administrators can configure:

- vCPU.
- RAM.
- Persistent storage.
- Backup storage.
- Traffic allowance.
- Project limits.
- Service limits.
- Domain limits.
- Team member limits.
- Build resource limits.
- Deployment retention.
- Log retention.

Use real entitlement checks and capacity reservations before infrastructure provisioning.

Resource limits must not exist only as descriptive database fields.

## Pricing

Support:

- Monthly subscriptions.
- Annual subscriptions.
- Dedicated service pricing.
- Shared service pricing.
- CPU and RAM allocation pricing.
- Storage pricing.
- Backup pricing.
- Additional resource purchases.
- Additional traffic pricing.
- Custom customer plans.
- Promotional discounts.
- Trial periods.
- Promotional credits.

The initial commercial billing model must prioritize predictable allocated-resource pricing.

Actual usage-based billing is an advanced feature and must be implemented only after metering accuracy has been verified.

## Financial Features

Implement:

- Customer wallet.
- Wallet balance.
- Immutable financial transaction history.
- Invoice generation.
- Invoice line items.
- Historical price snapshots.
- Payment records.
- Payment gateway abstraction.
- Manual payment recording with authorization.
- Payment verification.
- Idempotent payment callbacks.
- Automatic subscription renewal.
- Manual renewal.
- Insufficient balance handling.
- Upgrade and downgrade calculations.
- Cancellation rules.
- Refund and credit adjustments.
- Financial audit records.
- Administrator revenue reports.

Use integer minor units or appropriate exact decimal representations.

Never use floating-point arithmetic for authoritative financial calculations.

For Iranian pricing, explicitly distinguish IRR from toman in storage, calculation, presentation, and payment gateway integration.

## Subscription Lifecycle

Clearly distinguish:

- Active subscription.
- Expired subscription.
- Grace period.
- Financial suspension.
- Cancellation.

Do not delete customer volumes immediately when a subscription expires.

Implement configurable grace periods and data retention policies.

A manually stopped service may still incur reserved resource or storage costs according to its subscription agreement.

## Acceptance Criteria

- Administrators can define prices and plans.
- Customers can view estimated costs before purchasing.
- Successful payments activate or renew subscriptions exactly once.
- Duplicate callbacks cannot duplicate wallet credits.
- Subscription restrictions affect real infrastructure actions.
- Financial suspension preserves data according to policy.
- Billing and payment calculations pass automated tests.

---

# PHASE 14 — Platform Administration

## Objective

Provide complete operational and commercial administration.

Implement administrator screens for:

- Overview dashboard.
- Customer management.
- Workspace management.
- Project management.
- Infrastructure servers.
- Server agents.
- Workload placement.
- Resource capacity.
- Service templates.
- Shared managed instances.
- Customer allocations.
- Resource plans.
- Pricing.
- Subscriptions.
- Wallet transactions.
- Payments.
- Invoices.
- Domain management.
- Certificate management.
- Backup management.
- Deployment operations.
- Failed infrastructure operations.
- Notification management.
- Security events.
- Audit history.
- Platform settings.
- Maintenance configuration.
- Revenue reports.
- Infrastructure cost reports.
- Profitability reports.

Provide appropriate administrator roles and permissions.

Sensitive support actions must require authorization and leave audit records.

Do not introduce unrestricted or silent customer impersonation.

## Acceptance Criteria

- Administrators can operate the platform without directly editing its database.
- Capacity and resource allocation are visible.
- Financial records are auditable.
- Infrastructure operations can be inspected.
- Sensitive administrative actions are authorized and recorded.

---

# PHASE 15 — Customer Experience and Product Refinement

## Objective

Transform the functioning platform into a polished commercial product.

## Tasks

- Complete onboarding.
- Simplify service creation.
- Improve project navigation.
- Improve dashboard information hierarchy.
- Implement contextual help.
- Implement copyable connection strings.
- Implement setup instructions.
- Implement guided domain configuration.
- Implement deployment history UX.
- Implement clear error recovery actions.
- Implement meaningful notification presentation.
- Improve mobile layouts.
- Verify Persian translations.
- Review mixed RTL/LTR presentation.
- Remove unnecessary navigation items.
- Remove redundant configuration fields.
- Improve accessibility.
- Improve perceived performance.
- Eliminate unfinished pages.

## Project Templates

Allow customers to create complete application stacks.

Example:

    Next.js
    NestJS
    SQL Server
    Redis
    MinIO

The platform should automatically create:

- Required services.
- Private networking.
- Persistent volumes.
- Generated credentials.
- Connection references.
- Default health checks.
- Estimated subscription costs.

Provisioning must be tracked as a recoverable operation.

Partial failures must produce understandable recovery actions and must not silently leave orphaned resources.

## Acceptance Criteria

- Customer journeys work from registration to deployment.
- Typical operations require minimal technical knowledge.
- No major UI inconsistencies remain.
- The product has a coherent visual identity.
- All displayed information reflects real backend state.

---

# PHASE 16 — Advanced Platform Capabilities

## Objective

Implement additional commercial and infrastructure capabilities after the core platform is stable.

## Tasks

### Managed DNS

- Integrate PowerDNS or the approved authoritative DNS system.
- Manage DNS zones.
- Manage A, AAAA, CNAME, TXT, MX, CAA, and relevant record types.
- Manage nameserver configuration.
- Validate zone ownership.
- Integrate DNS-01 certificate challenges.

### Git Integration

- Connect supported Git providers.
- Configure repositories and branches.
- Store scoped credentials securely.
- Validate webhooks.
- Trigger authorized deployments.
- Support automatic deployment policies.

### Controlled Docker Compose

- Validate Compose definitions.
- Support an approved subset of features.
- Provision multi-service applications.
- Reject privileged workloads and unsafe host access.
- Enforce resource and network policies.

### Blue/Green Deployment

- Support compatible stateless services.
- Start candidate instances.
- Validate health.
- Switch traffic safely.
- Retain rollback artifacts.
- Account for temporary additional resource capacity.

### Platform Support

- Customer support tickets.
- Public status page.
- Incident communication.
- Maintenance notices.
- Customer documentation.

### Infrastructure Optimization

- Image registry mirrors.
- Build cache optimization.
- Automated artifact cleanup.
- Bandwidth management.
- Traffic metering.
- Storage optimization.

### Usage-Based Billing

- Collect authoritative usage records.
- Implement aggregation windows.
- Handle missing and duplicate samples.
- Verify metering accuracy.
- Reconcile usage and invoices.
- Support customer spending limits.

### Advanced Scaling and Availability

- Vertical scaling.
- Horizontal scaling for compatible services.
- Capacity-aware scheduling.
- Server evacuation.
- Controlled workload migration.
- High availability.
- Replicated storage where appropriate.
- Autoscaling policies.
- Disaster recovery automation.

Do not introduce advanced infrastructure systems without proving that they are necessary, operationally supportable, and compatible with the platform's security model.

Any feature that cannot be safely implemented must remain explicitly BLOCKED or DEFERRED, with its justification recorded.

## Acceptance Criteria

- Advanced features do not destabilize existing functionality.
- Existing customer data and configurations are preserved.
- Security boundaries remain enforced.
- New operations have tests and documentation.
- Advanced billing is not enabled until its measurements are verified.

---

# PHASE 17 — Production Readiness

## Objective

Prepare the complete platform for secure, maintainable production operation.

## Infrastructure Verification

- Verify clean server installation.
- Verify agent enrollment.
- Verify firewall requirements.
- Verify reverse proxy configuration.
- Verify registry connectivity.
- Verify DNS configuration.
- Verify certificate management.
- Verify resource limits.
- Verify monitoring.
- Verify backup storage.
- Verify disaster recovery.
- Verify infrastructure capacity.

## Security Verification

- Cross-tenant access tests.
- Role escalation tests.
- API token scope tests.
- Agent impersonation tests.
- Replay protection tests.
- Container isolation tests.
- Host filesystem access tests.
- Unsafe Dockerfile handling tests.
- Unsafe Compose configuration tests.
- Network isolation tests.
- SSRF protection tests.
- Archive traversal tests.
- Secret exposure tests.
- Terminal authorization tests.
- Domain takeover prevention tests.
- Billing authorization tests.
- Payment callback idempotency tests.
- Dependency vulnerability scanning.

Public hosting of untrusted workloads must remain disabled until the required isolation and security controls are verified.

## Reliability Verification

- Control plane restart.
- Server restart.
- Agent disconnection.
- Agent reconnection.
- Database interruption.
- Queue interruption.
- Failed container startup.
- Failed deployment.
- Failed certificate issuance.
- Failed backup.
- Storage exhaustion.
- Resource exhaustion.
- Duplicate infrastructure operations.
- Concurrent deployment requests.
- Concurrent billing requests.
- Recovery after partial operation failure.

## Performance Verification

Establish measurable targets for:

- API response times.
- Dashboard load times.
- Concurrent users.
- Background job processing.
- Container provisioning.
- Log streaming.
- Metrics collection.
- Concurrent deployments.
- Storage operations.
- Database query performance.

Run representative load tests.

Do not invent benchmark results.

Record the actual test environment and observed results.

## Operational Documentation

Complete:

- Installation guide.
- Configuration guide.
- Server enrollment guide.
- Upgrade guide.
- Monitoring guide.
- Backup and restore guide.
- Incident response guide.
- Troubleshooting guide.
- Disaster recovery guide.
- Customer deployment guide.
- CLI documentation.
- Administrator documentation.

## Acceptance Criteria

- Required production verification gates pass.
- Critical security issues are resolved.
- Backup restoration is verified.
- Operational recovery procedures are documented.
- Production requirements and external dependencies are explicitly identified.
- The platform is not declared production-ready based solely on successful compilation.

---

# PHASE 18 — Final Product Audit and Completion

## Objective

Verify that the entire product satisfies the original requirements.

## Tasks

- Review every original product requirement.
- Review FEATURE_CATALOG.md.
- Review every phase document.
- Review all architectural decisions.
- Review all database migrations.
- Review all customer-facing pages.
- Review all administration pages.
- Review every API module.
- Review tenant authorization.
- Review infrastructure operations.
- Review subscription enforcement.
- Review deployment behavior.
- Review backup and restore behavior.
- Review UI consistency.
- Review Persian RTL compatibility.
- Review documentation accuracy.
- Remove obsolete code.
- Remove temporary mock implementations.
- Remove unused dependencies.
- Resolve outstanding critical issues.

Create:

    docs/implementation/FINAL_AUDIT.md

The final audit must include:

- Implemented requirements.
- Verified requirements.
- Failed verification checks.
- Blocked requirements.
- Deferred requirements.
- Known limitations.
- Security verification results.
- Performance verification results.
- Installation verification results.
- Required production configuration.
- Remaining external dependencies.

Provide an honest product readiness assessment.

Do not mark incomplete or untested capabilities as complete.

---

# 10. Infrastructure Operation Reliability

All infrastructure operations must be modeled as durable, observable operations.

Examples:

- Create service.
- Start container.
- Stop container.
- Deploy release.
- Restore backup.
- Issue certificate.
- Apply configuration.
- Resize volume.
- Suspend service.
- Migrate workload.

Each operation should include:

- Unique operation identifier.
- Tenant identifier where applicable.
- Target resource.
- Requested action.
- Requesting user or system identity.
- Current status.
- Creation timestamp.
- Start timestamp.
- Completion timestamp.
- Attempt count.
- Progress information.
- Error details.
- Idempotency key.
- Correlation identifier.

Do not hold HTTP requests open for long infrastructure operations.

Use background processing with persistent operation tracking.

The system must safely recover from:

- Worker crashes.
- Agent disconnections.
- Duplicate messages.
- Network interruptions.
- Partial infrastructure operations.

Use bounded retries and backoff policies.

Do not assume exactly-once message delivery.

Implement idempotent infrastructure operations and reconciliation against actual runtime state.

---

# 11. API and Backend Development Standards

Use:

- Clear module boundaries.
- Explicit DTO validation.
- Consistent API response contracts.
- Stable error codes.
- OpenAPI documentation.
- Appropriate pagination.
- Filtering and sorting.
- Authorization guards.
- Structured logging.
- Correlation identifiers.
- Transaction boundaries.
- Database constraints.
- Idempotency for sensitive operations.
- Appropriate indexes.

Do not expose database entities directly as unrestricted public responses.

Do not place business logic inside controllers.

Do not rely on frontend validation for security.

Avoid unnecessary repository wrappers, generic abstractions, and duplicated application layers.

Prefer straightforward, maintainable implementations.

---

# 12. Database Standards

All database schema changes must use migrations.

Do not rely on automatic schema synchronization in production.

Requirements:

- Explicit foreign keys.
- Appropriate unique constraints.
- Tenant ownership constraints.
- Appropriate indexes.
- UTC timestamps.
- Exact monetary values.
- Transaction-safe financial operations.
- Auditable state changes.
- Controlled deletion policies.
- Seed data for development.
- Safe migration procedures.

Do not automatically delete persistent infrastructure resources through database cascade deletion.

Database state and external infrastructure state have different failure modes.

Use explicit infrastructure deletion workflows.

---

# 13. Testing Strategy

Every phase must contain appropriate automated tests.

Implement:

## Unit Tests

- Business rules.
- Pricing calculations.
- Permission logic.
- Resource calculations.
- Validation.
- Configuration parsing.
- State transitions.

## Integration Tests

- Database operations.
- Tenant isolation.
- Background jobs.
- API authorization.
- Infrastructure operation persistence.
- Payment processing.
- Agent communication.

## End-to-End Tests

- User registration.
- Workspace creation.
- Project creation.
- Service provisioning.
- CLI deployment.
- Environment variable updates.
- Custom domain configuration.
- Backup creation.
- Backup restoration.
- Subscription payment.
- Financial suspension.
- Service reactivation.

## Infrastructure Tests

Use disposable and isolated test infrastructure.

Verify actual container behavior rather than relying exclusively on mocked Docker APIs.

Destructive tests must never run against production infrastructure.

## UI Tests

- Persian RTL.
- Responsive layouts.
- Form validation.
- Keyboard navigation.
- Loading states.
- Error states.
- Permission-dependent actions.
- Critical customer journeys.

Do not weaken tests or disable assertions merely to obtain a successful build.

---

# 14. Definition of Done

A task is complete only when all applicable conditions are satisfied:

- Implementation exists.
- Code follows project conventions.
- Business rules are enforced.
- Tenant authorization is enforced.
- Security requirements are satisfied.
- Database migrations are included.
- API contracts are documented.
- Frontend integration is complete.
- Persian localization is complete.
- Loading states are implemented.
- Empty states are implemented.
- Error states are implemented.
- Relevant automated tests exist.
- Relevant tests pass.
- Type checking passes.
- Linting passes.
- Build passes.
- Actual behavior is verified.
- Documentation is updated.
- Progress tracking is updated.
- No unresolved critical issue remains.

A phase is complete only when all mandatory tasks and acceptance criteria are verified.

Optional or deferred tasks must be explicitly identified.

The existence of a UI page, API endpoint, database table, or code file does not independently prove that a capability works.

---

# 15. Mandatory Phase Execution Loop

Follow this workflow continuously:

    START OR RESUME SESSION

        Read AGENTS.md
        Read ROADMAP.md
        Read PROGRESS.md
        Read CURRENT_PHASE.md
        Read NEXT_ACTION.md

        Inspect repository state

        Identify first incomplete eligible task

        Read relevant requirements and ADRs

        Implement the smallest complete change

        Run relevant tests

        Verify actual behavior

        Fix discovered issues

        Update documentation

        Update task status

        Update NEXT_ACTION.md

        If phase acceptance criteria are satisfied:
            Perform phase verification
            Record verification evidence
            Mark phase completed
            Activate next eligible phase

        Continue while execution capacity is available

    END SESSION SAFELY IF REQUIRED

Do not stop merely because one phase has been completed.

Do not restart the entire project at the beginning of a new session.

Do not regenerate existing documentation unnecessarily.

Do not repeatedly ask the user which phase to execute.

The roadmap and progress documentation determine the next action.

If execution limits, context limits, unavailable tools, or external dependencies prevent further progress, persist the exact project state before stopping.

Record:

- Last completed task.
- Current unfinished task.
- Modified files.
- Tests executed.
- Verification results.
- Outstanding issues.
- Next concrete action.

---

# 16. Scope Prioritization

Classify requirements using three priorities.

## P0 — Mandatory Core Product

- Professional Persian RTL UI/UX.
- Customer accounts and workspaces.
- Multi-tenancy.
- Project management.
- Multi-server infrastructure.
- Server agent.
- Container management.
- Service marketplace.
- SQL Server.
- PostgreSQL.
- Redis.
- MinIO.
- Node.js.
- NestJS.
- Next.js.
- Custom Dockerfile deployment.
- Persistent storage.
- Protected configuration.
- Environment variables.
- Private networking.
- Domains and platform subdomains.
- Automatic and custom SSL.
- CLI deployment.
- Release management.
- Rollback.
- Logs.
- Controlled terminal.
- CPU and RAM monitoring.
- Daily backups.
- Restore.
- Shared SQL Server.
- Shared object storage.
- Resource plans.
- Subscriptions.
- Wallet and payments.
- Platform administration.
- Security and isolation.

## P1 — Product Expansion

- Managed authoritative DNS.
- Complete project templates.
- Git integration.
- Controlled Docker Compose.
- Blue/Green deployments.
- Advanced file manager.
- Support ticketing.
- Public status page.
- Additional marketplace services.
- Enhanced infrastructure reporting.

## P2 — Advanced Infrastructure

- Verified usage-based billing.
- Horizontal autoscaling.
- High availability.
- Automated workload migration.
- Replicated storage.
- Advanced scheduling.
- Infrastructure evacuation.
- Disaster recovery automation.

Complete and stabilize P0 before enabling P1 and P2 in production.

Continue implementation of P1 and P2 after P0 verification, subject to documented dependencies and security requirements.

Do not silently remove requested capabilities from the roadmap.

---

# 17. Anti-Patterns and Prohibited Shortcuts

Do not:

- Build unnecessary microservices.
- Create excessive abstraction layers.
- Duplicate business logic.
- Introduce redundant database models.
- Create multiple state machines for the same lifecycle.
- Hardcode tenant identifiers.
- Hardcode production domains.
- Hardcode infrastructure credentials.
- Hardcode service prices.
- Hardcode user-facing Persian text outside localization resources.
- Expose the Docker socket to customer workloads.
- Expose unrestricted SSH access.
- Expose host terminal access.
- Ignore persistent storage lifecycle.
- Overwrite customer configuration during deployment.
- Treat container deletion as data deletion.
- Implement billing using floating-point calculations.
- Trust client-side authorization.
- Use unrestricted administrator credentials for shared services.
- Display fake monitoring data in production.
- Simulate successful deployments without creating workloads.
- Simulate successful backups without producing backup artifacts.
- Mark restore functionality complete without testing restoration.
- Leave temporary mock APIs connected to production pages.
- Add non-functional buttons.
- Leave incomplete pages accessible as finished features.
- Disable security checks to simplify development.
- Disable tests to achieve successful builds.
- Claim production readiness without evidence.
- Generate documentation instead of implementing the documented functionality.

---

# 18. Product Design Principles

Apply these principles throughout the implementation.

## Simplicity

Infrastructure may be complex internally, but customer interactions must remain simple.

## Reliability

Customer data must survive normal deployment, restart, and container replacement operations.

## Security

Tenant isolation and infrastructure security are mandatory, not optional enhancements.

## Transparency

Customers must understand service status, deployment progress, resource usage, failures, and charges.

## Predictable Pricing

Customers must understand their recurring costs before purchasing services.

## Extensibility

New service templates, servers, plans, and infrastructure capabilities should not require rewriting the core platform.

## Maintainability

Prefer simple architecture and explicit business rules over fashionable but unnecessary engineering patterns.

## Visual Quality

Every user-facing page must look like part of the same professionally designed product.

## Recoverability

Every long-running infrastructure operation must have a recoverable execution model.

## Honest Progress

Only verified implementation work may be reported as completed.

---

# 19. Final Instructions

Start immediately with repository inspection and Phase 00.

Your first deliverable is the persistent Markdown documentation system, including the complete roadmap, requirement inventory, architecture decisions, phase documents, acceptance criteria, and progress tracker.

After establishing these documents, begin implementation.

Proceed automatically through all eligible phases.

Keep AGENTS.md, ADRs, phase documents, and implementation progress synchronized with the actual codebase.

Always leave the repository in a state that another coding agent can understand and continue.

Do not stop at scaffolding, planning, UI mockups, or partial implementation.

Do not consider the project complete until the original requirements have been implemented, tested, and reviewed through the final audit.

Any genuinely blocked or deferred requirement must remain clearly documented and must not be represented as completed.

The final result must be a secure, reliable, maintainable, commercially usable, Persian-first, multi-tenant SaaS container hosting platform with professional UI/UX and real infrastructure management capabilities.

Begin Phase 00 now.
