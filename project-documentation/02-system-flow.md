# Traos | System flow

Operational and engineering walkthrough of the current application. Snapshot: 21 December 2026. These flows describe implementation, not a record of production acceptance. See [architecture](01-system-architecture.md), [modules](03-modules-and-features.md) and [roles](04-roles-and-ownership.md).

Detailed forward, conditional, back/cancel/backdrop and recovery paths are in [Complete module flows](05-module-flows.md); [review findings](REVIEW-REPORT.md) records source-confirmed corrections.

## 1. System context

```mermaid
flowchart LR
  P["Platform administrator"] --> C["Agency lifecycle and billing oversight"]
  O["Agency owner"] --> SET["Branches, team, routes and finance settings"]
  M["Branch admin"] --> OPS["Assigned branch operations"]
  E["Employee"] --> OPS
  SET --> OPS
  OPS --> T["Transport departures and tour packages"]
  T --> B["Passenger booking and ticket"]
  B --> F["Collections, cancellation, refunds and settlement"]
  B --> N["Notifications and shared customer views"]
  C --> ACCESS["Agency subscription access"]
  ACCESS -.-> OPS
```

Agency operations and platform governance are separate responsibilities. Passengers are represented by customer/passenger records and shared ticket views; they are not assigned employee permissions.

## 2. Protected request lifecycle

```mermaid
sequenceDiagram
  participant U as Signed-in user
  participant W as Web feature
  participant A as Express middleware
  participant S as Controller and service
  participant D as PostgreSQL
  U->>W: Open screen or submit action
  W->>A: Credentialed API request
  A->>D: Validate session, active user and current access
  A->>A: Check billing, platform boundary and permissions
  A->>S: Validated request context
  S->>S: Validate input and tenant/resource ownership
  S->>D: Read or transactionally update records
  D-->>S: Result
  S-->>W: Data envelope or structured error
  W-->>U: Refresh UI or show action-specific error
```

The browser cannot authorize access by selecting an agency or sending a record ID. Branch-scoped users must match resource assignment within their agency. Validation errors, expired sessions, subscription restrictions, forbidden scope and inventory conflicts have different error outcomes. UI success should follow the API's result, not an optimistic assumption that the operation committed.

Sources: [app](../apps/api/src/app.ts), [auth middleware](../apps/api/src/middleware/auth.ts), [tenant policy](../apps/api/src/middleware/tenant-policy.ts).

## 3. Agency registration and initial setup

1. Visitor opens pricing and selects a published monthly/yearly offer. Valid provider configuration and a published plan/price are required for self-service signup.
2. Registration creates the account and associated agency/subscription setup. Verification email delivery is queued.
3. Owner verifies the email and signs in. The app resumes incomplete verification, business onboarding or billing as applicable.
4. Owner completes agency/business details and initial operational setup. The authentication middleware explicitly allows a verified, unfinished owner to complete initial onboarding when billing would otherwise block access.
5. Owner reviews renewal terms and authorizes the subscription through the provider flow. The server establishes trial/paid access from persisted state and reconciliation.
6. The owner creates branches, staff, transport resources and finance rules before running bookings.

The current policy also permits a calendar-month `PREVIEW` for eligible new non-legacy subscriptions without an attempt. It is anchored to the subscription creation timestamp and cannot be extended by signing in again or dismissing prompts. This differs from older notes that describe authorization as a prerequisite for all operational API access. A verified mandate still determines the authorized trial path; preview and trial are distinct policy states.

```mermaid
flowchart TD
  A["Published pricing offer"] --> R["Register agency owner"]
  R --> V["Verify email"]
  V --> O["Business onboarding"]
  O --> P{"Current billing access?"}
  P -->|"PREVIEW, LEGACY, TRIAL, ACTIVE or GRACE"| W["Authorized operational workspace"]
  P -->|"SETUP_REQUIRED or RESTRICTED"| B["Billing and recovery workspace"]
  B --> C["Authorize or renew subscription"]
  C --> S["Provider verification and reconciliation"]
  S --> P
```

Sources: [auth service](../apps/api/src/services/auth.service.ts), [billing policy](../apps/api/src/services/billing-policy.ts), [billing service](../apps/api/src/services/billing.service.ts), [billing setup](../docs/razorpay-billing.md).

## 4. Staff onboarding and account recovery

An agency owner appoints branch admins or employees and assigns an active branch in the agency. Branch admins may manage employees in their assigned branch scope, with service-level restrictions preventing them from appointing other admins or manipulating the owner. The invitation recipient opens the invitation, accepts it with account credentials and signs in under the assigned access. Supplying an explicit password during team creation instead creates credentials and sends a welcome message; omitting it creates a seven-day invitation. Asynchronous mail failure does not undo the saved user.

Invitation inspection and acceptance use `/api/auth/invitations/:token` and `/api/auth/invitations/accept`. Tokens are private bearer-like links; avoid copying them into general documentation or logs. A user's customer-realm session is revalidated against current account, role and agency state on later requests.

Password recovery requests an OTP, verifies it, then resets the password through the dedicated endpoints. Account security also provides challenge-confirmed email/password changes and optional MFA flows. Platform administrators use a separate password-based admin login, email-OTP password recovery, recent-password reauthentication and session endpoints. Existing admin MFA pages redirect to login; do not describe them as an enforced second factor. Failed/expired challenges should be restarted through those flows, not bypassed through database edits.

Sources: [auth routes](../apps/api/src/routes/auth.routes.ts), [team policy](../apps/api/src/services/team-policy.ts), [account security](../apps/api/src/services/account-security.service.ts), [admin routes](../apps/api/src/routes/admin-auth.routes.ts).

## 5. Build the transport network and schedule departures

1. Owner creates the branch and reusable route, ordered stops and boarding/drop-off points.
2. Authorized staff create buses, seat layouts and drivers. Operator records associate a partner profile with the relevant fleet.
3. Staff create a trip from the route, applicable branch assignments, departure timing, vehicle/driver and commercial configuration. Tours additionally support itinerary, package content, capacity and price categories.
4. A draft can be saved and resumed before completion. Recurring creation is previewed before committing a series of dated departures.
5. Staff inspect availability and operational status. Edits and generic deletion apply inventory/dependency rules; dedicated trip/series deletion has different checks and does not run booking cancellation/refund. Status cancellation alone also does not settle passenger bookings.

```mermaid
flowchart LR
  A["Agency and branch"] --> R["Route with ordered stops and points"]
  B["Bus, layout, driver and operator"] --> T["Trip configuration"]
  R --> T
  T --> D["Saved draft"]
  D --> T
  T --> P["Single departure or recurrence preview"]
  P --> C["Commit scheduled trip or series"]
  C --> I["Bookable inventory or tour capacity"]
```

Series operations have dedicated inspect/cancel/delete endpoints. A trip status can be `SCHEDULED`, `IN_PROGRESS`, `COMPLETED` or `CANCELLED`; record deletion is a separate retention state. A recurring definition should not be mistaken for an indefinitely running scheduler: the API creates the departures represented by the submitted/validated recurrence workflow.

Sources: [transport routes](../apps/api/src/routes/transport.routes.ts), [transport service](../apps/api/src/services/transport.service.ts), [weekly schedule](../apps/api/src/services/weekly-schedule.test.ts).

## 6. Transport booking: search, hold, confirm

Staff search trips for the requested travel context, open seat availability, choose seats and valid boarding/drop-off points, enter customers/passengers, review fares and discounts, and confirm. The service checks active trip/agency/branch/route eligibility and authorized branch scope.

```mermaid
sequenceDiagram
  participant U as Booking employee
  participant A as Booking API
  participant D as PostgreSQL
  participant J as Durable notification jobs
  U->>A: Search trips and read availability
  A->>D: Load authorized eligible trips and inventory
  D-->>U: Current availability through API
  U->>A: Hold selected seats
  A->>D: Transaction: lock selected TripSeat rows
  A->>D: Check conflicts and persist 10-minute hold
  A-->>U: Hold token and expiry
  U->>A: Confirm passengers, points, fares and hold
  A->>D: Transaction: lock rows and revalidate live hold
  A->>D: Create booking, passengers, financial snapshot and PNR
  A->>D: Mark seats BOOKED
  A->>J: Persist notification event in transaction
  A-->>U: Confirmed booking and ticket details
```

Both hold and confirmation decisions are serialized against inventory. An availability screen is a snapshot; it cannot reserve a seat by itself. The hold lasts ten minutes and is bound to the acting user/token. Releasing a hold, expiry cleanup or availability reads can make expired seats available again. Confirmation rechecks expiry and selected seats and returns a conflict when the inventory no longer matches.

```mermaid
stateDiagram-v2
  [*] --> AVAILABLE
  AVAILABLE --> HELD: Valid hold transaction
  HELD --> AVAILABLE: Release or expiry
  HELD --> BOOKED: Valid confirmation transaction
  BOOKED --> AVAILABLE: Applicable cancellation releases inventory
```

The seat-hold cleanup timer runs immediately on startup and every 60 seconds. This is separate from tour quantity holds. Booking status itself is `CONFIRMED` or `CANCELLED`; a temporary hold is not a confirmed booking.

Sources: [booking service](../apps/api/src/services/booking.service.ts), [booking routes](../apps/api/src/routes/booking.routes.ts), [hold cleanup](../apps/api/src/services/seat-hold-cleanup.service.ts).

## 7. Capacity-based tour booking

Tours use `/bookings/tours/:tripId/availability`, `/bookings/tours/holds` and `/bookings/tours`. The service requires a `TOUR` trip and validates date, active agency/branch, status and branch assignments. Availability is calculated from confirmed passenger counts and unexpired `TourHold` quantities when capacity is configured. A null capacity yields no numeric capacity cap in that calculation.

```mermaid
flowchart TD
  subgraph I["1. Select and validate"]
    direction LR
    A["Tour and traveller count"] --> V["Validate eligible tour"] --> L["Lock Trip row"]
  end
  subgraph II["2. Reserve capacity"]
    direction LR
    C["Count passengers and holds"] --> Q{"Enough places?"}
    Q -->|"No"| E["Availability conflict"]
    Q -->|"Yes"| H["10-minute hold"]
  end
  subgraph III["3. Confirm"]
    direction LR
    P["Travellers and pricing"] --> F["Lock and validate hold"] --> B["Persist booking and event"]
  end
  I --> II
  H --> III
```

A tour hold reserves places, not `TripSeat` labels. Confirmation must preserve that capacity invariant under concurrent staff actions. Package category prices, taxes, discount caps and traveller details are resolved by the tour booking service; the browser's total is not the posting authority.

Source: [tour booking service](../apps/api/src/services/tour-booking.service.ts) and its [tests](../apps/api/src/services/tour-booking.service.test.ts).

## 8. Collections, cancellation and refund

The booking's financial view combines commercial totals with persisted collection, cancellation, refund and commission history. Staff record real-world payments using supported methods such as cash, bank transfer, card, UPI or other; the application recording does not itself collect a passenger's money through Razorpay.

```mermaid
flowchart TD
  B["Confirmed booking"] --> P["Record passenger collection"]
  P --> L["Payment record and finance ledger"]
  B --> Q["Request cancellation quote"]
  Q --> T["Policy tiers or fixed fee; validate departure"]
  T --> C["Authorized cancellation transaction"]
  C --> I["Release applicable inventory and record cancellation"]
  I --> R["Automatically record eligible refund; no transfer"]
  R --> RL["Refund record and ledger history"]
  C --> CM["Commission adjustments and notification event"]
```

Cancellation mode `NONE` uses the configured policy rather than forcing a zero fee. With no tiers, the policy defaults to a 100% fee. `FIXED` uses a non-negative amount capped at the booking total. Commit rejects cancellation at/after departure (or the service fallback at the end of the travel date). If an eligible refund is positive, cancellation automatically writes the RefundRecord, negative ledger entry and audit in the same transaction. The default record uses method `OTHER`, reference `AUTO-CANCELLATION-RECORD` and audit `transferInitiated: false`; no bank/provider transfer is initiated. Direct cancellation can include a refund method/reference. A separate refund endpoint only accepts an unrecorded remaining eligible balance, so a normal cancellation that records the full eligible refund leaves no additional amount to record. Do not confuse recorded refund totals with proof of an actual payout.

The cancellation request workflow is an additional review path: staff submit a request; a user with `finance:cancel` reviews it; approval/rejection and applicable cancellation results are recorded. Review is scoped to the agency/branch and does not mean every employee receives manager notifications.

Sources: [finance routes](../apps/api/src/routes/finance.routes.ts), [finance service](../apps/api/src/services/finance.service.ts), [stage4 service](../apps/api/src/services/stage4.service.ts), [finance calculations](../apps/api/src/services/finance-calculations.ts).

## 9. Commission and settlement handoff

Agency finance settings establish commission behavior. Confirmed commercial events generate commission records and ledger effects; cancellations can reverse or adjust them. The commission workspace supports reporting, previewing a settlement and posting the selected settlement with links to relevant bookings.

Commission preview/post and generic operator settlement require an exact owner/branch-admin finance role; their routes also require `finance:settlement`. The standard owner and branch-admin roles have the grant. Employees can read finance and record permitted collections/refunds/cancellations under their standard permissions, but do not receive settlement authority. Date/period and scope filters must be preserved when reviewing totals; a list filtered to one branch is not an agency-wide account statement.

Sources: [commission service](../apps/api/src/services/commission.service.ts), [commission access](../apps/api/src/services/commission-access.ts), [finance routes](../apps/api/src/routes/finance.routes.ts).

## 10. Subscription lifecycle and access decision

The authoritative function is `billingAccess` in [billing-policy.ts](../apps/api/src/services/billing-policy.ts). It evaluates state in this order:

| Condition                                                      | Result           | Operational APIs                         |
| -------------------------------------------------------------- | ---------------- | ---------------------------------------- |
| Missing subscription or `billingProvider=LEGACY`               | `LEGACY`         | Allowed by billing policy                |
| No current attempt; eligible creation-based preview still open | `PREVIEW`        | Allowed                                  |
| No current attempt; no remaining preview                       | `SETUP_REQUIRED` | Blocked except recovery/setup exceptions |
| Current attempt and cancellation/access end reached            | `RESTRICTED`     | Blocked except recovery                  |
| Trial end in future                                            | `TRIAL`          | Allowed                                  |
| Paid period end in future                                      | `ACTIVE`         | Allowed                                  |
| Grace end in future                                            | `GRACE`          | Allowed                                  |
| No valid remaining access window                               | `RESTRICTED`     | Blocked except recovery                  |

For authorized subscriptions, the persisted first checkout/trial timestamp and calendar-month logic prevent retries from granting repeated trials. A grace window can preserve access after a renewal failure; current policy and service state are authoritative over a frontend label.

```mermaid
sequenceDiagram
  participant O as Agency owner
  participant A as Billing API
  participant R as Razorpay
  participant D as PostgreSQL jobs and state
  participant W as API worker
  O->>A: Request checkout for published price
  A->>D: Persist billing attempt
  A->>R: Create or recover subscription mandate
  R-->>O: Checkout authorization UI
  R->>A: Signed lifecycle webhook
  A->>D: Persist deduplicated webhook event and job
  A-->>R: Acknowledge
  W->>D: Claim due work with database lease
  W->>R: Fetch authoritative current provider state
  W->>D: Reconcile periods, invoices and access
  O->>A: Refresh billing/session
  A-->>O: Current access and renewal state
```

The webhook is registered against raw body bytes. Provider events can be repeated or out of order, so durable reconciliation fetches provider state. An HTTP webhook acknowledgment is not equivalent to completing every background action.

Published prices are immutable versions; later publication does not automatically change existing subscribers' agreed amount. A plan change uses a replacement mandate with service-defined next-renewal scheduling. Subscription cancellation ends the provider mandate while local access can continue to the existing trial/paid-through deadline; it does not refund previous charges. Subscription receipts are payment records, not statutory GST invoices.

Sources: [billing routes](../apps/api/src/routes/billing.routes.ts), [billing service](../apps/api/src/services/billing.service.ts), [worker](../apps/api/src/services/billing-worker.service.ts), [billing integration tests](../apps/api/tests/billing.integration.test.ts).

## 11. Notification delivery

Business transactions persist notification events into durable jobs. The API worker resolves current recipients and permissions, applies staff channel/category preferences, writes inbox records and queues eligible delivery records. Passenger transactional ticket/cancellation messages are separate from staff preference switches.

```mermaid
flowchart LR
  E["Booking, cancellation, billing or inquiry event"] --> J["Persist durable job"]
  J --> W["Worker resolves current recipients"]
  W --> P["Role, agency, branch and preference policy"]
  P --> I["In-app history"]
  P --> D["NotificationDelivery records"]
  D --> EM["ReLoop email"]
  D --> BP["Browser push device endpoints"]
  D --> SP["Configured SMS or WhatsApp provider"]
  D --> RET["Retry with backoff or terminal failure"]
```

The current billing/delivery timer ticks every five seconds. Durable leases and deduplication support retries and restart recovery; provider acceptance does not establish inbox arrival or OS display. ReLoop's send path does not supply provider idempotency, so ambiguous retry outcomes may duplicate messages. Delivery attempts are bounded; inbox read/deleted status is independent of provider state.

Browser push requires explicit permission, VAPID configuration, HTTPS or localhost and a supported endpoint. Devices belong to the current user/session; logout/revocation removes or invalidates registrations. The notification-only service worker does not cache private pages or API responses. Notifications avoid exposing booking/passenger/financial details on the lock screen.

Sources: [notification guide](../docs/notifications.md), [notification service](../apps/api/src/services/notifications.service.ts), [notification policy](../apps/api/src/services/notification-policy.ts), [push service](../apps/api/src/services/push.service.ts).

## 12. Deletion, restoration and retention

```mermaid
stateDiagram-v2
  [*] --> Visible
  Visible --> Deleted: Authorized delete with retention metadata
  Deleted --> Visible: Restore within six calendar months
  Deleted --> PurgeEligible: UTC retention deadline reached
  PurgeEligible --> Removed: Unreferenced record
  PurgeEligible --> RetainedStub: Required historical reference
```

Active/inactive, trip cancellation and soft deletion are different dimensions. Most operational records support Active, Deleted and All list visibility and a six-calendar-month restore window. Customer deletion is a separate `deletedAt` tombstone workflow: it has no matching restore endpoint or six-month `purgeAt` worker path in the current schema/service. Do not promise customer restoration under the general policy. Related rows can share a deletion group; restoring a parent restores only eligible rows from that group, and still requires valid parents and permissions.

The purge worker starts with the API and runs hourly in bounded retryable batches. Supported transport/reference records may retain stubs; unreferenced eligible records can be physically removed. Users, branches and agencies are sanitized into stubs in the current worker, even without a preceding unreferenced-delete attempt. Do not read this as a universal full-data-erasure guarantee. An audit event records purge processing. Expiry of tokens, sessions, holds and delivery registrations is separate from user-facing soft deletion. Privacy erasure is governed by its own reviewed process.

Sources: [retention runbook](../docs/soft-delete-retention.md), [soft-delete service](../apps/api/src/services/soft-delete.service.ts), [purge worker](../apps/api/src/services/soft-delete-purge.service.ts), [customer service](../apps/api/src/services/customer.service.ts).

## 13. Reporting and export

Agency reports aggregate authorized booking and finance data. The finance API exports `excel` (XLSX) or `pdf`; commission/client CSV and platform CSV are separate export paths. Platform reports provide cross-agency read-only summaries and exports with agency, branch, date and trip-type filters. Reporting periods are not interchangeable: bookings use creation dates, collections/refunds use their transaction dates, and occupancy uses travel dates.

An exported report is a point-in-time copy. Preserve its filter context when sharing it internally. Reconcile collection, cancellation, refund and commission events through their records/ledger rather than summing a mixture of booking-date and cash-date totals.

Sources: [platform report service](../apps/api/src/services/platform-reports.service.ts), [finance report summary](../apps/api/src/services/finance-report-summary.ts), [finance service](../apps/api/src/services/finance.service.ts).

## 14. Release and incident recovery

Prepare reviewed code, isolated staging evidence, an external backup and approved provider/legal settings. The release script creates an immutable release, runs checks/builds/migrations, switches `current`, reloads PM2 and checks local services. Operators then verify the public origin, authenticated workflow, proxy exception and provider flows.

If a release fails application health, restore a compatible previous application release using the documented rollback path. Database rollback requires its own planned recovery; switching a symlink cannot reverse schema or data mutations. Queued jobs resume from PostgreSQL when the worker runs again. Review failed deliveries and provider state before repeating a real-world payment, refund or message.

Use [VPS_SETUP.md](../VPS_SETUP.md), [security deployment](../docs/security-deployment.md) and [launch readiness](../docs/launch-readiness.md) for operator steps and evidence requirements.
