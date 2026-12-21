# Documentation plan and delivery record

## Goal

Create a complete Traos documentation library using the same four-document foundation, expanded with a detailed fifth flow reference, and Markdown, Mermaid/SVG, HTML, and PDF delivery formats as `D:/TOB/Projects/One-Healthcare/project-documentation`.

## Work plan

| Step | Work                                           | Deliverable                                      | Completion evidence                                                                      |
| ---- | ---------------------------------------------- | ------------------------------------------------ | ---------------------------------------------------------------------------------------- |
| 1    | Inspect reference and repository instructions  | Matching document structure                      | Reference files and `apps/web/AGENTS.md` reviewed                                        |
| 2    | Establish current behavior from implementation | Source-backed architecture and feature inventory | Routes, services, shared permissions, schema, CI and deployment inspected                |
| 3    | Explain journeys and ownership                 | Operational flow and role documents              | Booking locks, tour capacity, financial records, billing states and tenant checks mapped |
| 4    | Create editable diagrams                       | Mermaid sources plus SVG exports                 | Exporter extracts and renders every diagram                                              |
| 5    | Publish local reading formats                  | Five standalone HTML documents, index, five PDFs | Exporter generates copies from Markdown                                                  |
| 6    | Validate deliverables                          | Link, export, and PDF checks                     | `tools/validation-report.json` and visual PDF review                                     |

## Content coverage

- Architecture: stack versions declared in manifests, monorepo layers, model groups and model dictionary, request middleware, complete static API registration inventory, environment groups, deployment and operational checks.
- Flow: account setup, staff invitation, session authentication, transport scheduling, seat holds and confirmation, capacity-based tours, payments, cancellation/refund review, commissions, subscription lifecycle, notification delivery, soft deletion, deployment recovery.
- Modules: public site, authentication/security, dashboards, agency/branch/team setup, fleet/operators/drivers, routes/stops, trips/tours/drafts/series, bookings/customers/tickets, finance/reports, subscriptions, settings, notifications, activity, privacy, documents, bulk data and search.
- Roles: platform owner, agency owner, branch admin, employee, custom roles, unauthenticated visitors and passengers; standard permission matrix, ownership at each handoff, persistence responsibility, and proposed operational accountability.

## Acceptance criteria

- All five numbered documents exist and contain Traos-specific implementation details.
- Each main document identifies source files and separates implementation from deployment verification.
- Every embedded Mermaid block has editable `.mmd` and rendered `.svg` output.
- HTML works offline with embedded diagrams and readable tables; PDF has selectable text, diagrams, page numbers and usable pagination.
- Generated model and API appendices reflect the inspected source snapshot. Endpoint inventory is explicitly separated from effective authorization rules.
- Relative links resolve, PDFs open and contain expected titles, and rendered sample pages are visually checked.
- Changes stay within `project-documentation`; no application behavior, schema, credentials, or deployment state is changed.

## Editorial decisions

Use the current multi-tenant implementation. The standalone redesign proposed in `docs/software_flow.md` is not treated as deployed architecture. Treat `md/` screen notes and older architecture prose as supporting context requiring verification. Do not copy healthcare modules or role assumptions from the reference project.

Use source-first descriptions of the billing preview period, persisted finance settings, branch assignment arrays, platform mutation allowlist, and background worker timing. Explain financial recording separately from agency subscription collection.

## Suggested maintenance responsibility

Engineering owns architecture and export accuracy. Product and operations review journeys and feature scope. Agency management reviews employee responsibilities. Platform operations owns deployment, incident and provider acceptance evidence. These are recommended assignments; individual owners are not recorded in this repository.

## Verification record

The initial four-document delivery has been reviewed against the current implementation and expanded with `05-module-flows.md` and `REVIEW-REPORT.md`. The flow guide covers 40 modules with conditional, backward/forward, cancel/backdrop, failure/retry and persistence paths. The numbered library now has five Markdown, HTML and PDF documents and 61 editable/rendered Mermaid diagram pairs.

Source inventories cover 220 explicit Express registrations, 61 Prisma models, 20 schema enums, 134 Next.js page files and 43 standard permission codes. Current artifact counts, links, PDF pages/hashes and final visual-review status are recorded in the validation report rather than copying stale export totals here.

Generated checks are recorded in [tools/validation-report.json](tools/validation-report.json). A successful export establishes artifact consistency, not runtime correctness or production readiness. The documentation was produced without connecting to databases, sending messages, processing payments, or deploying the application.
