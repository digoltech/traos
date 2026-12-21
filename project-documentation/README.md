# Traos project documentation

Implementation reference for the multi-tenant bus, tour, and travel management platform by DigolTech. Prepared from the local repository on 21 December 2026. The first four documents follow `One-Healthcare/project-documentation`; the fifth expands every module into conditional, backward/forward and recovery flows after a code review.

| Document                                              | What it answers                                                                  | HTML                                      | PDF                                         |
| ----------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------- | ------------------------------------------- |
| [01 System architecture](01-system-architecture.md)   | Stack, layers, database, authentication, API, configuration, deployment          | [Read](html/01-system-architecture.html)  | [Download](pdf/01-system-architecture.pdf)  |
| [02 System flow](02-system-flow.md)                   | Onboarding, booking, tours, finance, billing, notifications, recovery            | [Read](html/02-system-flow.html)          | [Download](pdf/02-system-flow.pdf)          |
| [03 Modules and features](03-modules-and-features.md) | Functional inventory, screens, services, persistence, limits                     | [Read](html/03-modules-and-features.html) | [Download](pdf/03-modules-and-features.pdf) |
| [04 Roles and ownership](04-roles-and-ownership.md)   | Role boundaries, permissions, tenant ownership, handoffs                         | [Read](html/04-roles-and-ownership.html)  | [Download](pdf/04-roles-and-ownership.pdf)  |
| [05 Complete module flows](05-module-flows.md)        | 40 modules: decisions, back/cancel/backdrop, failures, retries and saved effects | [Read](html/05-module-flows.html)         | [Download](pdf/05-module-flows.pdf)         |

Start with the architecture for engineering onboarding, system flow for operational training, modules for scope review, and roles for access or responsibility questions. [Open the HTML library](html/index.html) for browser reading.

See [the code review report](REVIEW-REPORT.md) for corrected claims and implementation exceptions. For training and detailed product behavior, start with [Complete module flows](05-module-flows.md).

## Scope and evidence

This is an as-built repository reference, not production acceptance evidence. Source code takes precedence over older prose. In particular, finance settings are persisted, the billing worker runs every five seconds, and the billing policy includes a pre-authorization `PREVIEW` state. Existing notes that describe local-only finance settings, a 30-second worker, or mandatory authorization before every operational request do not fully describe the current implementation.

Evidence comes from route registrations, services, shared role contracts, Next.js route files, Prisma schema and migrations, tests, CI, and deployment scripts. Tests cited here identify coverage in the repository; this documentation task does not claim those application tests were rerun. No live service, production database, provider account, or deployment was accessed.

The existing [launch readiness report](../docs/launch-readiness.md) records outstanding external acceptance checks. Commercial/legal approvals, provider delivery, live billing, backup restore, target-host deployment, and launch approval remain separate work.

## Folder layout

```text
project-documentation/
  README.md                         Reading guide and evidence boundary
  DOCUMENTATION-PLAN.md              Scope, sequence, completion criteria
  01-system-architecture.md          Engineering reference
  02-system-flow.md                  Operational journeys
  03-modules-and-features.md         Feature inventory
  04-roles-and-ownership.md          Access and responsibility reference
  05-module-flows.md                Detailed module paths and overlay behavior
  REVIEW-REPORT.md                   Source review corrections and coverage
  diagrams/                         Editable Mermaid sources and rendered SVGs
  html/                             Standalone browser documents and index
  pdf/                              Printable copies of all five numbered documents
  tools/                            Exporter, dependencies, validation report
```

## Maintaining the documentation

1. Update the relevant Markdown when behavior changes. Link the code or runbook supporting the change.
2. Update embedded Mermaid diagrams alongside the explanation. Markdown is the source of truth; `.mmd` and `.svg` files are generated.
3. Refresh generated schema and route appendices with the exporter, then format Markdown and rebuild exports as described in [tools/README.md](tools/README.md).
4. Check local links, render every Mermaid diagram, inspect representative PDF pages, and review `tools/validation-report.json`.
5. Record unresolved production evidence in the existing release evidence process, rather than changing an implementation status into a launch-ready claim.

Ownership below is proposed by responsibility, not an assertion that named people have accepted assignments. See [the plan](DOCUMENTATION-PLAN.md) and [roles and ownership](04-roles-and-ownership.md).
