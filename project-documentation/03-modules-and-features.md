# Traos | Modules and features

Functional inventory of the current multi-tenant application. Snapshot: 21 December 2026. Each module lists its user surface, server/persistence implementation, important rules and verification limits. Consult [architecture](01-system-architecture.md) for the API inventory and [roles](04-roles-and-ownership.md) for authorization.

Detailed forward, conditional, back/cancel/backdrop and recovery paths are in [Complete module flows](05-module-flows.md); [review findings](REVIEW-REPORT.md) records source-confirmed corrections.

## 1. Status legend and product map

**Implemented** means corresponding routes, services or persisted models are present in the repository. **Integration-dependent** means an implemented feature needs configured external services and live acceptance. **Restricted** means access depends on role, tenant, permissions or subscription state. None of these labels certifies production readiness or successful browser acceptance.

```mermaid
flowchart TB
  P["Public site and registration"] --> A["Account and agency setup"]
  A --> O["Operational workspace"]
  O --> T["Fleet, operators, routes and trips"]
  T --> B["Bookings, customers and tickets"]
  B --> F["Finance and reporting"]
  O --> S["Settings, team and activity"]
  C["Platform console"] --> BILL["Plans, prices and agency subscriptions"]
  BILL -.-> O
  N["Notifications, privacy and retention"] -.-> A
  N -.-> B
  N -.-> F
```

The major navigation groups are Dashboard, Bookings, Trips, Customers, Finance, Buses & Drivers, Routes & Stops, Operators, Branches, Team, Activity and Extra. Visibility is derived from permissions and special role rules. The page-file inventory in Appendix A is generated from Next.js route files; some routes are aliases or redirected by configuration.

## 2. Public website, pricing and inquiries

**Status:** implemented; subscription signup, email and analytics are integration-dependent.

Public pages include the marketing home, feature pages, pricing, FAQ, contact, account entry and policy content. Pricing reads published plans/provider prices. Registration preserves monthly/yearly selection and uses the available catalog when no valid offer was selected. Missing Razorpay configuration or published provider offers closes new self-service purchase options while existing users can still sign in.

Contact submissions persist `ContactInquiry` and queue a retryable sales notification. Newsletter subscription has confirmation/unsubscribe flows backed by `NewsletterSubscriber`. An accepted inquiry is not proof that sales received or responded to the email. A real support destination and an operational lead owner are still needed.

SEO uses site configuration, robots/sitemap and an indexing toggle. Plausible integration records configured conversion goals without attaching passenger/account identifiers. `SEO_INDEXABLE` should follow launch approval; translated content and commercial/legal promises require review.

**Sources:** [marketing features](../apps/web/src/features/marketing), [contact routes](../apps/api/src/routes/contact.routes.ts), [newsletter routes](../apps/api/src/routes/newsletter.routes.ts), [contact delivery](../apps/api/src/services/contact-notification.service.ts), [SEO strategy](../docs/seo-strategy.md).

## 3. Authentication, verification and account security

**Status:** implemented; outbound verification/recovery messages are integration-dependent.

Account entry provides password login, signup, verification/resend, invitation acceptance, password recovery and MFA login where configured. `/api/auth/me` supplies current identity/access to the web app. Business onboarding and walkthrough outcome are persisted separately from login.

Profiles include identity/contact information, personal details and documents. Sensitive email/password/MFA changes use challenge-based account security endpoints. Platform administrators have a separate password login, email-OTP recovery, recent-password reauthentication, authentication events and session management. Current admin MFA enroll/verify pages redirect to login, and the mounted login does not enforce MFA.

Sessions are persisted and revalidated with active account and tenant state. Role changes therefore affect later API requests. Standard-role permissions are loaded from the shared contract on each request; only custom-role grants are loaded from RolePermission. UI state and cookie existence alone do not grant resource access. Normal and admin realms/cookies are separated.

**Persistence:** User, UserPersonalDetails, Session, Invitation, EmailVerificationToken, PasswordResetOtp, AccountMfa, AccountSecurityChallenge and dedicated admin security models.

**Sources:** [auth routes](../apps/api/src/routes/auth.routes.ts), [auth service](../apps/api/src/services/auth.service.ts), [account security](../apps/api/src/services/account-security.service.ts), [auth UI](../apps/web/src/features/auth), [super-admin security](../docs/super-admin-security.md).

## 4. Dashboard and workspace shell

**Status:** implemented and restricted by current access.

The dashboard summarizes authorized agency/branch operations. Mobile navigation prioritizes home, bookings, trips and finance. Workspace navigation groups related paths, including cancellations with bookings, stops with routes and drivers/layouts with buses. Branches navigation is explicitly limited to agency owners/platform admins; employee activity navigation is hidden.

Next.js layouts and feature pages provide the shell. The summary endpoint is `/api/dashboard/summary`. Platform administrators are routed to their governance console and separate reports rather than being treated as ordinary agency booking staff.

**Sources:** [workspace navigation](../apps/web/src/ui/workspace-navigation.ts), [dashboard feature](../apps/web/src/features/management/WorkspaceDashboard.tsx), [management routes](../apps/api/src/routes/management.routes.ts).

## 5. Agency lifecycle and platform governance

**Status:** implemented; platform mutation allowlist applies.

Platform management creates and maintains agency tenants, status, subscription administration and audit visibility. Agency profiles provide operational identity and settings. Agency-owned records are linked by `agencyId`, with dependent branches and historical operational records.

Super Admin can read across tenants and perform allowlisted agency lifecycle/billing/privacy actions. Cross-agency reads do not authorize unrestricted tenant mutations. Agency deletion/restoration follows retention and dependency policy, and must preserve booking/financial history.

**Sources:** [management service](../apps/api/src/services/management.service.ts), [tenant routes](../apps/api/src/routes/tenant.routes.ts), [platform boundary](../apps/api/src/middleware/auth.ts).

## 6. Branches and team members

**Status:** implemented; owner and branch-admin responsibilities differ.

Branches represent operating depots/counters within an agency. Branch profiles and staff assignments establish operational scope. Team records expose contact, status, branch and role information; invitations support account activation. The UI uses Employee for the `AGENT` role and Agency owner for `AGENCY_ADMIN`.

Users can have a primary `branchId` and additional `branchIds`. Services must apply the relevant branch scope for the resource rather than assuming a single branch forever. The team policy requires an active agency-owned branch when assigning staff. Branch admins manage only employees in their own scope and cannot appoint admins/custom roles.

The last active owner is protected by a locked transaction, and users cannot use team administration to change their own access. Deleted members retain history through soft-delete/retention rules.

**Sources:** [management routes](../apps/api/src/routes/management.routes.ts), [team policy](../apps/api/src/services/team-policy.ts), [shared role labels](../packages/shared/src/team-access.ts).

## 7. Roles and permission administration

**Status:** implemented; explicit owner checks supplement permissions.

The application stores Role, Permission and RolePermission. Standard-role runtime grants come from the shared code contract, overriding stored standard-role grants; agency owners can manage agency-specific roles and member assignments using `/api/agency/roles`. Existing system roles and `SUPER_ADMIN` are protected from ordinary role editing/assignment.

Branch admins can inspect the assignable employee role through the limited team workflow. A custom role with a permission string does not automatically become an agency owner or a team manager where services explicitly check role code. New roles need both permission and scope review.

**Sources:** [roles routes](../apps/api/src/routes/roles.routes.ts), [roles service](../apps/api/src/services/roles.service.ts), [standard permissions](../packages/shared/src/team-access.ts). See the complete matrix in [roles and ownership](04-roles-and-ownership.md).

## 8. Fleet, bus layouts and images

**Status:** implemented; persistent disk configuration required for production media.

Bus records cover registration/identity, branch and operator context, seat/vehicle details and amenities. Bus type distinguishes seater, sleeper and mixed layouts; climate distinguishes AC/non-AC. The layout designer persists seat maps, disabled seats and seat attributes, and availability combines the layout with trip-specific inventory.

Changing a layout is constrained when seats are held/booked. A vehicle's design is not the same as a departure's `TripSeat` state. Staff upload JPEG, PNG or WebP image bytes up to 8 MB through the API; signature validation prevents relying only on a claimed MIME type.

Bus images are public static assets served from a persistent VPS directory. Set `BUS_UPLOAD_DIR` outside immutable releases so deployments retain files. A separate-origin deployment can configure `BUS_ASSET_PUBLIC_BASE_URL`.

**Sources:** [transport service](../apps/api/src/services/transport.service.ts), [booking/layout service](../apps/api/src/services/booking.service.ts), [bus assets](../apps/api/src/services/bus-assets.service.ts), [bus form](../apps/web/src/features/transport/BusFormWorkspace.tsx).

## 9. Drivers and partner operators

**Status:** implemented.

Driver records provide contact/license information and assignment context for trips. Operators represent partner organizations with profile information and related fleet. Their API permission family follows bus access: reading operators needs `bus:read`, creating needs `bus:create`, and editing needs `bus:update`.

Operator screens include list/add/profile/edit and fleet-filtered views. Historical references and soft deletion constrain resource removal. A database operator profile is not a provider integration or an automatic payout connection.

**Sources:** [transport routes](../apps/api/src/routes/transport.routes.ts), [operator UI](../apps/web/src/features/transport/OperatorsPage.tsx), [transport deletion](../apps/api/src/services/transport-deletion.service.ts).

## 10. Routes, stops and boarding/drop-off points

**Status:** implemented; route mutations are owner permissions by default.

Reusable routes capture source, destination, identity and ordered stops. Stops carry sequence/location/timing data and associated points for boarding, drop-off or both. Dedicated endpoints reorder stops and ensure route endpoints.

Trips refer to routes while passenger bookings select valid journey points. Route/point validation prevents confirming a journey against unrelated or incorrectly ordered locations. Staff can read the route network by default; owner permissions control create/update/delete and point changes.

**Sources:** [transport routes](../apps/api/src/routes/transport.routes.ts), [transport service](../apps/api/src/services/transport.service.ts), [route endpoint integration coverage](../apps/api/tests/route-endpoints.integration.test.ts).

## 11. Transport trips, drafts and recurrence

**Status:** implemented.

Trips are dated sellable operations with status, route, branches, vehicle/driver and fare details. Detail/edit screens inspect and update the departure. Draft endpoints list/save/load/update/delete/complete/restore unfinished trip work.

Recurring trip workflows expose preview and creation endpoints. Series inspection and cancel/delete endpoints operate on related departures. Review a recurrence preview for dates/timing and assignment before committing. Generic deletion preview checks bookings/live holds/dependencies. Dedicated trip/series deletion instead blocks in-progress targets and marks them cancelled/deleted without the same dependency preview. None of these trip status/deletion actions automatically executes passenger booking refunds.

**Persistence:** Trip, TripDraft, TripSeat, relevant route/bus/driver relations and series metadata on trips.

**Sources:** [transport routes](../apps/api/src/routes/transport.routes.ts), [transport service](../apps/api/src/services/transport.service.ts), [recurrence tests](../apps/api/src/services/transport-recurrence.test.ts), [trip creation integration tests](../apps/api/tests/trip-creation.integration.test.ts).

## 12. Tour packages and brochures

**Status:** implemented.

Tours are represented by `Trip.type=TOUR`, with itinerary stops, package content, capacity and price categories. The package builder and trip workspace support reusable commercial content and traveller pricing. The tour booking document picker currently retains only the selected file name as a document reference; it does not upload/persist the selected file bytes despite its UI wording. Brochure generation/share views expose the customer-facing package description.

Capacity-based booking counts confirmed travellers and live quantity holds under a trip lock. It is a separate booking path from transport seat selection. A tour can have no numeric capacity cap; where capacity is configured, it is enforced during holds/confirmation.

**Persistence:** Trip, TripItineraryStop, TripPrice, TourHold, Booking, BookingPassenger.

**Sources:** [tour booking service](../apps/api/src/services/tour-booking.service.ts), [trip UI](../apps/web/src/features/transport/TripPage.tsx), [brochure exporter](../apps/web/src/features/transport/TripBrochure.ts).

## 13. Booking search, inventory and confirmation

**Status:** implemented; operational billing access and booking permissions required.

Booking screens support eligible trip search, seat availability, holds, traveller/customer details, boarding/drop-off points, discounts and confirmation. Booking lists include summaries and PNR lookup. A ten-minute hold is temporary; confirmation revalidates it within a transaction and persists booking/passenger details with a PNR.

Seat booking locks affected inventory rows. Concurrent conflicts are returned to staff to refresh/reselect. Tour bookings reserve traveller quantity through their dedicated hold/confirmation endpoints. Staff cannot override inventory by editing a frontend total or availability display.

Agency discount caps are persisted and owner-controlled through the dedicated endpoint. Finance settings supply commercial rules. A confirmed booking can contain initial financial posting where the submitted workflow permits it; subsequent collections/refunds use finance endpoints.

**Sources:** [booking routes](../apps/api/src/routes/booking.routes.ts), [booking service](../apps/api/src/services/booking.service.ts), [booking workspace](../apps/web/src/features/booking/BookingWorkspace.tsx), [booking service tests](../apps/api/src/services/booking.service.test.ts).

## 14. Customers and passenger history

**Status:** implemented.

Customer screens expose agency-scoped directory/profile, booking history and statistics. The API supports create/update/delete and dedicated booking/stat endpoints. Customer permissions use `booking:read` and, for mutations, `booking:create`.

Customer profiles are reusable contact records. BookingPassenger captures travellers on a specific booking; editing a profile must not be interpreted as rewriting the historical commercial/passenger snapshot. Customer deletion is service-controlled and hides the reusable profile through a `deletedAt` tombstone while preserving booking/passenger data. It is not covered by the general six-month restore/purge workflow: there is no customer restore route or customer purge worker.

**Sources:** [customer service](../apps/api/src/services/customer.service.ts), [booking routes](../apps/api/src/routes/booking.routes.ts), [customer page](../apps/web/src/features/management/CustomerRecordPage.tsx), [customer integration tests](../apps/api/tests/customer.integration.test.ts).

## 15. Tickets, sharing and export

**Status:** implemented; transactional delivery is integration-dependent.

Booking detail/ticket screens support ticket viewing and export. Public endpoints `/api/public/tickets/:pnr` and `/api/public/trips/:tripCode` return constrained customer-facing information. Public share code applies masking; it does not expose authenticated staff finance or grant customer management access.

PNRs/share codes should still be treated as private references when circulating tickets. Emailing a ticket and downloading one are distinct outcomes: a rendered export does not establish provider delivery. Branding comes from agency settings rather than a global healthcare-style template.

**Sources:** [public share routes](../apps/api/src/routes/public-share.routes.ts), [ticket view](../apps/web/src/features/booking/TicketView.tsx), [ticket export](../apps/web/src/features/booking/ticket-export.ts), [share tests](../apps/api/tests/public-share.routes.test.ts).

## 16. Collections, cancellation, refunds and ledger

**Status:** implemented; real-world money movement remains an operational responsibility.

Finance screens provide payment recording, cancellation quotes/commit, refunds, cancellation activity and ledger detail. Methods include cash, bank transfer, card, UPI and other, stored as financial records. Posting should follow actual collection/payout and preserve references.

Agency FinanceSettings and CancellationTier are persisted in PostgreSQL. Policy mode `NONE` applies tiers and falls back to a 100% fee if none exist; `FIXED` applies a non-negative explicit charge capped at the total. Cancellation commit is blocked at/after departure. Cancellation requests have submit/list/review endpoints and persisted review state. A cancellation automatically records its positive eligible refund and ledger/audit entries, without initiating a money transfer. Default metadata is `OTHER` / `AUTO-CANCELLATION-RECORD`, with `transferInitiated: false`. The separate refund endpoint rejects amounts above the remaining eligible balance; normal cancellation already consumes that balance. A recorded refund is not proof that money was paid.

Financial records include PaymentRecord, RefundRecord, BookingCancellation and FinanceLedger. Ledger types distinguish payment, refund, commission/reversal/adjustment, settlement and operator payable. Corrections should use validated finance workflows and preserve history.

**Sources:** [finance service](../apps/api/src/services/finance.service.ts), [finance routes](../apps/api/src/routes/finance.routes.ts), [finance UI](../apps/web/src/features/finance/FinanceWorkspace.tsx), [cancellation activity coverage](../apps/api/tests/cancellation-activity.service.test.ts).

## 17. Commissions and settlements

**Status:** implemented; settlement permission required for posting.

The commission workspace reports commissions, previews settlement calculations, posts settlements and exposes settlement history. Linked booking rows support attribution/reconciliation. Adjustments from cancellation remain distinguishable from original commission.

Default employee access includes finance reading and payment/refund/cancellation actions but excludes settlement. Branch admins and agency owners have `finance:settlement` within their authorized scope. Commission preview/post also checks those exact role codes; a custom role with the permission alone is rejected. Report dates, settlement periods and branch filters must remain consistent when reconciling totals.

**Sources:** [commission service](../apps/api/src/services/commission.service.ts), [commission access](../apps/api/src/services/commission-access.ts), [commission workspace](../apps/web/src/features/finance/CommissionWorkspace.tsx), [settlement tests](../apps/api/src/services/commission-settlement.test.ts).

## 18. Agency and platform reports

**Status:** implemented; visibility is scoped.

Agency finance reports include revenue/collections, occupancy, cancellations, refunds, commissions, settlements and ledger data, with Excel (XLSX)/PDF export endpoints. Platform reports are read-only, cross-agency summaries covering bookings, revenue, fleet/routes, branches, staff and occupancy, with filter options and CSV export.

Booking creation date, transaction date and travel date answer different questions. Always preserve the date basis and filters in a report handoff. Platform reporting authority does not imply permission to edit a passenger booking.

**Sources:** [platform reports routes](../apps/api/src/routes/platform-reports.routes.ts), [platform reports service](../apps/api/src/services/platform-reports.service.ts), [finance summary](../apps/api/src/services/finance-report-summary.ts).

## 19. Plans, prices and agency subscriptions

**Status:** implemented and integration-dependent.

Platform billing publishes plan descriptions and immutable price versions mapped to Razorpay test/live plans. Agency owners review their subscription, authorize checkout, verify/reconcile outcomes, change or cancel mandates. Legacy billing/manual invoice workflows coexist with provider-managed subscriptions under explicit service rules.

Access states are `LEGACY`, `PREVIEW`, `SETUP_REQUIRED`, `TRIAL`, `ACTIVE`, `GRACE` and `RESTRICTED`. Only setup-required/restricted are denied operational access by the current policy. Billing recovery remains accessible. Preview is anchored to creation; authorized trial/paid/grace periods are persisted and reconciled.

The raw webhook persists events; jobs recover provider state despite replay or ordering differences. API workers also handle checkout recovery, reconciliation and notices. `PUT /api/subscription` is a retained endpoint that always rejects plan changes with `USE_BILLING_CHECKOUT`. Manual subscription edits and marking provider invoices paid cannot override Razorpay-managed state. Changing a price version does not silently reprice existing mandates. Receipts are not statutory tax invoices, and no separate subscription tax computation is implemented in the documented integration.

**Sources:** [billing guide](../docs/razorpay-billing.md), [billing service](../apps/api/src/services/billing.service.ts), [billing policy](../apps/api/src/services/billing-policy.ts), [Razorpay adapter](../apps/api/src/services/razorpay.service.ts), [billing UI](../apps/web/src/features/billing/BillingWorkspace.tsx).

## 20. Notifications and delivery preferences

**Status:** implemented; external delivery depends on configuration and acceptance.

Inbox history supports read/unread, read-all, deletion and eligible restoration. Settings expose separate email/browser/in-app masters and categories. Role/permission and branch policy controls recipients; employee accounts do not receive manager review requests. Required account/billing and passenger transactional messages have separate rules from optional staff categories.

Browser push registration is explicit and session-bound. The service worker is notification-only. Email/browser delivery uses persisted jobs and bounded backoff. Development simulation is recorded as `SIMULATED`, which is not real delivery evidence. Configured SMS/WhatsApp adapters do not establish a live provider contract.

**Sources:** [notifications guide](../docs/notifications.md), [notification policy](../apps/api/src/services/notification-policy.ts), [push routes](../apps/api/src/routes/push.routes.ts), [notifications page](../apps/web/src/features/management/NotificationsPage.tsx).

## 21. Agency settings, profile and documents

**Status:** implemented.

Agency settings provide business identity and branding. Logo/signature images use a public Supabase bucket with validated image uploads up to 1 MB; the returned URL is saved to the agency only by a later Save details action. They do not use the VPS bus-image directory or private staff-document storage. Finance settings and discount caps have their own permission-controlled endpoints. Staff manage their own profile and notification preferences; sensitive account changes follow security challenges.

Private user documents are stored as `UserDocument` bytes and metadata in PostgreSQL, with uploader attribution and controlled read/delete/restore routes. The read route returns a data URL for the authorized UI. These team-document endpoints require `agent:read` or `agent:update` and service checks; ordinary employees do not gain document administration through their self-profile screen. Documents accept validated PNG/JPEG/WebP images up to 1 MB. They are separate from publicly served bus images.

**Sources:** [stage4 routes](../apps/api/src/routes/stage4.routes.ts), [profile service](../apps/api/src/services/profile.service.ts), [document routes](../apps/api/src/routes/user-documents.routes.ts), [document service](../apps/api/src/services/user-documents.service.ts), [settings UI](../apps/web/src/features/management/SettingsWorkspace.tsx).

## 22. Activity, audit, privacy and retention

**Status:** implemented; legal/retention approval remains external.

Activity screens and audit logs provide scoped operational history. Platform mutation auditing records allowed governance changes. Record attribution distinguishes creator/operator responsibility where available; an audit record is not permission to reopen an otherwise forbidden tenant action.

Privacy supports public/staff request submission, authorized review and approved export. Request types include access/erasure, with pending/verified/completed/retained/rejected states. A public request does not itself release data or bypass verification and review.

Supported soft-delete models use six calendar months with deletion-group restoration and hourly purge. Customer tombstones are an exception without that restore/purge path. Users, branches and agencies are sanitized into stubs; other referenced historical entities can also retain stubs. Credential/job expiry and privacy erasure are separate policies. The owner must approve commercial/legal retention promises against actual deployment behavior.

**Sources:** [privacy service](../apps/api/src/services/privacy.service.ts), [audit middleware](../apps/api/src/middleware/security-audit.ts), [attribution service](../apps/api/src/services/record-attribution.service.ts), [retention guide](../docs/soft-delete-retention.md).

## 23. Bulk data, global search and location helpers

**Status:** implemented with role/tenant restrictions.

Bulk endpoints provide templates, export and import for buses, drivers, routes and stops. The router restricts access to platform/agency owner roles, but the platform mutation boundary still blocks non-allowlisted imports. The services validate agency and referenced branch/route context and audit import activity. Import is processed row by row, up to 500 rows; successful rows can remain committed when other rows fail. A validation preview is not an atomic transaction or a reservation of identifiers. CSV output escapes cells that could be interpreted as spreadsheet formulas.

Global search returns authorized resource matches through a dedicated service. Next.js `/api/india-cities` supports location selection and is an exception to the production Express proxy rule. Search results and location helpers do not change the permissions required by the destination operation.

**Sources:** [bulk routes](../apps/api/src/routes/bulk.routes.ts), [bulk service](../apps/api/src/services/bulk-data.service.ts), [search service](../apps/api/src/services/global-search.service.ts), [location endpoint](../apps/web/app/api/india-cities/route.ts).

## 24. Gaps, dependencies and verification boundaries

| Area                  | Repository evidence                                 | Remaining acceptance                                                                           |
| --------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Subscription checkout | Adapter, state machine, fixtures, jobs and webhook  | Real test/live credentials, mandates, renewals, replay and published prices                    |
| Email/push/contact    | Persistent events, retries, preferences and devices | Verified senders, actual recipient delivery, browser/OS permission behavior and lead ownership |
| Production hosting    | Nginx/PM2/release/rollback scripts                  | Target-host execution, DNS/TLS, backup restore, alerts and migration rehearsal                 |
| Security release      | Route inventory and evidence checker                | Required scenario and independent evidence on target staging/runtime role                      |
| Public/legal content  | Pages and approval/configuration fields             | Owner/counsel approval of identity, terms, tax treatment, retention and promises               |
| Translation and style | Translation audit and quality commands              | Existing untranslated phrases and lint/format backlog tracked by launch notes                  |

Known documentation conflicts: `docs/architecture.md` still describes some finance settings as browser-local; the schema/services persist them. The billing guide's older 30-second worker description differs from the current five-second timer. The current policy permits `PREVIEW`; statements that every new agency must authorize before any operational API access are incomplete. `docs/software_flow.md` proposes a standalone redesign and should not be read as the existing deployed architecture.

This review does not label untested screens as broken or missing based on naming alone. Follow [frontend QA](../docs/frontend-qa.md), [launch readiness](../docs/launch-readiness.md) and [security deployment](../docs/security-deployment.md) for acceptance work.

<!-- GENERATED-PAGES -->

## Appendix A. Next.js page-file inventory

134 page files, excluding layouts and route handlers. Route groups in parentheses are omitted from URLs. Aliases, guards and redirects can change the effective destination; [next.config.ts](../apps/web/next.config.ts), [proxy.ts](../apps/web/proxy.ts) and the page implementation take precedence. This inventory is not a claim of completed browser QA. The current dedicated platform tree is `/super-admin/dashboard`; legacy `/platform` roots redirect through the proxy.

| File-derived route                        | Implementation                                                                               |
| ----------------------------------------- | -------------------------------------------------------------------------------------------- |
| `/super-admin/auth/forgot-password`       | [page source](<../apps/web/app/(platform)/super-admin/auth/forgot-password/page.tsx>)        |
| `/super-admin/auth/login`                 | [page source](<../apps/web/app/(platform)/super-admin/auth/login/page.tsx>)                  |
| `/super-admin/auth/mfa/enroll`            | [page source](<../apps/web/app/(platform)/super-admin/auth/mfa/enroll/page.tsx>)             |
| `/super-admin/auth/mfa/verify`            | [page source](<../apps/web/app/(platform)/super-admin/auth/mfa/verify/page.tsx>)             |
| `/super-admin/dashboard/agencies/[id]`    | [page source](<../apps/web/app/(platform)/super-admin/dashboard/agencies/[id]/page.tsx>)     |
| `/super-admin/dashboard/agencies`         | [page source](<../apps/web/app/(platform)/super-admin/dashboard/agencies/page.tsx>)          |
| `/super-admin/dashboard/audit`            | [page source](<../apps/web/app/(platform)/super-admin/dashboard/audit/page.tsx>)             |
| `/super-admin/dashboard/billing`          | [page source](<../apps/web/app/(platform)/super-admin/dashboard/billing/page.tsx>)           |
| `/super-admin/dashboard`                  | [page source](<../apps/web/app/(platform)/super-admin/dashboard/page.tsx>)                   |
| `/super-admin/dashboard/privacy`          | [page source](<../apps/web/app/(platform)/super-admin/dashboard/privacy/page.tsx>)           |
| `/super-admin/dashboard/reports`          | [page source](<../apps/web/app/(platform)/super-admin/dashboard/reports/page.tsx>)           |
| `/super-admin/dashboard/service-status`   | [page source](<../apps/web/app/(platform)/super-admin/dashboard/service-status/page.tsx>)    |
| `/super-admin/dashboard/settings`         | [page source](<../apps/web/app/(platform)/super-admin/dashboard/settings/page.tsx>)          |
| `/agencies`                               | [page source](<../apps/web/app/(workspace)/agencies/page.tsx>)                               |
| `/agents`                                 | [page source](<../apps/web/app/(workspace)/agents/page.tsx>)                                 |
| `/bookings`                               | [page source](<../apps/web/app/(workspace)/bookings/page.tsx>)                               |
| `/branches`                               | [page source](<../apps/web/app/(workspace)/branches/page.tsx>)                               |
| `/buses`                                  | [page source](<../apps/web/app/(workspace)/buses/page.tsx>)                                  |
| `/dashboard/activity`                     | [page source](<../apps/web/app/(workspace)/dashboard/activity/page.tsx>)                     |
| `/dashboard/agencies/[id]/edit`           | [page source](<../apps/web/app/(workspace)/dashboard/agencies/[id]/edit/page.tsx>)           |
| `/dashboard/agencies/[id]`                | [page source](<../apps/web/app/(workspace)/dashboard/agencies/[id]/page.tsx>)                |
| `/dashboard/agencies/new`                 | [page source](<../apps/web/app/(workspace)/dashboard/agencies/new/page.tsx>)                 |
| `/dashboard/agencies`                     | [page source](<../apps/web/app/(workspace)/dashboard/agencies/page.tsx>)                     |
| `/dashboard/agents/[id]/edit`             | [page source](<../apps/web/app/(workspace)/dashboard/agents/[id]/edit/page.tsx>)             |
| `/dashboard/agents/[id]`                  | [page source](<../apps/web/app/(workspace)/dashboard/agents/[id]/page.tsx>)                  |
| `/dashboard/agents/new`                   | [page source](<../apps/web/app/(workspace)/dashboard/agents/new/page.tsx>)                   |
| `/dashboard/agents`                       | [page source](<../apps/web/app/(workspace)/dashboard/agents/page.tsx>)                       |
| `/dashboard/billing`                      | [page source](<../apps/web/app/(workspace)/dashboard/billing/page.tsx>)                      |
| `/dashboard/billing/setup`                | [page source](<../apps/web/app/(workspace)/dashboard/billing/setup/page.tsx>)                |
| `/dashboard/bookings/[id]/edit`           | [page source](<../apps/web/app/(workspace)/dashboard/bookings/[id]/edit/page.tsx>)           |
| `/dashboard/bookings/[id]`                | [page source](<../apps/web/app/(workspace)/dashboard/bookings/[id]/page.tsx>)                |
| `/dashboard/bookings/find`                | [page source](<../apps/web/app/(workspace)/dashboard/bookings/find/page.tsx>)                |
| `/dashboard/bookings/new`                 | [page source](<../apps/web/app/(workspace)/dashboard/bookings/new/page.tsx>)                 |
| `/dashboard/bookings`                     | [page source](<../apps/web/app/(workspace)/dashboard/bookings/page.tsx>)                     |
| `/dashboard/branches/[id]/edit`           | [page source](<../apps/web/app/(workspace)/dashboard/branches/[id]/edit/page.tsx>)           |
| `/dashboard/branches/[id]`                | [page source](<../apps/web/app/(workspace)/dashboard/branches/[id]/page.tsx>)                |
| `/dashboard/branches/new`                 | [page source](<../apps/web/app/(workspace)/dashboard/branches/new/page.tsx>)                 |
| `/dashboard/branches`                     | [page source](<../apps/web/app/(workspace)/dashboard/branches/page.tsx>)                     |
| `/dashboard/buses/[id]/edit`              | [page source](<../apps/web/app/(workspace)/dashboard/buses/[id]/edit/page.tsx>)              |
| `/dashboard/buses/[id]`                   | [page source](<../apps/web/app/(workspace)/dashboard/buses/[id]/page.tsx>)                   |
| `/dashboard/buses/new`                    | [page source](<../apps/web/app/(workspace)/dashboard/buses/new/page.tsx>)                    |
| `/dashboard/buses`                        | [page source](<../apps/web/app/(workspace)/dashboard/buses/page.tsx>)                        |
| `/dashboard/cancellations/[id]/edit`      | [page source](<../apps/web/app/(workspace)/dashboard/cancellations/[id]/edit/page.tsx>)      |
| `/dashboard/cancellations/[id]`           | [page source](<../apps/web/app/(workspace)/dashboard/cancellations/[id]/page.tsx>)           |
| `/dashboard/customers/[id]/edit`          | [page source](<../apps/web/app/(workspace)/dashboard/customers/[id]/edit/page.tsx>)          |
| `/dashboard/customers/[id]`               | [page source](<../apps/web/app/(workspace)/dashboard/customers/[id]/page.tsx>)               |
| `/dashboard/customers/new`                | [page source](<../apps/web/app/(workspace)/dashboard/customers/new/page.tsx>)                |
| `/dashboard/customers`                    | [page source](<../apps/web/app/(workspace)/dashboard/customers/page.tsx>)                    |
| `/dashboard/data`                         | [page source](<../apps/web/app/(workspace)/dashboard/data/page.tsx>)                         |
| `/dashboard/data/rows/[id]`               | [page source](<../apps/web/app/(workspace)/dashboard/data/rows/[id]/page.tsx>)               |
| `/dashboard/drivers/[id]/edit`            | [page source](<../apps/web/app/(workspace)/dashboard/drivers/[id]/edit/page.tsx>)            |
| `/dashboard/drivers/[id]`                 | [page source](<../apps/web/app/(workspace)/dashboard/drivers/[id]/page.tsx>)                 |
| `/dashboard/drivers/new`                  | [page source](<../apps/web/app/(workspace)/dashboard/drivers/new/page.tsx>)                  |
| `/dashboard/drivers`                      | [page source](<../apps/web/app/(workspace)/dashboard/drivers/page.tsx>)                      |
| `/dashboard/extra`                        | [page source](<../apps/web/app/(workspace)/dashboard/extra/page.tsx>)                        |
| `/dashboard/finance/ledger/[id]`          | [page source](<../apps/web/app/(workspace)/dashboard/finance/ledger/[id]/page.tsx>)          |
| `/dashboard/finance`                      | [page source](<../apps/web/app/(workspace)/dashboard/finance/page.tsx>)                      |
| `/dashboard/home`                         | [page source](<../apps/web/app/(workspace)/dashboard/home/page.tsx>)                         |
| `/dashboard/notifications`                | [page source](<../apps/web/app/(workspace)/dashboard/notifications/page.tsx>)                |
| `/dashboard/operators/[name]/edit`        | [page source](<../apps/web/app/(workspace)/dashboard/operators/[name]/edit/page.tsx>)        |
| `/dashboard/operators/[name]`             | [page source](<../apps/web/app/(workspace)/dashboard/operators/[name]/page.tsx>)             |
| `/dashboard/operators/add`                | [page source](<../apps/web/app/(workspace)/dashboard/operators/add/page.tsx>)                |
| `/dashboard/operators/buses`              | [page source](<../apps/web/app/(workspace)/dashboard/operators/buses/page.tsx>)              |
| `/dashboard/operators`                    | [page source](<../apps/web/app/(workspace)/dashboard/operators/page.tsx>)                    |
| `/dashboard`                              | [page source](<../apps/web/app/(workspace)/dashboard/page.tsx>)                              |
| `/dashboard/privacy`                      | [page source](<../apps/web/app/(workspace)/dashboard/privacy/page.tsx>)                      |
| `/dashboard/profile`                      | [page source](<../apps/web/app/(workspace)/dashboard/profile/page.tsx>)                      |
| `/dashboard/roles/[id]/edit`              | [page source](<../apps/web/app/(workspace)/dashboard/roles/[id]/edit/page.tsx>)              |
| `/dashboard/roles/[id]`                   | [page source](<../apps/web/app/(workspace)/dashboard/roles/[id]/page.tsx>)                   |
| `/dashboard/roles/members/[id]/edit`      | [page source](<../apps/web/app/(workspace)/dashboard/roles/members/[id]/edit/page.tsx>)      |
| `/dashboard/roles/members/[id]`           | [page source](<../apps/web/app/(workspace)/dashboard/roles/members/[id]/page.tsx>)           |
| `/dashboard/roles/new`                    | [page source](<../apps/web/app/(workspace)/dashboard/roles/new/page.tsx>)                    |
| `/dashboard/roles`                        | [page source](<../apps/web/app/(workspace)/dashboard/roles/page.tsx>)                        |
| `/dashboard/routes/[id]/edit`             | [page source](<../apps/web/app/(workspace)/dashboard/routes/[id]/edit/page.tsx>)             |
| `/dashboard/routes/[id]`                  | [page source](<../apps/web/app/(workspace)/dashboard/routes/[id]/page.tsx>)                  |
| `/dashboard/routes/new`                   | [page source](<../apps/web/app/(workspace)/dashboard/routes/new/page.tsx>)                   |
| `/dashboard/routes`                       | [page source](<../apps/web/app/(workspace)/dashboard/routes/page.tsx>)                       |
| `/dashboard/seat-layout`                  | [page source](<../apps/web/app/(workspace)/dashboard/seat-layout/page.tsx>)                  |
| `/dashboard/settings`                     | [page source](<../apps/web/app/(workspace)/dashboard/settings/page.tsx>)                     |
| `/dashboard/stops/[id]/edit`              | [page source](<../apps/web/app/(workspace)/dashboard/stops/[id]/edit/page.tsx>)              |
| `/dashboard/stops/[id]`                   | [page source](<../apps/web/app/(workspace)/dashboard/stops/[id]/page.tsx>)                   |
| `/dashboard/stops/new`                    | [page source](<../apps/web/app/(workspace)/dashboard/stops/new/page.tsx>)                    |
| `/dashboard/superadmin`                   | [page source](<../apps/web/app/(workspace)/dashboard/superadmin/page.tsx>)                   |
| `/dashboard/team/[id]/edit`               | [page source](<../apps/web/app/(workspace)/dashboard/team/[id]/edit/page.tsx>)               |
| `/dashboard/team/[id]`                    | [page source](<../apps/web/app/(workspace)/dashboard/team/[id]/page.tsx>)                    |
| `/dashboard/team/new`                     | [page source](<../apps/web/app/(workspace)/dashboard/team/new/page.tsx>)                     |
| `/dashboard/team`                         | [page source](<../apps/web/app/(workspace)/dashboard/team/page.tsx>)                         |
| `/dashboard/team/roles/[id]/edit`         | [page source](<../apps/web/app/(workspace)/dashboard/team/roles/[id]/edit/page.tsx>)         |
| `/dashboard/team/roles/[id]`              | [page source](<../apps/web/app/(workspace)/dashboard/team/roles/[id]/page.tsx>)              |
| `/dashboard/team/roles/members/[id]/edit` | [page source](<../apps/web/app/(workspace)/dashboard/team/roles/members/[id]/edit/page.tsx>) |
| `/dashboard/team/roles/members/[id]`      | [page source](<../apps/web/app/(workspace)/dashboard/team/roles/members/[id]/page.tsx>)      |
| `/dashboard/team/roles/new`               | [page source](<../apps/web/app/(workspace)/dashboard/team/roles/new/page.tsx>)               |
| `/dashboard/team/roles`                   | [page source](<../apps/web/app/(workspace)/dashboard/team/roles/page.tsx>)                   |
| `/dashboard/trips/[id]/edit`              | [page source](<../apps/web/app/(workspace)/dashboard/trips/[id]/edit/page.tsx>)              |
| `/dashboard/trips/[id]`                   | [page source](<../apps/web/app/(workspace)/dashboard/trips/[id]/page.tsx>)                   |
| `/dashboard/trips/new`                    | [page source](<../apps/web/app/(workspace)/dashboard/trips/new/page.tsx>)                    |
| `/dashboard/trips`                        | [page source](<../apps/web/app/(workspace)/dashboard/trips/page.tsx>)                        |
| `/drivers`                                | [page source](<../apps/web/app/(workspace)/drivers/page.tsx>)                                |
| `/finance`                                | [page source](<../apps/web/app/(workspace)/finance/page.tsx>)                                |
| `/profile`                                | [page source](<../apps/web/app/(workspace)/profile/page.tsx>)                                |
| `/routes/[id]`                            | [page source](<../apps/web/app/(workspace)/routes/[id]/page.tsx>)                            |
| `/routes`                                 | [page source](<../apps/web/app/(workspace)/routes/page.tsx>)                                 |
| `/seat-layout`                            | [page source](<../apps/web/app/(workspace)/seat-layout/page.tsx>)                            |
| `/settings`                               | [page source](<../apps/web/app/(workspace)/settings/page.tsx>)                               |
| `/superadmin`                             | [page source](<../apps/web/app/(workspace)/superadmin/page.tsx>)                             |
| `/trips/[id]`                             | [page source](<../apps/web/app/(workspace)/trips/[id]/page.tsx>)                             |
| `/trips`                                  | [page source](<../apps/web/app/(workspace)/trips/page.tsx>)                                  |
| `/auth/forgot-password`                   | [page source](../apps/web/app/auth/forgot-password/page.tsx)                                 |
| `/auth/invite/[token]`                    | [page source](../apps/web/app/auth/invite/[token]/page.tsx)                                  |
| `/auth/login`                             | [page source](../apps/web/app/auth/login/page.tsx)                                           |
| `/auth/onboarding`                        | [page source](../apps/web/app/auth/onboarding/page.tsx)                                      |
| `/auth/register`                          | [page source](../apps/web/app/auth/register/page.tsx)                                        |
| `/auth/verify-email`                      | [page source](../apps/web/app/auth/verify-email/page.tsx)                                    |
| `/billing`                                | [page source](../apps/web/app/billing/page.tsx)                                              |
| `/contact`                                | [page source](../apps/web/app/contact/page.tsx)                                              |
| `/faq`                                    | [page source](../apps/web/app/faq/page.tsx)                                                  |
| `/features/[slug]`                        | [page source](../apps/web/app/features/[slug]/page.tsx)                                      |
| `/features`                               | [page source](../apps/web/app/features/page.tsx)                                             |
| `/guides/[slug]`                          | [page source](../apps/web/app/guides/[slug]/page.tsx)                                        |
| `/guides`                                 | [page source](../apps/web/app/guides/page.tsx)                                               |
| `/newsletter/confirm`                     | [page source](../apps/web/app/newsletter/confirm/page.tsx)                                   |
| `/newsletter/unsubscribe`                 | [page source](../apps/web/app/newsletter/unsubscribe/page.tsx)                               |
| `/onboaridng`                             | [page source](../apps/web/app/onboaridng/page.tsx)                                           |
| `/`                                       | [page source](../apps/web/app/page.tsx)                                                      |
| `/pricing`                                | [page source](../apps/web/app/pricing/page.tsx)                                              |
| `/privacy`                                | [page source](../apps/web/app/privacy/page.tsx)                                              |
| `/privacy/request`                        | [page source](../apps/web/app/privacy/request/page.tsx)                                      |
| `/privacy-policy`                         | [page source](../apps/web/app/privacy-policy/page.tsx)                                       |
| `/pub-ticket/[id]`                        | [page source](../apps/web/app/pub-ticket/[id]/page.tsx)                                      |
| `/pub-trip/[id]`                          | [page source](../apps/web/app/pub-trip/[id]/page.tsx)                                        |
| `/terms`                                  | [page source](../apps/web/app/terms/page.tsx)                                                |
| `/terms-and-conditions`                   | [page source](../apps/web/app/terms-and-conditions/page.tsx)                                 |
| `/ticket/[pnr]`                           | [page source](../apps/web/app/ticket/[pnr]/page.tsx)                                         |
| `/trip/[tripCode]`                        | [page source](../apps/web/app/trip/[tripCode]/page.tsx)                                      |
