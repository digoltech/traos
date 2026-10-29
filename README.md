# Traos by DigolTech

A multi-tenant bus, tour, and travel management platform. The repository contains the Phase 1 foundation, Stage 2 booking flow, and Stage 3 finance features, including organization, fleet, route, stop, boarding/drop-off, trip, authentication, RBAC, tenant management, seat inventory, payments, cancellations, refunds, settlements, ledgers, reports, and exports.

## Tech stack

- Bun, TypeScript, and a monorepo
- Next.js App Router, React, TypeScript, Tailwind CSS, shadcn/ui primitives, and Lucide icons
- Express 5 API
- Prisma ORM with PostgreSQL/Supabase PostgreSQL

## Project structure

```text
apps/web       React frontend
apps/api       Express backend
packages/shared Shared TypeScript contracts
prisma         Prisma schema and migrations
docs           Architecture and product engineering notes
```

## Hostinger VPS production setup

Follow [VPS_SETUP.md](VPS_SETUP.md) for the Ubuntu 24.04 deployment commands, production environment files, Supabase migrations, Nginx HTTPS, systemd services, updates, and rollback. Production web runs at `https://traos.digoltech.com`, with the API under `https://traos.digoltech.com/api`. Keep `NEXT_PUBLIC_API_URL` empty during the production build because request paths already include `/api`.

Bus photos are stored by the API on the VPS. Set `BUS_UPLOAD_DIR` in the API environment to a writable persistent directory outside the release folder (for example `/home/traos/storage/bus-assets`) so deployments do not remove uploaded files. The API serves these files under `/bus-assets/`; set `BUS_ASSET_PUBLIC_BASE_URL` to the public HTTPS API origin only when the API is hosted on a separate origin. Uploads are limited to JPEG, PNG, or WebP files up to 8 MB and validated by file signature.

## Prerequisites

Use Bun 1.3.6 and Node.js 24 for dependency installation and CI. Have access to a separate Supabase staging project before release validation; local database security tests can use disposable PostgreSQL 17.

## Environment setup

1. Install dependencies with `bun install`.
2. Copy `apps/api/.env.example` to `apps/api/.env`.
3. Set `DATABASE_URL` and `DIRECT_URL` to the Supabase connection strings. Keep secrets local and never commit `.env` files.
4. Set `JWT_SECRET` to at least 32 random characters and `WEB_URL` to the frontend origin.
5. Copy `apps/web/.env.example` to `apps/web/.env.local` and set `NEXT_PUBLIC_API_URL`.
6. Set `RELOOP_API_KEY`, `MAIL_FROM`, `AUTH_MAIL_FROM`, and `CONTACT_EMAIL` to send account, newsletter, and contact emails in production.

For production, serve web and API on one HTTPS origin and follow [the security deployment runbook](docs/security-deployment.md). The web build must set `NEXT_PUBLIC_API_URL` to an empty string; the API uses a CA-verified Supabase connection. Rate limits are local to each API process.

## Supabase and Prisma setup

Use the pooled Supabase URL for `DATABASE_URL` and the direct connection URL for `DIRECT_URL`. Generate the client with:

```bash
bun run prisma:generate
```

When a database is configured and a migration is needed:

```bash
bun run prisma:migrate
```

The Prisma schema and migrations include the current tenant, transport, booking, and finance models. With a configured database, run `bun run prisma:migrate` followed by `bun run prisma:seed`. See [docs/authentication.md](docs/authentication.md) for development accounts and authorization rules and [docs/finance.md](docs/finance.md) for Stage 3 behavior and API routes.

To populate the existing development accounts with a realistic example, run `bun run prisma:seed:demo`. It adds routes, stops, boarding points, buses, drivers, seat layouts, finance settings, seven days of upcoming trips, and two bookings with passengers and payments. The sample data belongs to the `agency-a` and `agency-b` development tenants; the bookings are visible to the `agent.a1@traos.local` account. The command preserves login accounts and existing demo records when run again. It is disabled when `NODE_ENV=production`.

Create the first production platform owner once, after migrations, with environment variables rather than the development seed:

```bash
SUPER_ADMIN_EMAIL=owner@example.com \
SUPER_ADMIN_PASSWORD='Replace-With-A-Unique-Strong-Password-2026!' \
SUPER_ADMIN_FIRST_NAME=Platform \
SUPER_ADMIN_LAST_NAME=Owner \
bun run platform:bootstrap
```

The command requires a 12-character password with upper and lower case letters, a number, and a symbol. It refuses to create a second platform owner. The owner signs in through the normal login page and is routed to the separate `/platform` console.

## Running the applications

```bash
bun run dev:web       # http://localhost:3000
bun run dev:api       # http://localhost:4000
bun run dev           # both applications
```

The frontend is a native Next.js App Router application. Navigation uses Next links and each dashboard area is represented by a Next route segment. React remains as Next.js' rendering runtime; no separate client-side router is used. The Super Admin `/platform/reports` area provides read-only, platform-wide booking, revenue, bus, route, branch, agent, and occupancy summaries with agency/branch/date/trip-type filters and CSV exports. Bookings use creation dates, collections use payment/refund dates, and occupancy uses travel dates.

The frontend design system uses shadcn/ui conventions with `class-variance-authority`, `clsx`, and `tailwind-merge`. Its visual language uses red, deep green, white, and warm neutral tones. Typography uses Space Grotesk for headings, Manrope for interface copy, and IBM Plex Mono for route and operational metrics.

The API health endpoint is `GET http://localhost:4000/api/health` and returns `{ "success": true, "message": "API is running" }`. The platform owner console summarizes agencies, branches, employees, buses, routes, and trips, with separate agency lifecycle, billing, privacy, and audit workspaces.

Bus seat layouts, trip fares, agency discount caps, finance settings, payments, cancellations, refunds, commissions, settlements, and ledger entries are stored in PostgreSQL and shared across authorized users. Passenger payments and refunds are recorded manually; agency subscriptions use the separately configured Razorpay integration. Cancellation requires agency-configured tiers. Finance reports include tenant-scoped revenue, occupancy, cancellation, refund, commission, settlement, and ledger data, with CSV and PDF downloads.

Stage 4 adds persisted notification preferences/history, provider-neutral SMS and WhatsApp delivery, agency ticket branding, cancellation request review, trial and plan tracking, manual subscription invoices, and audit history. Booking payments remain offline; agency subscriptions support Razorpay authorization, recurring billing, and access restrictions. See [docs/stage-4-launch.md](docs/stage-4-launch.md) for production environment setup, migration, and release checks.

## Quality commands

```bash
bun run typecheck
bun run lint
bun run format:check
bun run build
```

## Development conventions

Keep route files thin and put business logic in services and repositories. Keep Prisma access centralized. Use strict TypeScript, shared contracts for cross-app types, environment variables for configuration, and tenant ownership fields on tenant-owned records. Finance changes belong in the finance service; posted payment, refund, and ledger history is retained as records.

See [docs/phase-1-audit.md](docs/phase-1-audit.md) for checklist status and evidence.

Security review: [current findings and verification](docs/security-verification-2026-10-19.md), [route inventory](docs/security-route-inventory.json), and [deployment runbook](docs/security-deployment.md). Run `bun run security:supabase-audit --strict` for a read-only privilege, TLS and tenant-constraint audit. Run `bun run security:release-gate` to check the required staging and independent-test evidence. The privacy notice stays unpublished until its legal details and retention schedule are approved.

Subscription billing: see [Razorpay setup and lifecycle](docs/razorpay-billing.md) for keys, webhooks, plan publication, and test-mode validation.

Notifications: see [browser push, email preferences, and worker setup](docs/notifications.md).
