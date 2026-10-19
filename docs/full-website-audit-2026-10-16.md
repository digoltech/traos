# Local website and code audit — 16 October 2026

## Remediation update

The branch filter exposure is fixed for buses, drivers, and trips. Branch-scoped users now receive 403 for a foreign `branchId`; this was rechecked against all three live API lists. API responses hide internal details on unexpected 500 errors, and a live booking request now returns a generic message. Registration checks the published billing catalog in both the form and API, so the current empty catalog blocks account creation with an accurate availability message. The employee activity route redirects before rendering restricted controls. The bus and route action names and bus form labels were corrected. The inert billing CSS marker was removed, and the CSS checker no longer treats comparison operands as class names.

API and web type checks, API tests, lint, CSS and translation checks, Prisma validation, and the production web build pass after these changes. A custom-format public-schema backup was made to `C:\Users\DC\.codex\backups\Tours-SaaS\supabase-before-whole-tours-20261016.dump` (SHA-256 `FC43419430BC4FC1C155D446D5C83B63B0C44F016F4583AF03822898B4B79372`). It was restored into an isolated PostgreSQL 17 Docker container after installing the source database's `pg_trgm` extension. The pending migration ran there without changing the counts of trips (21), bookings (4), or passengers (7). The same migration was then applied to the connected database; Prisma reports all 20 migrations applied. All three supplied roles now receive HTTP 200 from trip and booking lists. The local API was restarted with `sslmode=verify-full` and the Supabase Root 2021 CA for both database URLs. The security audit reports `tlsConnection: true` and no exposed public-table grants. The original findings and coverage below remain the historical audit record.

## Result

The three supplied agency accounts signed in successfully against the local Next.js app and API. This is a **partial workflow audit** because the connected database is one migration behind the application. No application records were created, edited, deleted, or sent externally. The existing `apps/web/next-env.d.ts` change was preserved.

Priority: **P1** = address before using this environment for real agency data; **P2** = functional or information disclosure issue; **P3** = usability or maintenance issue.

## Confirmed findings

### P1 — Branch users can list another branch's buses and drivers

- **Roles:** Branch admin and employee. **Surface:** `GET /api/buses?branchId=...` and `GET /api/drivers?branchId=...`.
- **Reproduce:** Sign in as either branch-scoped account, request the list with the owner account's different branch ID. Both endpoints return HTTP 200 with a record whose `branchId` is the other branch. The driver response includes phone, email, and license fields. The unfiltered list shows the caller's branch. Direct `GET /api/buses/{id}` and `GET /api/drivers/{id}` for those other-branch records correctly return 403.
- **Cause:** `listBuses` and `listDrivers` set the caller's `branchId`, then spread `query.branchId` over it (`apps/api/src/services/transport.service.ts:103-120` and `:240-253`). `listTrips` repeats the pattern at `:695-708`, but the pending migration currently prevents live verification of that endpoint.
- **Resolve:** Reject an out-of-scope `branchId` or intersect the requested filter with the authorized scope. Apply the same policy to all three lists and add live and service tests for filtered cross-branch requests.

### P1 — Pending database migration breaks trip and booking reads

- **Roles:** All three. **Surface:** `/dashboard/trips`, `/dashboard/bookings`, related searches and booking flows.
- **Reproduce:** Open the trips or bookings list after login. Both display a Prisma failure stating `Trip.type` does not exist. Their API requests return 500. `prisma migrate status` reports `20261012100000_whole_tours` as unapplied; that migration adds the column. The finance overview can still show historic booking totals, but its trip selector has no options.
- **Resolve:** Back up the database, apply the pending migration through the documented staging/release process, then rerun trip, booking, finance, search, and all three role workflows. Do not infer successful workflow coverage from the passing unit tests.
- **Evidence:** Screenshot: `C:\Users\DC\.codex\visualizations\2026\10\16\01a14456-73ca-7842-9cc9-d00825368b01\bookings-error.png`. An existing booking detail also fails with the same missing column.

### P1 — Current local Supabase database connection is not using TLS

- **Surface:** Local API database connection. The configured `DATABASE_URL` has no `sslmode`. The read-only `security:supabase-audit` returned `tlsConnection: false` for the connected Supabase PostgreSQL session. It reported no exposed public-table grants. A retry with `--tls` failed certificate verification because this environment lacks a trusted CA configuration.
- **Resolve:** Configure verified TLS and the Supabase CA for this environment, then rerun the audit and require `tlsConnection: true`. The production deployment runbook already calls for `sslmode=verify-full`; this finding concerns the current local connection and does not establish how an unrelated deployed instance is configured.

### P2 — Raw internal database errors are shown to staff

- **Roles:** All three. **Surface:** Trips and bookings lists.
- **Reproduce:** Open either list while the migration is pending. The UI displays the Prisma invocation, local absolute source path, source line, and database column name. `apps/api/src/controllers/transport.controller.ts:27-34` sends `error.message` even for status 500; booking follows the same pattern.
- **Resolve:** Return a stable generic 500 message to clients and keep stack and query detail in server logs with a request identifier. Keep actionable, sanitized 4xx messages.

### P2 — Pricing and registration disagree about plan availability

- **Surface:** `/pricing` and `/auth/register`.
- **Reproduce:** `/api/billing/plans` returns `configured: false` and an empty plan list. Pricing shows “Plans are being prepared,” yet registration remains available, claims a one-month plan trial, and labels “Plus · Monthly” as selected. The registration component defaults to `plus` without consulting the catalog (`apps/web/src/features/auth/components/RegisterForm.tsx:27-28`).
- **Resolve:** Configure and publish plans for this environment or make registration and its trial/payment copy reflect the unavailable catalog. Test the path from pricing through account creation after billing is configured; no account was created during this audit.

### P3 — Restricted activity URL renders conflicting states

- **Role:** Employee. **Surface:** Direct `/dashboard/activity` visit.
- **Reproduce:** The page renders “Branch activity” and a full filter form, then says “You do not have permission to view activity” alongside “No activity yet.” The API correctly returns 403. The employee navigation hides the link, but a saved URL still opens the misleading page.
- **Resolve:** Gate the page before rendering the activity form and show one clear access-denied state or redirect to an authorized page.

### P3 — Some accessible names join words together

- **Surface:** Bus and route list action links, and several form labels.
- **Reproduce:** The accessibility tree exposes “Addbus” and “Addroute” although the visible buttons have spacing. The bus form exposes labels such as “Operator nameOptional.” See `apps/web/src/features/transport/TransportPage.tsx:186-193`.
- **Resolve:** Give controls explicit translated `aria-label` text or ensure a real whitespace text node is included in the accessible name. Recheck with the browser accessibility tree in all three languages.

### P3 — CSS verification fails and one class is inert

- **Reproduce:** `bun run styles:check` reports `billing-embedded` and `pro` as missing named classes. `billing-embedded` is emitted by `BillingWorkspace` but has no CSS rule or other observed use. `pro` is a plan slug inside a conditional expression and appears to be a scanner false positive.
- **Resolve:** Remove the inert marker or define its intended embedded layout; update the CSS checker to distinguish a data string from a class name. Keep the check passing in CI.

## Coverage and limits

| Area                          | Coverage                                                                                                                                                  | Result / limit                                                                                                                                                                                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication and role menus | Login for owner, branch admin, employee; visible navigation compared                                                                                      | All three logins succeeded; menus differ by role                                                                                                                                                                                                |
| Public pages                  | Home, pricing, three feature pages, guides and two guides, contact, privacy, terms, data request, login, registration, password reset, email verification | Pages loaded; pricing configuration mismatch found; no message, email, or account was submitted                                                                                                                                                 |
| Owner dashboard               | Home, bookings, customers, trips, buses, routes, operators, branches, team, activity, finance, extra/privacy, bulk data, settings, profile, notifications | Lists, representative bus/route/driver/branch/team/customer/booking detail screens, and available create screens inspected; trip and booking data blocked by migration                                                                          |
| Branch admin dashboard        | Main navigation areas, team creation, finance, restricted owner areas by direct URL                                                                       | Role menu and team form reviewed; cross-branch list API issue reproduced                                                                                                                                                                        |
| Employee dashboard            | Main navigation areas and direct team, branch, activity, bulk, billing URLs                                                                               | API restrictions on activity, billing, bulk, and finance branch filter worked; activity page gives conflicting UI state                                                                                                                         |
| Interactions                  | Bus search with matching and empty results, finance tab switch, language selection on login, detail navigation, direct URL and API access                 | Tested actions worked except findings above; no record-changing flow completed                                                                                                                                                                  |
| Responsive                    | 320 px home, buses, finance; existing `docs/frontend-qa.md` records earlier 320/390/768/1440 checks                                                       | No document-level horizontal overflow in current spot checks; table scroll remains internal                                                                                                                                                     |
| Languages                     | English route inspection; Hindi and Gujarati login UI switching; full dictionary coverage check                                                           | `i18n:check`: 1,235/1,235 catalog strings for each language. This does not prove every translated sentence is idiomatic.                                                                                                                        |
| Code and checks               | Web/API typecheck and lint, API tests, unused-local checks, CSS and security audits, migration status                                                     | Typecheck, lint, tests, and unused-local checks passed. CSS and security audits failed as detailed above. No unused TypeScript local or parameter was confirmed. Legacy redirect routes appear deliberate and were not classified as dead code. |

## Follow-up test gate

After the database migration and verified TLS are in place, repeat the booking lifecycle, trip creation, populated detail/edit pages, export downloads, and all three role flows. Use an isolated test database for disposable records, because several entities only support deactivation rather than deletion and this shared database has no clean rollback path for a broad exploratory run. Add filtered cross-branch list tests before release.
