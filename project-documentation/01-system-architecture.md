# Traos | System architecture

Technical reference for the current multi-tenant implementation: stack, layers, persistence, authentication, APIs, configuration and deployment. Snapshot: 21 December 2026. Read with [system flow](02-system-flow.md), [modules](03-modules-and-features.md), and [roles](04-roles-and-ownership.md).

Detailed forward, conditional, back/cancel/backdrop and recovery paths are in [Complete module flows](05-module-flows.md); [review findings](REVIEW-REPORT.md) records source-confirmed corrections.

## 1. System purpose and boundaries

Traos supports travel agencies operating branches, employees, buses, drivers, reusable routes, transport departures and tour packages. Employees create passenger bookings; finance records collections, cancellations, refunds, commissions and settlements. The platform separately manages agency subscriptions and cross-agency oversight.

The implementation is a Bun/TypeScript monorepo with a Next.js web application and an Express API sharing PostgreSQL through Prisma. Tenancy is logical within one database. Agency and branch ownership are checked by application middleware and services; a database connection alone does not establish authorization.

Passenger collections are manually recorded financial events. Razorpay is integrated for the agency's subscription to Traos. Public share views expose constrained ticket/brochure data; they do not provide an unauthenticated passenger checkout.

## 2. Stack

Versions below are declarations in repository manifests, not a claim about the software installed on the production host. `bun.lock` is the reproducible dependency snapshot.

| Layer              | Repository technology                                                                                                                                 |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime/workspaces | Bun 1.3.6; TypeScript; `apps/*` and `packages/*`; Node.js 24 in CI/deployment prerequisites                                                           |
| Web                | Next.js 16.4.6 App Router; React/React DOM ^19.2.8; TypeScript ~6.0.2                                                                                 |
| UI                 | Project styles and shadcn-style primitives; CVA, clsx, tailwind-merge; Lucide; Framer Motion, GSAP, Three.js/React Three Fiber for visual experiences |
| API                | Express ^5.1.0; TypeScript ^6.0.3; Zod validation                                                                                                     |
| Database           | PostgreSQL/Supabase PostgreSQL; Prisma and Prisma Client ^7.10.1; `@prisma/adapter-pg`                                                                |
| Authentication     | `jose` JWT, persisted sessions, Bun Argon2id passwords; customer account MFA/challenges; separate password-based admin login and reauthentication     |
| HTTP controls      | Helmet, CORS, same-origin mutation checks, rate limits, no-store responses, scoped authorization                                                      |
| Messaging          | ReLoop email; web-push/VAPID; configured HTTP SMS and WhatsApp adapters                                                                               |
| Billing            | Server-side Razorpay integration and durable database-backed jobs                                                                                     |
| Exports            | ExcelJS; browser jsPDF/html2canvas and API report exports, according to feature                                                                       |
| Tooling            | Bun tests, ESLint, Prettier, GitHub Actions, Prisma CLI; PM2/Nginx release scripts                                                                    |

Sources: [root manifest](../package.json), [API manifest](../apps/api/package.json), [web manifest](../apps/web/package.json).

## 3. Layered architecture

```mermaid
flowchart TB
  U["Agency staff and platform administrators"] --> W["Next.js App Router"]
  V["Public visitors and share recipients"] --> W
  W --> C["Feature components and credentialed API client"]
  C --> A["Express middleware and mounted routers"]
  A --> CT["Controllers: parse and validate HTTP input"]
  CT --> S["Services: tenant policy and business rules"]
  S --> P["Prisma Client with PostgreSQL adapter"]
  P --> DB[("PostgreSQL")]
  SH["Shared contracts and standard permissions"] -.-> C
  SH -.-> S
  WK["API background timers"] --> S
  S --> RP["Razorpay subscription API"]
  S --> EM["ReLoop and configured delivery providers"]
  S --> FS["Persistent bus image directory"]
  S --> ST["Public Supabase branding bucket"]
```

Route files are thin HTTP entry points. Controllers validate request data and return response envelopes. Services enforce ownership, calculate values, and perform Prisma reads/transactions. This is primarily service-to-Prisma architecture; it does not have a mandatory separate repository class for every model.

Browser navigation and route layouts improve the user experience, while server checks remain authoritative. Cross-application contract definitions live in `packages/shared/src`; standard role labels and permissions are in `team-access.ts`.

## 4. Folder map

```text
Traos/
  apps/api/src/
    app.ts                  Middleware order and router mounting
    server.ts               Database startup checks, timers and listen
    config/                 Environment, Prisma adapter, performance context
    routes/                 Express HTTP registrations
    controllers/            Request validation and response handling
    middleware/             Auth, tenant policy, CSRF, limits, audit, errors
    services/               Booking, transport, finance, billing, security, jobs
    types/                  Auth context and Express extensions
    utils/                  Cookies, errors and response helpers
  apps/api/tests/           Integration and service tests
  apps/web/app/             Public, auth, workspace and platform route trees
  apps/web/src/features/    Feature-specific UI and API calls
  apps/web/src/ui/          Workspace navigation and shared UI
  apps/web/src/lib/         API origin, server requests and other helpers
  apps/web/public/          Public assets and notification service worker
  apps/web/tests/           UI, behavior and security tests
  packages/shared/src/     Shared contracts, ticket and role definitions
  prisma/                  Schema, migrations and development seeds
  scripts/                 Bootstrap, audits, route/release gates, diagnostics
  deploy/hostinger/        Release, rollback, runtime role and Nginx templates
  docs/                    Existing focused engineering/runbook references
  md/                      Historical screen and module notes
  project-documentation/   This documentation library
```

## 5. Data architecture

### Tenant and identity graph

```mermaid
erDiagram
  Agency ||--o{ Branch : contains
  Agency ||--o{ User : employs
  Branch o|--o{ User : primary_branch
  Role ||--o{ User : assigned
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : included
  User ||--o{ Session : signs_in
  Agency ||--o{ Trip : schedules
  Branch ||--o{ Trip : operates
  Route ||--o{ Trip : reused_by
  Route ||--o{ Stop : orders
  Stop ||--o{ BoardingPoint : offers
  Bus o|--o{ Trip : assigned
  Trip ||--o{ TripSeat : inventory
  Trip ||--o{ Booking : receives
  Booking ||--o{ BookingPassenger : contains
  Booking ||--o{ PaymentRecord : collects
  Booking ||--o{ RefundRecord : refunds
  Agency ||--o| Subscription : subscribes
```

This is a conceptual subset of the schema. A user's `branchIds` and a trip's branch assignment arrays supplement primary branch relations; an array entry is not another Prisma foreign-key relation in this diagram. Tours can be capacity-based and need not behave like a seat-mapped bus departure.

### Model groups

| Domain            | Principal models                                                                                                                                             | Ownership and integrity                                                                        |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- |
| Identity          | User, Role, Permission, RolePermission, Session, Invitation, EmailVerificationToken, PasswordResetOtp                                                        | Role/tenant and session rechecked; standard grants from shared code, custom grants from DB     |
| Personal/security | UserPersonalDetails, UserDocument, AccountMfa, AccountSecurityChallenge, AdminCredential, AdminChallenge, AdminRateLimit, AdminAuthEvent, SecurityEvent      | User or platform security context; documents contain private binary data                       |
| Tenant setup      | Agency, Branch                                                                                                                                               | Agency root; branches belong to an agency; composite relations bind tenant identity            |
| Transport         | Bus, BusSeatLayout, Operator, Driver, Route, Stop, BoardingPoint                                                                                             | Agency ownership and applicable branch checks; historical references constrain deletion        |
| Scheduling        | Trip, TripDraft, TripItineraryStop, TripPrice                                                                                                                | Transport and tour types; dates, recurrence/series metadata, capacity and price categories     |
| Booking           | TripSeat, TourHold, Booking, BookingPassenger, Customer                                                                                                      | Atomic holds/confirmation and tenant checks; customer profile distinct from passenger snapshot |
| Finance           | FinanceSettings, CancellationTier, PaymentRecord, RefundRecord, BookingCancellation, AgentCommission, Settlement, CommissionSettlementBooking, FinanceLedger | Persisted calculations and posting history; money must follow finance services                 |
| Messaging         | NotificationPreference, NotificationTestCooldown, Notification, BrowserPushSubscription, NotificationDelivery                                                | User, session, channel and category rules; durable delivery history                            |
| Billing           | Subscription, SubscriptionInvoice, BillingPlan, BillingPrice, BillingAttempt, BillingWebhookEvent, BillingJob                                                | Agency access periods, provider references, price versions, retries and reconciliation         |
| Governance/public | PrivacyRequest, AuditLog, NewsletterSubscriber, ContactInquiry, CancellationRequest                                                                          | Reviewed requests, traceable mutations, consent and inquiry workflows                          |

### Concurrency and historical integrity

Transport booking holds and confirmation lock affected `TripSeat` rows in database transactions. Tour booking locks the `Trip` row and checks passenger counts and unexpired quantity holds. The database decision is authoritative when two staff members compete for the same inventory.

Bookings snapshot commercial/passenger details. Payment, refund, cancellation, commission and settlement records preserve financial history. Soft-deleted referenced entities may become nonrestorable stubs after retention rather than being removed from history. Agency owner changes use a transaction and an agency-row lock to preserve at least one active owner.

The schema includes tenant indexes, unique keys, composite tenant relations, purge indexes and branch-array GIN indexing. Consult the schema and migrations before proposing an index change; a documentation diagram is not an exact SQL schema.

Sources: [schema](../prisma/schema.prisma), [booking service](../apps/api/src/services/booking.service.ts), [tour booking service](../apps/api/src/services/tour-booking.service.ts), [team policy](../apps/api/src/services/team-policy.ts).

## 6. HTTP request and security layers

The registration order in [app.ts](../apps/api/src/app.ts) matters:

1. Disable `x-powered-by`, trust loopback proxy, apply Helmet and compression.
2. Serve `/bus-assets` with immutable caching, no directory indexes and cross-origin resource policy for images. This public static mount precedes the API no-store middleware.
3. Apply configured credentialed CORS; mark subsequent responses no-store and noindex.
4. Register the Razorpay webhook with webhook rate limiting and raw JSON bytes before general JSON parsing and same-origin middleware.
5. Apply general `/api` rate limiting, same-origin mutation checks and a 2 MB JSON parser.
6. Attach platform mutation auditing and request/performance logging.
7. Mount public and protected routers, then not-found and error handlers.

Protected operations then compose authentication, billing access, the platform mutation boundary, role/permission checks, validation and service-level tenant checks. Some routers use broad path-level authentication; services enforce additional authorization. Same-origin checks apply to unsafe methods with ambient session/challenge cookies and all dedicated admin-auth mutations; ordinary cookie-free requests are not checked by this middleware. The generated endpoint list records registrations, not a proof of effective access.

API logs use route patterns rather than record identifiers. Slow database logging records duration without SQL/parameters. `PERF_DIAGNOSTICS=1` adds request query metrics. General rate limits are process-local; adding API processes changes effective capacity and requires operational review.

## 7. Authentication and sessions

`traos_session` is the normal HTTP-only cookie with `SameSite=Lax`, `Secure` in production, and optional configured domain. Its normal cookie lifetime is 86,400 seconds. Dedicated admin sessions use `traos_admin_session` and a challenge cookie with stricter SameSite behavior. JWT validation is combined with persisted session/user checks, not accepted as a standalone long-lived permission grant.

The API selects the admin realm for platform/admin paths or the explicit admin realm header, and otherwise uses the customer session or permitted fallback. Bearer token support exists for the normal realm. Active account and email-verification checks occur during authentication. Customer MFA, password and email changes have challenge endpoints. Dedicated platform login currently accepts a verified active Super Admin email/password and creates a four-hour admin session, with a 15-minute inactivity limit. Admin password changes and session revocation require password reauthentication within five minutes. The old admin MFA enroll/verify pages redirect to login; mounted admin routes do not enforce MFA.

The platform role bypasses ordinary permission membership but is still subject to an explicit mutation allowlist. Consequently a Super Admin can inspect cross-agency operations without receiving unrestricted permission to create passenger bookings or change tenant finance.

Billing blocks operations for `SETUP_REQUIRED` and `RESTRICTED`; recovery endpoints remain available. `PREVIEW`, `LEGACY`, `TRIAL`, `ACTIVE` and `GRACE` allow operations under the current policy. See [system flow](02-system-flow.md) for the source-defined state ordering.

Sources: [authentication middleware](../apps/api/src/middleware/auth.ts), [auth service](../apps/api/src/services/auth.service.ts), [cookies](../apps/api/src/utils/cookies.ts), [billing policy](../apps/api/src/services/billing-policy.ts), [admin security runbook](../docs/super-admin-security.md).

## 8. API organization and response contracts

All Express business APIs are under `/api`. `/bus-assets` is a separate static path. Next.js owns `/api/india-cities`; the production proxy must route that exception to Next.js before its general API location.

| API family                                                                      | Responsibility                                                                 | Route source                                         |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ---------------------------------------------------- |
| `/health`, `/contact`, `/newsletter`, public share routes                       | Health, inquiry, newsletter, constrained shared views                          | health/contact/newsletter/public-share routers       |
| `/auth`, `/super-admin/auth`                                                    | Account, verification, MFA, invitation, security and platform sessions         | auth/admin-auth routers                              |
| `/tenants`, `/agencies`, `/branches`, `/agents`, `/dashboard/summary`           | Tenant discovery and management                                                | tenant/management routers                            |
| `/buses`, `/drivers`, `/operators`, `/routes`, `/stops`, `/trips`, `/transport` | Transport CRUD, media, layouts, drafts, recurrence, restore/delete preview     | transport router and layout routes in booking router |
| `/bookings`, `/customers`                                                       | Search, seats, holds, confirmation, PNR and customer records                   | booking router; overlapping finance/stage4 routes    |
| `/finance` and booking finance paths                                            | Payments, cancellations, refunds, commissions, settlements, reports and ledger | finance router                                       |
| `/billing`, `/admin/billing`, `/webhooks/razorpay`, `/subscription`             | Published offers, checkout, provider events, subscriptions/invoices            | billing router; app webhook; stage4 router           |
| `/notifications`, `/notifications/push`                                         | Inbox/preferences and session-bound device registration                        | stage4/push routers                                  |
| `/agency/roles`, `/agency/settings`, `/audit-logs`, `/cancellation-requests`    | Agency customization, role administration and review                           | roles/stage4 routers                                 |
| Privacy, platform reports, user documents, bulk, global search                  | Governance, cross-agency reporting, private documents and utilities            | dedicated routers                                    |

Successful handlers generally return `success: true` with handler-specific `data` and optional metadata/message. List shapes and export content types vary by controller. Errors use the following envelope; unexpected server errors are sanitized:

```json
{
  "success": false,
  "error": {
    "code": "FORBIDDEN",
    "message": "You do not have permission to perform this action"
  }
}
```

Common statuses include 400 validation failure, 401 invalid/missing session, 402 subscription restriction, 403 forbidden, 404 missing resource, 409 inventory/business conflict, 429 rate limited, and sanitized 5xx errors. A client should use the error code and status rather than infer success from an HTTP transport completing.

The complete static registration inventory is generated in Appendix A from current route files and app mounting prefixes. Request field schemas and effective policy remain in controllers/services; this is not an OpenAPI specification.

## 9. Environment and configuration

Never store real credentials in this library. Use [API example configuration](../apps/api/.env.example), [web example configuration](../apps/web/.env.example) and [the production runbook](../VPS_SETUP.md).

| Group                  | Variables                                                                                                               | Meaning                                                                                                                                            |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Core API               | `NODE_ENV`, `PORT`, `WEB_URL`, `CORS_ORIGIN`, `JWT_SECRET`, `COOKIE_DOMAIN`                                             | Runtime, trusted origin and session signing; JWT secret minimum 32 characters                                                                      |
| Database               | `DATABASE_URL`, `DIRECT_URL`                                                                                            | Runtime database URL and migration/direct connection; Prisma config governs migration loading                                                      |
| Pool/diagnostics       | `DB_POOL_MAX`, `DB_CONNECTION_TIMEOUT_MS`, `DB_SLOW_QUERY_MS`, `PERF_DIAGNOSTICS`                                       | Defaults: pool 10, connection wait 10,000 ms, slow query 500 ms                                                                                    |
| Platform security      | `ADMIN_MFA_ENCRYPTION_KEY`                                                                                              | 64 hexadecimal characters; production-required configuration also used by customer MFA secret encryption; current admin login does not enforce MFA |
| Email/contact          | `RELOOP_API_KEY`, `MAIL_FROM`, `AUTH_MAIL_FROM`, `CONTACT_EMAIL`                                                        | Verified senders and inquiry destination; required in production                                                                                   |
| Bus images             | `BUS_UPLOAD_DIR`, `BUS_ASSET_PUBLIC_BASE_URL`                                                                           | Persistent local image directory; public API origin for separate-origin hosting                                                                    |
| Browser push           | `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_CONTACT`                                                       | VAPID/browser delivery; private key stays on API                                                                                                   |
| Agency subscriptions   | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`                                                     | Matching test/live provider credentials; configured offers required for self-service signup                                                        |
| Other delivery/storage | `SMS_PROVIDER_URL`, `SMS_PROVIDER_TOKEN`, `WHATSAPP_PROVIDER_URL`, `WHATSAPP_PROVIDER_TOKEN`, Supabase storage settings | Configured SMS/WhatsApp adapters and public Supabase agency logo/signature storage; real integration acceptance still required                     |
| Web                    | `NEXT_PUBLIC_API_URL`, `API_INTERNAL_URL`, `NEXT_PUBLIC_SITE_URL`, `SEO_INDEXABLE`, `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`      | Public API prefix, internal server origin, canonical site, indexing and analytics                                                                  |

Production validation requires HTTPS web origin, runtime DB TLS with `sslmode=verify-full` and a CA path, and verified production sender configuration. The environment schema calls `DATABASE_URL` optional outside production, but Prisma initialization still requires it to start the API. SMS/WhatsApp pair/HTTPS checks are commented out in the current environment validator; provider readiness needs explicit acceptance.

## 10. Development and quality workflow

```bash
bun install --frozen-lockfile
bun run prisma:generate
bun run dev
```

Configure local environment files before starting. Web defaults to port 3000 and API to 4000. Use `prisma:migrate`, `prisma:seed` and `prisma:seed:demo` against development databases only. The production platform owner is created separately with `platform:bootstrap` and operator-supplied credentials.

| Command                                                 | Purpose                                                                           |
| ------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `bun run typecheck`                                     | API/web static type checking                                                      |
| `bun run lint` / `bun run format:check`                 | Source/style checks; existing repository-wide backlog is recorded in launch notes |
| `bun run test`                                          | API unit tests and selected integration fixtures                                  |
| `bun run test:security-web` / `bun run test:public-web` | Web authorization and public experience tests                                     |
| `bun run test:security-db`                              | Tenant integration checks; requires isolated PostgreSQL setup                     |
| `bun run prisma:validate` / `bun run build`             | Schema validation and production build                                            |
| `bun run security:routes`                               | Refresh/check static route security inventory                                     |
| `bun run security:supabase-audit --strict`              | Read-only target-role/database audit                                              |
| `bun run security:release-gate`                         | Enforce recorded external release evidence                                        |
| `bun run i18n:check`                                    | Translation coverage audit                                                        |

The [CI workflow](../.github/workflows/security.yml) runs tests, typechecking, changed-source linting/formatting, Prisma validation, build, dependency audit, and a separate disposable PostgreSQL tenant job. Existing launch notes report historical results; this documentation task only validates its own artifacts.

## 11. Production topology and recovery

```mermaid
flowchart LR
  B["HTTPS browser"] --> N["Nginx: public 443"]
  N -->|"Pages and india-cities API"| W["PM2 travos-web: 127.0.0.1:3105"]
  N -->|"Other API and bus-assets"| A["PM2 travos-api: 127.0.0.1:4105"]
  A -->|"Verified TLS runtime role"| D[("Supabase PostgreSQL")]
  A --> S["Shared persistent bus-assets"]
  A --> E["Razorpay and messaging providers"]
  R["Immutable releases"] --> C["current symlink"]
  C -.-> W
  C -.-> A
```

The intended public origin is `https://traos.digoltech.com`. Production web requests already include `/api`, so build with `NEXT_PUBLIC_API_URL=` empty. PM2 retains the historical names `travos-web` and `travos-api`. The release layout separates immutable code, shared runtime configuration, a migration-only credential and persistent images.

The deploy script installs frozen dependencies, generates Prisma Client, checks types/builds, deploys migrations, switches the release symlink, reloads services and checks local health. Application rollback changes the release symlink; it does not undo migrations. Rehearse migrations and compatible rollback on isolated staging with an externally restorable backup.

API startup connects and queries PostgreSQL, checks expected client delegates and required tables, then starts hold cleanup, billing/delivery jobs and soft-delete purge. `/api/health` is a basic process response, not proof of provider delivery or full schema compatibility after startup.

Operations should monitor API failures/latency, 429s, DB connections, failed jobs, purge backlog, PM2 restarts, disk use, TLS expiry and backups. The [launch readiness report](../docs/launch-readiness.md) requires real provider, restore, rollback, security and live host evidence before paid public launch.

Sources: [VPS setup](../VPS_SETUP.md), [PM2 configuration](../ecosystem.config.js), [deploy script](../deploy/hostinger/deploy-release.sh), [rollback](../deploy/hostinger/rollback.sh), [security deployment](../docs/security-deployment.md), [server startup](../apps/api/src/server.ts).

<!-- GENERATED-APPENDICES -->

## Appendix A. Static API registration inventory

Generated from the working tree at export time; baseline commit `e0f6a2bf23439bad83017d7bb5d6c8c096fdf297`. Includes 220 explicit Express method/path registrations across 20 route files plus direct app routes. Static parsing does not expand aliases or prove authorization, request schemas, runtime reachability or response contracts. Public static assets and the Next.js location handler are separate.

### admin-auth

Source: [routes](../apps/api/src/routes/admin-auth.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                                   |
| ------ | ---------------------------------------------- |
| PUT    | `/api/super-admin/auth/walkthrough`            |
| POST   | `/api/super-admin/auth/login`                  |
| POST   | `/api/super-admin/auth/forgot-password`        |
| POST   | `/api/super-admin/auth/forgot-password/verify` |
| POST   | `/api/super-admin/auth/forgot-password/reset`  |
| GET    | `/api/super-admin/auth/me`                     |
| POST   | `/api/super-admin/auth/logout`                 |
| GET    | `/api/super-admin/auth/security`               |
| POST   | `/api/super-admin/auth/reauth`                 |
| POST   | `/api/super-admin/auth/password`               |
| DELETE | `/api/super-admin/auth/sessions/:id`           |
| PATCH  | `/api/super-admin/auth/profile`                |
| GET    | `/api/super-admin/auth/service-status`         |

### auth

Source: [routes](../apps/api/src/routes/auth.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                             |
| ------ | ---------------------------------------- |
| POST   | `/api/auth/login`                        |
| POST   | `/api/auth/login/mfa`                    |
| POST   | `/api/auth/register`                     |
| POST   | `/api/auth/forgot-password`              |
| POST   | `/api/auth/forgot-password/verify`       |
| POST   | `/api/auth/forgot-password/reset`        |
| POST   | `/api/auth/verify-email`                 |
| POST   | `/api/auth/verify-email/resend`          |
| GET    | `/api/auth/invitations/:token`           |
| POST   | `/api/auth/invitations/accept`           |
| GET    | `/api/auth/me`                           |
| PUT    | `/api/auth/walkthrough`                  |
| GET    | `/api/auth/profile`                      |
| PATCH  | `/api/auth/profile`                      |
| GET    | `/api/auth/security`                     |
| POST   | `/api/auth/security/email/start`         |
| POST   | `/api/auth/security/email/confirm`       |
| POST   | `/api/auth/security/password/start`      |
| POST   | `/api/auth/security/password/confirm`    |
| POST   | `/api/auth/security/mfa/start`           |
| POST   | `/api/auth/security/mfa/confirm`         |
| POST   | `/api/auth/security/mfa/disable/start`   |
| POST   | `/api/auth/security/mfa/disable/confirm` |
| POST   | `/api/auth/profile/email-change`         |
| POST   | `/api/auth/onboarding`                   |
| POST   | `/api/auth/logout`                       |

### billing

Source: [routes](../apps/api/src/routes/billing.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                |
| ------ | --------------------------- |
| GET    | `/api/billing/plans`        |
| GET    | `/api/billing`              |
| POST   | `/api/billing/checkout`     |
| POST   | `/api/billing/verify`       |
| POST   | `/api/billing/cancel`       |
| POST   | `/api/billing/reconcile`    |
| GET    | `/api/admin/billing/plans`  |
| POST   | `/api/admin/billing/plans`  |
| POST   | `/api/admin/billing/prices` |

### booking

Source: [routes](../apps/api/src/routes/booking.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                               |
| ------ | ------------------------------------------ |
| GET    | `/api/bookings/search`                     |
| GET    | `/api/customers`                           |
| GET    | `/api/customers/:id`                       |
| GET    | `/api/customers/:id/bookings`              |
| GET    | `/api/customers/:id/stats`                 |
| PATCH  | `/api/customers/:id`                       |
| DELETE | `/api/customers/:id`                       |
| POST   | `/api/customers`                           |
| GET    | `/api/bookings`                            |
| GET    | `/api/bookings/summary`                    |
| GET    | `/api/bookings/trips/:tripId/seats`        |
| GET    | `/api/bookings/tours/:tripId/availability` |
| POST   | `/api/bookings/tours/holds`                |
| DELETE | `/api/bookings/tours/holds/:token`         |
| POST   | `/api/bookings/tours`                      |
| POST   | `/api/bookings/holds`                      |
| DELETE | `/api/bookings/holds/:token`               |
| POST   | `/api/bookings`                            |
| GET    | `/api/bookings/pnr/:pnr`                   |
| GET    | `/api/bookings/discount-cap`               |
| PUT    | `/api/bookings/discount-cap`               |
| GET    | `/api/buses/:id/seat-layout`               |
| PUT    | `/api/buses/:id/seat-layout`               |

### bulk

Source: [routes](../apps/api/src/routes/bulk.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                 |
| ------ | ---------------------------- |
| GET    | `/api/bulk/:entity/template` |
| GET    | `/api/bulk/:entity/export`   |
| POST   | `/api/bulk/:entity/import`   |

### contact

Source: [routes](../apps/api/src/routes/contact.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path   |
| ------ | -------------- |
| POST   | `/api/contact` |

### finance

Source: [routes](../apps/api/src/routes/finance.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                           |
| ------ | -------------------------------------- |
| GET    | `/api/finance/people`                  |
| GET    | `/api/finance/settings`                |
| PUT    | `/api/finance/settings`                |
| GET    | `/api/finance/bookings/pnr/:pnr`       |
| GET    | `/api/bookings/:id/cancellation-quote` |
| POST   | `/api/bookings/:id/payments`           |
| POST   | `/api/bookings/:id/cancel`             |
| POST   | `/api/bookings/:id/refunds`            |
| POST   | `/api/finance/settlements`             |
| GET    | `/api/finance/commissions`             |
| GET    | `/api/finance/commissions/settlements` |
| POST   | `/api/finance/commissions/preview`     |
| POST   | `/api/finance/commissions/settlements` |
| GET    | `/api/finance/ledger`                  |
| GET    | `/api/finance/ledger/:id`              |
| GET    | `/api/finance/cancellations`           |
| GET    | `/api/finance/reports`                 |
| GET    | `/api/finance/reports/export/:format`  |

### global-search

Source: [routes](../apps/api/src/routes/global-search.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path  |
| ------ | ------------- |
| GET    | `/api/search` |

### health

Source: [routes](../apps/api/src/routes/health.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path       |
| ------ | ------------------ |
| GET    | `/api/health`      |
| GET    | `/api/health/live` |

### management

Source: [routes](../apps/api/src/routes/management.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                       |
| ------ | ---------------------------------- |
| POST   | `/api/agencies/:id/restore`        |
| POST   | `/api/branches/:id/restore`        |
| POST   | `/api/agents/:id/restore`          |
| GET    | `/api/dashboard/summary`           |
| GET    | `/api/agencies`                    |
| GET    | `/api/agencies/:id`                |
| POST   | `/api/agencies`                    |
| PATCH  | `/api/agencies/:id`                |
| DELETE | `/api/agencies/:id`                |
| GET    | `/api/agencies/:agencyId/branches` |
| GET    | `/api/branches/:id`                |
| POST   | `/api/agencies/:agencyId/branches` |
| PATCH  | `/api/branches/:id`                |
| DELETE | `/api/branches/:id`                |
| GET    | `/api/agencies/:agencyId/agents`   |
| GET    | `/api/agents/:id`                  |
| GET    | `/api/agents/:id/performance`      |
| POST   | `/api/agencies/:agencyId/agents`   |
| PATCH  | `/api/agents/:id`                  |
| DELETE | `/api/agents/:id`                  |

### newsletter

Source: [routes](../apps/api/src/routes/newsletter.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                  |
| ------ | ----------------------------- |
| POST   | `/api/newsletter/subscribe`   |
| POST   | `/api/newsletter/confirm`     |
| POST   | `/api/newsletter/unsubscribe` |

### platform-reports

Source: [routes](../apps/api/src/routes/platform-reports.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                    |
| ------ | ------------------------------- |
| GET    | `/api/admin/reports`            |
| GET    | `/api/admin/reports/export.csv` |
| GET    | `/api/admin/reports/options`    |

### privacy

Source: [routes](../apps/api/src/routes/privacy.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                       |
| ------ | ---------------------------------- |
| POST   | `/api/privacy/public-requests`     |
| POST   | `/api/privacy/requests`            |
| GET    | `/api/privacy/requests`            |
| POST   | `/api/privacy/requests/:id/review` |
| GET    | `/api/privacy/requests/:id/export` |

### public-share

Source: [routes](../apps/api/src/routes/public-share.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                  |
| ------ | ----------------------------- |
| GET    | `/api/public/tickets/:pnr`    |
| GET    | `/api/public/trips/:tripCode` |

### push

Source: [routes](../apps/api/src/routes/push.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                            |
| ------ | --------------------------------------- |
| GET    | `/api/notifications/push/config`        |
| POST   | `/api/notifications/push/subscriptions` |
| DELETE | `/api/notifications/push/subscriptions` |
| POST   | `/api/notifications/push/test`          |

### roles

Source: [routes](../apps/api/src/routes/roles.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                                |
| ------ | ------------------------------------------- |
| GET    | `/api/agency/roles`                         |
| POST   | `/api/agency/roles`                         |
| PATCH  | `/api/agency/roles/:id`                     |
| DELETE | `/api/agency/roles/:id`                     |
| POST   | `/api/agency/roles/:id/restore`             |
| PATCH  | `/api/agency/roles/users/:userId`           |
| POST   | `/api/agency/roles/users/:userId/customize` |

### stage4

Source: [routes](../apps/api/src/routes/stage4.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                                 |
| ------ | -------------------------------------------- |
| GET    | `/api/notifications`                         |
| GET    | `/api/notifications/preferences`             |
| PUT    | `/api/notifications/preferences`             |
| POST   | `/api/notifications/test-email`              |
| POST   | `/api/notifications/read-all`                |
| POST   | `/api/notifications/:id/read`                |
| POST   | `/api/notifications/:id/unread`              |
| DELETE | `/api/notifications/:id`                     |
| POST   | `/api/notifications/:id/restore`             |
| POST   | `/api/bookings/:id/cancellation-request`     |
| GET    | `/api/cancellation-requests`                 |
| POST   | `/api/cancellation-requests/:id/review`      |
| GET    | `/api/agency/settings`                       |
| PUT    | `/api/agency/settings`                       |
| POST   | `/api/agency/settings/assets`                |
| GET    | `/api/audit-logs`                            |
| GET    | `/api/subscription`                          |
| PUT    | `/api/subscription`                          |
| PUT    | `/api/admin/agencies/:agencyId/subscription` |
| GET    | `/api/admin/agencies/:agencyId/subscription` |
| GET    | `/api/subscription/invoices`                 |
| POST   | `/api/subscription/invoices`                 |
| POST   | `/api/subscription/invoices/:id/paid`        |

### tenant

Source: [routes](../apps/api/src/routes/tenant.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                                       |
| ------ | -------------------------------------------------- |
| GET    | `/api/tenants/:agencyId/access`                    |
| GET    | `/api/tenants/:agencyId/branches/:branchId/access` |

### transport

Source: [routes](../apps/api/src/routes/transport.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                                    |
| ------ | ----------------------------------------------- |
| GET    | `/api/transport/:resource/:id/deletion-preview` |
| POST   | `/api/transport/:resource/:id/delete`           |
| POST   | `/api/transport/:resource/:id/restore`          |
| GET    | `/api/operators`                                |
| GET    | `/api/operators/:id`                            |
| POST   | `/api/operators`                                |
| PATCH  | `/api/operators/:id`                            |
| GET    | `/api/buses`                                    |
| GET    | `/api/buses/:id`                                |
| POST   | `/api/buses/assets`                             |
| POST   | `/api/buses`                                    |
| PATCH  | `/api/buses/:id`                                |
| DELETE | `/api/buses/:id`                                |
| GET    | `/api/drivers`                                  |
| GET    | `/api/drivers/:id`                              |
| POST   | `/api/drivers`                                  |
| PATCH  | `/api/drivers/:id`                              |
| DELETE | `/api/drivers/:id`                              |
| GET    | `/api/routes`                                   |
| GET    | `/api/routes/:id`                               |
| POST   | `/api/routes/:id/ensure-endpoints`              |
| POST   | `/api/routes`                                   |
| PATCH  | `/api/routes/:id`                               |
| DELETE | `/api/routes/:id`                               |
| GET    | `/api/routes/:routeId/stops`                    |
| POST   | `/api/routes/:routeId/stops`                    |
| PUT    | `/api/routes/:routeId/stops/order`              |
| GET    | `/api/stops/:id`                                |
| PATCH  | `/api/stops/:id`                                |
| DELETE | `/api/stops/:id`                                |
| PUT    | `/api/stops/:stopId/point`                      |
| GET    | `/api/trips`                                    |
| GET    | `/api/trips/drafts`                             |
| POST   | `/api/trips/drafts`                             |
| GET    | `/api/trips/drafts/:id`                         |
| PUT    | `/api/trips/drafts/:id`                         |
| DELETE | `/api/trips/drafts/:id`                         |
| POST   | `/api/trips/drafts/:id/complete`                |
| POST   | `/api/trips/drafts/:id/restore`                 |
| POST   | `/api/trips/recurring/preview`                  |
| POST   | `/api/trips/recurring`                          |
| GET    | `/api/trips/:id`                                |
| GET    | `/api/trips/:id/series`                         |
| POST   | `/api/trips/:id/series/cancel`                  |
| POST   | `/api/trips/:id/series/delete`                  |
| POST   | `/api/trips`                                    |
| PATCH  | `/api/trips/:id`                                |
| DELETE | `/api/trips/:id`                                |

### user-documents

Source: [routes](../apps/api/src/routes/user-documents.routes.ts). Router-wide middleware and service policies also apply.

| Method | Mounted path                                    |
| ------ | ----------------------------------------------- |
| GET    | `/api/agents/:id/documents`                     |
| GET    | `/api/agents/:id/documents/:documentId`         |
| POST   | `/api/agents/:id/documents`                     |
| DELETE | `/api/agents/:id/documents/:documentId`         |
| POST   | `/api/agents/:id/documents/:documentId/restore` |
| PATCH  | `/api/agents/:id/personal-details`              |

### Direct app registrations

| Method | Path                     |
| ------ | ------------------------ |
| POST   | `/api/webhooks/razorpay` |

## Appendix B. Prisma model dictionary

61 declared models. This dictionary records tenant/parent identifiers, scalar identity keys and relation field names; it is not a complete field/SQL specification. See [the schema](../prisma/schema.prisma) for types, nullability, indexes, constraints, defaults and historical fields. A model without an agency column can still contain tenant-private data through parent ownership.

| Model                         | Tenant / parent identifiers           | Scalar ID / unique fields          | Relation fields                                                                                                                                                                                                                                                                                                                                               |
| ----------------------------- | ------------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `User`                        | agencyId, branchId, branchIds         | id, email                          | role, agency, branch, passwordResetOtps, emailVerificationTokens, sentInvitations, receivedInvitation, agentCommissions, notifications, notificationPreference, notificationTestCooldown, browserPushSubscriptions, auditLogs, sessions, privacyRequests, reviewedPrivacyRequests, securityEvents, accountMfa, securityChallenges, personalDetails, documents |
| `UserPersonalDetails`         | userId                                | userId                             | user                                                                                                                                                                                                                                                                                                                                                          |
| `NotificationTestCooldown`    | userId                                | userId                             | user                                                                                                                                                                                                                                                                                                                                                          |
| `UserDocument`                | userId                                | id                                 | user                                                                                                                                                                                                                                                                                                                                                          |
| `NewsletterSubscriber`        | Indirect / platform / public          | id, email, tokenHash               | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `ContactInquiry`              | Indirect / platform / public          | id                                 | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `Agency`                      | Indirect / platform / public          | id, slug                           | customers, users, branches, buses, operators, drivers, routes, trips, tripDrafts, invitations, bookings, financeSettings, cancellationTiers, financeLedgers, settlements, paymentRecords, refundRecords, agentCommissions, subscription, billingAttempts, invoices, notifications, auditLogs, roles, cancellationRequests, privacyRequests                    |
| `Session`                     | userId                                | id, tokenHash                      | user, browserPushSubscriptions                                                                                                                                                                                                                                                                                                                                |
| `AccountMfa`                  | userId                                | userId                             | user                                                                                                                                                                                                                                                                                                                                                          |
| `AccountSecurityChallenge`    | userId                                | id, tokenHash                      | user                                                                                                                                                                                                                                                                                                                                                          |
| `PrivacyRequest`              | agencyId, userId                      | id                                 | agency, user, reviewedBy                                                                                                                                                                                                                                                                                                                                      |
| `SecurityEvent`               | userId                                | id                                 | user                                                                                                                                                                                                                                                                                                                                                          |
| `Branch`                      | agencyId                              | id                                 | customers, agency, users, invitations, buses, drivers, trips, settlements, ledger                                                                                                                                                                                                                                                                             |
| `Role`                        | agencyId                              | id, code                           | users, permissions, invitations, agency                                                                                                                                                                                                                                                                                                                       |
| `Permission`                  | Indirect / platform / public          | id, code                           | roles                                                                                                                                                                                                                                                                                                                                                         |
| `RolePermission`              | Indirect / platform / public          | Composite/schema-defined           | role, permission                                                                                                                                                                                                                                                                                                                                              |
| `Bus`                         | agencyId, branchId, branchIds         | id                                 | agency, operator, branch, trips, seatLayout                                                                                                                                                                                                                                                                                                                   |
| `Operator`                    | agencyId                              | id                                 | agency, buses, drivers                                                                                                                                                                                                                                                                                                                                        |
| `Driver`                      | agencyId, branchId, branchIds         | id                                 | agency, operator, branch, trips                                                                                                                                                                                                                                                                                                                               |
| `Route`                       | agencyId                              | id                                 | agency, stops, trips                                                                                                                                                                                                                                                                                                                                          |
| `Stop`                        | Indirect / platform / public          | id                                 | route, points, boardingBookings, dropOffBookings                                                                                                                                                                                                                                                                                                              |
| `BoardingPoint`               | Indirect / platform / public          | id                                 | stop                                                                                                                                                                                                                                                                                                                                                          |
| `Trip`                        | agencyId, branchId, branchIds         | id                                 | interestedCustomers, agency, branch, route, bus, driver, itinerary, prices, tourHolds, seats, bookings                                                                                                                                                                                                                                                        |
| `TripItineraryStop`           | tripId                                | id                                 | trip                                                                                                                                                                                                                                                                                                                                                          |
| `TripPrice`                   | tripId                                | id                                 | trip                                                                                                                                                                                                                                                                                                                                                          |
| `TripDraft`                   | agencyId                              | id                                 | agency                                                                                                                                                                                                                                                                                                                                                        |
| `TourHold`                    | tripId                                | id, token                          | trip                                                                                                                                                                                                                                                                                                                                                          |
| `PasswordResetOtp`            | userId                                | id                                 | user                                                                                                                                                                                                                                                                                                                                                          |
| `BusSeatLayout`               | Indirect / platform / public          | id, busId                          | bus                                                                                                                                                                                                                                                                                                                                                           |
| `TripSeat`                    | tripId, bookingId                     | id                                 | trip, booking                                                                                                                                                                                                                                                                                                                                                 |
| `Booking`                     | agencyId, branchId, tripId            | id, pnr, idempotencyKey, holdToken | agency, trip, boardingStop, dropOffStop, passengers, seats, payments, refunds, commission, commissionSettlements, ledgerEntries, cancellation, cancellationRequest, notifications                                                                                                                                                                             |
| `Customer`                    | agencyId, branchId, tripId            | id                                 | agency, branch, trip                                                                                                                                                                                                                                                                                                                                          |
| `BookingPassenger`            | bookingId                             | id                                 | booking                                                                                                                                                                                                                                                                                                                                                       |
| `EmailVerificationToken`      | userId                                | id, tokenHash                      | user                                                                                                                                                                                                                                                                                                                                                          |
| `Invitation`                  | agencyId, branchId, userId            | id, userId, tokenHash              | user, agency, branch, role, invitedBy                                                                                                                                                                                                                                                                                                                         |
| `FinanceSettings`             | agencyId                              | agencyId                           | agency                                                                                                                                                                                                                                                                                                                                                        |
| `CancellationTier`            | agencyId                              | id                                 | agency                                                                                                                                                                                                                                                                                                                                                        |
| `PaymentRecord`               | agencyId, bookingId                   | id                                 | booking, agency                                                                                                                                                                                                                                                                                                                                               |
| `RefundRecord`                | agencyId, bookingId                   | id                                 | booking, agency                                                                                                                                                                                                                                                                                                                                               |
| `BookingCancellation`         | bookingId                             | bookingId                          | booking                                                                                                                                                                                                                                                                                                                                                       |
| `AgentCommission`             | agencyId, bookingId                   | bookingId                          | agency, booking, agent                                                                                                                                                                                                                                                                                                                                        |
| `Settlement`                  | agencyId, branchId                    | id, idempotencyKey                 | commissionBookings, ledgerEntries, agency, branch                                                                                                                                                                                                                                                                                                             |
| `CommissionSettlementBooking` | bookingId                             | Composite/schema-defined           | settlement, booking                                                                                                                                                                                                                                                                                                                                           |
| `FinanceLedger`               | agencyId, branchId, bookingId         | id                                 | agency, booking, settlement, branch                                                                                                                                                                                                                                                                                                                           |
| `NotificationPreference`      | userId                                | userId                             | user                                                                                                                                                                                                                                                                                                                                                          |
| `Notification`                | agencyId, branchId, userId, bookingId | id, eventKey                       | deliveries, agency, user, booking                                                                                                                                                                                                                                                                                                                             |
| `BrowserPushSubscription`     | userId                                | id, endpoint                       | user, session                                                                                                                                                                                                                                                                                                                                                 |
| `NotificationDelivery`        | agencyId, branchId, userId, bookingId | id, key                            | notification                                                                                                                                                                                                                                                                                                                                                  |
| `CancellationRequest`         | agencyId, bookingId                   | id, bookingId                      | agency, booking                                                                                                                                                                                                                                                                                                                                               |
| `AuditLog`                    | agencyId, branchId                    | id                                 | agency, actor                                                                                                                                                                                                                                                                                                                                                 |
| `Subscription`                | agencyId                              | id, agencyId                       | agency                                                                                                                                                                                                                                                                                                                                                        |
| `SubscriptionInvoice`         | agencyId                              | id, number, providerInvoiceId      | agency                                                                                                                                                                                                                                                                                                                                                        |
| `BillingPlan`                 | Indirect / platform / public          | id, slug                           | prices                                                                                                                                                                                                                                                                                                                                                        |
| `BillingPrice`                | Indirect / platform / public          | id, providerPlanId                 | plan, attempts                                                                                                                                                                                                                                                                                                                                                |
| `BillingAttempt`              | agencyId                              | id, providerSubscriptionId         | price, agency                                                                                                                                                                                                                                                                                                                                                 |
| `BillingWebhookEvent`         | Indirect / platform / public          | id                                 | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `BillingJob`                  | Indirect / platform / public          | id, key                            | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `AdminCredential`             | userId                                | userId                             | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `AdminChallenge`              | userId                                | tokenHash                          | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `AdminRateLimit`              | Indirect / platform / public          | key                                | None declared                                                                                                                                                                                                                                                                                                                                                 |
| `AdminAuthEvent`              | userId                                | id                                 | None declared                                                                                                                                                                                                                                                                                                                                                 |

## Appendix C. Schema enums

| Enum                        | Values                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `RecordStatus`              | `ACTIVE`, `INACTIVE`                                                                                                |
| `PrivacyRequestType`        | `ACCESS`, `ERASURE`                                                                                                 |
| `PrivacyRequestStatus`      | `PENDING`, `VERIFIED`, `COMPLETED`, `RETAINED`, `REJECTED`                                                          |
| `RoleScope`                 | `PLATFORM`, `AGENCY`, `BRANCH`                                                                                      |
| `BusType`                   | `SEATER`, `SLEEPER`, `SEATER_SLEEPER`                                                                               |
| `BusClimate`                | `AC`, `NON_AC`                                                                                                      |
| `TripStatus`                | `SCHEDULED`, `IN_PROGRESS`, `COMPLETED`, `CANCELLED`                                                                |
| `TripType`                  | `TRANSPORT`, `TOUR`                                                                                                 |
| `PointType`                 | `BOARDING`, `DROP_OFF`, `BOTH`                                                                                      |
| `DiscountType`              | `FIXED`, `PERCENTAGE`                                                                                               |
| `BookingStatus`             | `CONFIRMED`, `CANCELLED`                                                                                            |
| `TripSeatStatus`            | `AVAILABLE`, `HELD`, `BOOKED`                                                                                       |
| `FinanceMethod`             | `CASH`, `BANK_TRANSFER`, `CARD`, `UPI`, `OTHER`                                                                     |
| `SettlementParty`           | `AGENT`, `OPERATOR`                                                                                                 |
| `LedgerType`                | `PAYMENT`, `REFUND`, `COMMISSION`, `COMMISSION_REVERSAL`, `COMMISSION_ADJUSTMENT`, `SETTLEMENT`, `OPERATOR_PAYABLE` |
| `NotificationChannel`       | `IN_APP`, `EMAIL`, `SMS`, `WHATSAPP`                                                                                |
| `DeliveryStatus`            | `PENDING`, `SENT`, `FAILED`                                                                                         |
| `CancellationRequestStatus` | `PENDING`, `APPROVED`, `REJECTED`                                                                                   |
| `SubscriptionStatus`        | `TRIAL`, `ACTIVE`, `PAST_DUE`, `CANCELED`                                                                           |
| `InvoiceStatus`             | `DRAFT`, `OPEN`, `PAID`, `VOID`                                                                                     |
