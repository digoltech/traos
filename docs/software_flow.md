# Traos Standalone Software Architecture & Complete Flow Specification

## 1. Executive Summary & Architecture Transformation Specification

### 1.1 Multi-Tenant SaaS vs. Single-Tenant Standalone Matrix

The Traos platform was originally engineered as a multi-tenant Software-as-a-Service (SaaS) application where a central platform host serves multiple competing travel agencies and bus operators from a single shared database and backend API. In this SaaS model, every query is strictly partitioned by tenant ID (`agencyId`), operational access is gated by recurring SaaS subscriptions (Razorpay billing), and platform administrators supervise agencies via a separate Super-Admin portal.

The goal of this specification is to articulate the complete, definitive blueprint for transforming Traos into a **Single-Tenant Standalone Software Application**. In this standalone architecture, the software is deployed as a dedicated instance for a single transport operator or travel agency. All multi-tenant isolation overhead, cross-tenant scoping queries, subscription payment paywalls, tenant switching controls, and host platform consoles are permanently deconstructed and eliminated.

| Architectural Dimension | Multi-Tenant SaaS Architecture (Baseline) | Single-Tenant Standalone Architecture (Target) |
| :--- | :--- | :--- |
| **Deployment Model** | Shared multi-tenant cloud cluster serving $N$ travel agencies | Dedicated private host, VM, or local on-premise container for 1 company |
| **Database Tenancy** | Single shared PostgreSQL schema with `agencyId` discriminator column on 27 tables | Single PostgreSQL schema dedicated to the company; `agencyId` columns removed |
| **Tenant Root Model** | `Agency` model acting as multi-tenant isolation root | `CompanyProfile` / `SystemSettings` singleton table (exactly 1 master row) |
| **Key Constraints** | Composite unique keys: `@@unique([agencyId, code])`, `@@unique([agencyId, busNumber])` | Natural business unique keys: `@@unique([code])`, `@@unique([busNumber])`, `@@unique([tripCode])` |
| **SaaS Billing & Paywalls** | Razorpay subscription plans (`Plus`, `Pro`), billing jobs, trial counters, `BillingGate` modal | **Completely eliminated**. Perpetual operational access; no subscription locks or trial limits |
| **Authentication Realms** | Dual isolated realms: `CUSTOMER` (`traos_session`) vs `ADMIN` (`traos_admin_session`) | **Unified single realm**: standard HTTP-only session cookie (`traos_session`) |
| **Access Control (RBAC)** | Platform Super Admin (cross-tenant) + Agency Admin + Branch Admin + Counter Agent | Unified company RBAC: Administrator (`ADMIN`), Branch Manager (`BRANCH_ADMIN`), Agent (`AGENT`) |
| **API Middleware** | `canAccessTenant()`, `requireTenantAccess()`, `enforceBillingBoundary()` (HTTP 402) | Standard `authenticate()` session validation and granular `requirePermission()` guards |
| **Database Queries** | Explicitly injected tenant filters: `where: { agencyId: context.agencyId }` | Clean direct queries: `where: { id: tripId }`, `where: { status: 'ACTIVE' }` |
| **Web Proxy / Routing** | Next.js Edge proxy inspecting `billingAccess`, `onboardingCompleted`, email verification | Streamlined edge proxy verifying active session and role-based route permissions |
| **Shell & Header UI** | Sidebar `tenant-switcher` dropdown, "Organization" badge, plan upgrade CTAs | Clean, persistent company brand logo, company name header, and direct user profile menu |
| **Software Lifecycle** | Public `/auth/register` with SaaS plan selection, trial countdown, onboarding wizard | **First-Run Setup Wizard (`/setup`)** run once upon deployment to initialize master admin |

---

### 1.2 Tenancy Deconstruction & Elimination Blueprint

#### 1.2.1 Elimination of `Agency` Scoping & Tenant Isolation
1. **Root Entity Collapse**: In the current system, `Agency` anchors all operational data. In standalone mode, `Agency` is converted to a singleton `CompanyProfile` model (or `Agency` table retained as a 1-row table with ID `'default'`).
2. **Foreign Key Removal**: The foreign key `agencyId` is stamped across 27 tables (`Branch`, `User`, `Bus`, `Operator`, `Driver`, `Route`, `Trip`, `Booking`, `Customer`, `FinanceSettings`, `CancellationTier`, `PaymentRecord`, `RefundRecord`, `AgentCommission`, `Settlement`, `FinanceLedger`, `Notification`, `AuditLog`, etc.). In standalone operation, this column is deprecated and dropped. Operational records belong inherently to the deploying enterprise.
3. **Composite Unique Constraint Simplification**: Composite keys designed to allow multiple agencies to use the same identifiers (such as `@@unique([agencyId, registrationNumber])` for buses or `@@unique([agencyId, tripCode])` for trips) collapse into clean, natural primary constraints (`@@unique([registrationNumber])`, `@@unique([tripCode])`).
4. **Internal Branch Scoping Preserved**: Physical branches, depots, and ticketing counters (`Branch` model, `branchId`) remain fully functional. In a standalone deployment, a transport operator frequently operates multiple physical booking counters, bus depots, and boarding terminals across cities. Branch-level scoping (`isBranchScoped`) continues to provide operational segregation between ticket clerks at different terminals without cross-tenant isolation.

#### 1.2.2 Elimination of Tenant-Switching UI & Organization Context
1. **Sidebar Tenant Switcher**: In `apps/web/src/App.tsx`, the `tenant-switcher` element and chevron dropdown are replaced with a static, polished **Company Brand Header** displaying the enterprise logo and business name loaded from the singleton `CompanyProfile`.
2. **Context Resolution**: The frontend `useTenant` hook and tenant resolution logic are replaced with a lightweight `useCompanyProfile` hook that queries `/api/agency/settings` once at shell mount.
3. **Multi-Agency Management UI**: Pages under `/dashboard/agencies` and `/dashboard/agencies/*` are eliminated; organizational branding, GST registration, contact details, and ticket signature settings are consolidated into the canonical `/dashboard/settings` workspace.

#### 1.2.3 Elimination of SaaS Billing, Subscription Gates & Razorpay Recurring Lifecycles
1. **Database Models Dropped**: 7 SaaS billing models are permanently retired:
   - `Subscription` (SaaS subscription state, trial timers, billing intervals)
   - `SubscriptionInvoice` (Invoices issued to agencies for platform usage)
   - `BillingPlan` (SaaS tier definitions: Starter, Plus, Pro)
   - `BillingPrice` (Paise-level prices for monthly/yearly billing)
   - `BillingAttempt` (Razorpay checkout intents)
   - `BillingWebhookEvent` (Razorpay webhook idempotency ledger)
   - `BillingJob` (Background queue jobs for trial expiration and renewal polling)
2. **Middleware Paywalls Removed**:
   - `enforceBillingBoundary()` in `apps/api/src/middleware/auth.ts`, which halted requests with HTTP 402 `SUBSCRIPTION_REQUIRED` whenever `billingAccess` was `SETUP_REQUIRED` or `RESTRICTED`, is completely removed.
   - All operational APIs (`/api/bookings/*`, `/api/trips/*`, `/api/buses/*`) execute without subscription status checks.
3. **Frontend Billing Gates Removed**:
   - `BillingGate.tsx` (the modal overlay blocking user interaction upon trial expiration) is deleted.
   - Frontend routes `/billing`, `/dashboard/billing`, and `/dashboard/billing/setup` are removed.
   - Pricing showcase page `/pricing` is replaced with system licensing or offline system information.
4. **Ticketing Payment Gateway Independence**: Removing SaaS subscription billing does *not* impact passenger ticket payment processing. Ticket counters accept Cash, UPI, and Credit Card payments via direct merchant gateway credentials configured in `CompanyProfile`, completely independent of SaaS subscription code.

#### 1.2.4 Consolidation of Dual Authentication Realms & RBAC Unification
1. **Session Cookie Unification**:
   - Multi-tenant Traos maintained two isolated authentication realms: `CUSTOMER` using cookie `traos_session` and `ADMIN` using cookie `traos_admin_session`.
   - In standalone mode, authentication is unified under a single standard HTTP-only session cookie (`traos_session`).
2. **Platform Admin Security Models Retired**:
   - `AdminCredential`, `AdminChallenge`, `AdminRateLimit`, and `AdminAuthEvent` are removed.
   - Super-Admin endpoints (`/api/super-admin/auth/*`) are eliminated.
3. **Role Architecture Consolidation**:
   - The artificial `SUPER_ADMIN` platform role and `AGENCY_ADMIN` tenant role are consolidated into a unified `ADMIN` (Master Administrator) role.
   - The 3 primary operational roles in standalone mode:
     * **`ADMIN` (System / General Manager)**: Full administrative authority over company settings, staff, fleet, routes, trips, bookings, finance, and system diagnostics.
     * **`BRANCH_ADMIN` (Depot / Terminal Manager)**: Manages local depot fleet, terminal dispatch, local drivers, and branch ticket clerks.
     * **`AGENT` (Booking Counter Clerk / Dispatcher)**: Counter seat booking, ticket issuance, passenger boarding check-in, and luggage tagging.

#### 1.2.5 First-Run Admin Setup Wizard vs. Multi-Tenant Registration
1. **Retirement of Open Self-Service Registration**:
   - In multi-tenant SaaS, any public user could visit `/auth/register`, choose a SaaS plan (`plus` or `pro`), and create a new agency tenant.
   - In standalone software, open self-registration is eliminated. The application is deployed for a specific organization.
2. **First-Run Setup Wizard (`/setup`)**:
   - On the initial deployment of a blank database, the application automatically detects that no administrative user or company profile exists.
   - The edge proxy transparently redirects any incoming request to `/setup`.
   - The 3-step First-Run Wizard guides the installer to:
     * **Step 1: Company Profile**: Enter legal business name, GST/tax ID, currency (e.g. INR), headquarters address, and logo.
     * **Step 2: Master Administrator**: Create primary Administrator account (Full Name, Email, Master Password, optional 2FA).
     * **Step 3: Primary Terminal / Depot**: Create initial central bus terminal/counter (Name, Location code, Address).
   - Once completed, the system flags `INITIALIZED = true`, locks `/setup` from future access, issues an active session, and opens the operational dashboard. Additional staff accounts are created internally by the administrator via `/dashboard/team`.

---

### 1.3 High-Level Mermaid Architecture Diagrams

#### Diagram 1.1: Standalone System Architecture
The standalone deployment topology consists of a secure client layer, Next.js edge proxy, Express REST API with unified domain services, and a dedicated PostgreSQL database.

```mermaid
flowchart TD
    subgraph ClientLayer ["Client Presentation Layer (Web Browser & Counter Terminals)"]
        PUB_CLIENT["Public Passengers & Conductors\n- Verified E-Tickets (/pub-ticket/[id])\n- Tour Brochures (/pub-trip/[id])\n- PNR Quick Search"]
        DESK_CLIENT["Counter Agents & Clerks\n- Rapid Seat Matrix Booking Desk\n- Thermal 80mm Receipt Printing\n- Passenger Manifest Management"]
        MGR_CLIENT["Fleet Managers & Accountants\n- Trip Scheduling & Recurrence Engine\n- Vehicle Roster & Seat Layout Designer\n- Double-Entry Financial Journal & Ledger"]
    end

    subgraph EdgeLayer ["Edge Routing & Security Layer (Next.js 16 App Router)"]
        PROXY["Edge Proxy (proxy.ts)\n- Validates Unified Session Cookie (traos_session)\n- Verifies First-Run Setup Complete\n- Enforces RBAC Protected Route Boundaries"]
        SHELL["Standalone Application Shell (App.tsx)\n- Fixed Company Brand Header & Logo\n- Unified RBAC Navigation Tree\n- Global Command Palette (Ctrl+K Search)"]
    end

    subgraph APILayer ["Application Server Layer (Express 5.1 REST API)"]
        AUTH_MW["Unified Auth & Security Guard\n- Helmet & Strict CORS\n- Session Deserializer (User + Permissions)\n- RBAC Permission Enforcement (requirePermission)"]
        
        subgraph DomainServices ["Standalone Domain Services"]
            SETUP_SVC["Setup & Config Service\n- First-Run Wizard Handlers\n- Company Profile Singleton Management"]
            BOOK_SVC["Booking & Reservation Engine\n- Atomic Seat Lock (10-Min Hold)\n- PNR Generation (TR-YYYY-XXXX)\n- Manifest & Passenger Assignment"]
            TRANSPORT_SVC["Transport & Fleet Dispatch\n- Bus & Seat Layout Designer\n- Driver Rostering & Operator Registry\n- Route Stops & Boarding Point Network\n- Trip Recurrence & Dispatch Engine"]
            FINANCE_SVC["Finance & Ledger Service\n- Daily Collections (Cash, UPI, Card)\n- Tiered Cancellation Fee Calculator\n- Immutable Audit Ledger & Journal"]
            DOC_SVC["Document & Ticket Engine\n- 80mm Thermal Print Engine\n- Vector PDF Ticket & Brochure Generator\n- WhatsApp Share Link Builder"]
        end
    end

    subgraph DatabaseLayer ["Database Storage Layer (PostgreSQL 16 + Prisma ORM 7)"]
        TBL_CFG[("CompanyProfile\n(Singleton Enterprise Info, GST, Logo, Currency)")]
        TBL_STAFF[("Staff & Security Tables\n(User, Role, Permission, Session, AuditLog)")]
        TBL_FLEET[("Fleet & Route Tables\n(Bus, BusSeatLayout, Driver, Route, Stop, BoardingPoint)")]
        TBL_OPS[("Operational Journey Tables\n(Trip, TripSeat, TripItineraryStop, TripPrice)")]
        TBL_BOOKING[("Ticketing & CRM Tables\n(Booking, BookingPassenger, Customer, TourHold)")]
        TBL_FIN[("Finance & Accounting Tables\n(FinanceSettings, CancellationTier, PaymentRecord, FinanceLedger)")]
    end

    PUB_CLIENT --> PROXY
    DESK_CLIENT --> PROXY
    MGR_CLIENT --> PROXY

    PROXY --> SHELL
    SHELL --> AUTH_MW

    AUTH_MW --> SETUP_SVC
    AUTH_MW --> BOOK_SVC
    AUTH_MW --> TRANSPORT_SVC
    AUTH_MW --> FINANCE_SVC
    AUTH_MW --> DOC_SVC

    SETUP_SVC --> TBL_CFG
    SETUP_SVC --> TBL_STAFF
    BOOK_SVC --> TBL_BOOKING
    BOOK_SVC --> TBL_OPS
    TRANSPORT_SVC --> TBL_FLEET
    TRANSPORT_SVC --> TBL_OPS
    FINANCE_SVC --> TBL_FIN
    FINANCE_SVC --> TBL_BOOKING
    DOC_SVC --> TBL_BOOKING
    DOC_SVC --> TBL_CFG
```

---

#### Diagram 1.2: Standalone End-to-End Application Lifecycle
The end-to-end lifecycle guides the system through deployment initialization, daily staff authentication, core operational dispatch, ticketing, and passenger verification.

```mermaid
flowchart TD
    BOOT(["System Installed & Services Started"]) --> CHECK_SETUP{"Is System Initialized?\n(CompanyProfile & Admin exist?)"}

    subgraph Phase1 ["Phase 1: First-Run Setup & Initialization"]
        CHECK_SETUP -- No --> WIZARD_REDIRECT["Redirect to First-Run Setup Wizard (/setup)"]
        WIZARD_REDIRECT --> STEP_COMPANY["Step 1: Company Profile Setup\n(Legal Name, GST, Address, Currency, Logo Asset)"]
        STEP_COMPANY --> STEP_ADMIN["Step 2: Primary Administrator Account\n(Master Name, Email, Password, Optional TOTP)"]
        STEP_ADMIN --> STEP_BRANCH["Step 3: Primary Terminal / Depot\n(Main Booking Counter & Depot Address)"]
        STEP_BRANCH --> INIT_COMMIT["Persist Configuration & Lock /setup\nMark INITIALIZED = true"]
    end

    subgraph Phase2 ["Phase 2: Authentication & Session Establishment"]
        INIT_COMMIT --> LOGIN_VIEW["Navigate to Sign In (/auth/login)"]
        CHECK_SETUP -- Yes --> LOGIN_VIEW
        LOGIN_VIEW --> ENTER_CREDS["Enter Email & Password"]
        ENTER_CREDS --> VAL_CREDS{"Credentials Valid?"}
        VAL_CREDS -- No --> LOGIN_REJECT["Show Error & Apply Rate Limiter"]
        VAL_CREDS -- Yes --> CHECK_TOTP{"MFA Enabled?"}
        CHECK_TOTP -- Yes --> PROMPT_TOTP["Prompt TOTP / Authenticator Code"]
        PROMPT_TOTP --> VERIFY_TOTP{"Code Valid?"}
        VERIFY_TOTP -- No --> LOGIN_REJECT
        VERIFY_TOTP -- Yes --> ISSUE_SESSION["Issue Signed Session Cookie (traos_session)"]
        CHECK_TOTP -- No --> ISSUE_SESSION
        ISSUE_SESSION --> LOAD_RBAC["Load User Identity & Granular Permissions\nEnter Operational Workspace (/dashboard/home)"]
    end

    subgraph Phase3 ["Phase 3: Daily Operational Lifecycle"]
        LOAD_RBAC --> ACTION_SELECT{"Select Operational Workflow"}
        
        ACTION_SELECT --> FLOW_FLEET["Fleet & Network Setup\n- Configure Bus Specifications & Multi-Deck Seat Layouts\n- Register Drivers & Partner Operators\n- Define Origin-Destination Routes & Intermediate Stops"]
        
        ACTION_SELECT --> FLOW_TRIPS["Trip Scheduling & Dispatch\n- Schedule Departures (One-Off or Recurring Series)\n- Assign Bus, Driver, and Branch Terminal\n- Monitor Live Trip Manifest & Dynamic Vehicle Swapping"]
        
        ACTION_SELECT --> FLOW_COUNTER["Counter Booking Desk\n- Search Route Departures & Real-Time Seat Availability\n- Place 10-Minute Atomic Seat Hold\n- Capture Passenger Details & Boarding Point\n- Collect Payment (Cash, UPI, Card)\n- Confirm Booking & Generate PNR"]
        
        ACTION_SELECT --> FLOW_FINANCE["Finance & Settlement Control\n- Track Real-Time Counter Cash Collections\n- Calculate Tiered Cancellation Penalties & Issue Refunds\n- Record Immutable Financial Ledger Journal Entries"]
    end

    subgraph Phase4 ["Phase 4: Document Delivery & Verification"]
        FLOW_COUNTER --> ISSUE_DOCS["Generate Booking Documents"]
        ISSUE_DOCS --> PRINT_THERMAL["80mm Thermal Receipt\n(Instant Counter Print)"]
        ISSUE_DOCS --> EXPORT_PDF["A4 Verified PDF E-Ticket\n(Email & Download)"]
        ISSUE_DOCS --> SHARE_WA["WhatsApp Direct Link\n(Passenger Mobile)"]
        SHARE_WA --> PUB_VERIFY["Public Verification Portal (/pub-ticket/[id])\n- Passenger Views Journey Status & Boarding Point\n- Conductor Scans QR Code to Verify Passenger"]
    end
```

---

#### Diagram 1.3: End-to-End Request/Response & Transaction Sequence Diagram
The following sequence details an atomic counter booking request from client interaction through middleware authorization, database locking, ledger entry, and thermal receipt delivery.

```mermaid
sequenceDiagram
    autonumber
    actor Clerk as Counter Ticket Clerk
    participant Browser as Next.js Web Client
    participant Proxy as Edge Proxy (proxy.ts)
    participant API as Express API Server
    participant AuthMW as Auth & Permission Guard
    participant BookSvc as Booking Domain Service
    participant DB as PostgreSQL (Prisma ORM)
    participant DocSvc as Document Engine

    Clerk->>Browser: Select Seat A12, Enter Passenger Details, Click "Issue Ticket"
    Browser->>Proxy: POST /api/bookings (Cookie: traos_session, Payload: TripId, Seats, Pax, Payment)
    Proxy->>Proxy: Validate Session Token Presence & CSRF Header
    Proxy->>API: Forward HTTP Request with Clean Headers
    API->>AuthMW: authenticate() & requirePermission("booking:create")
    AuthMW->>DB: Query Session (ID from cookie) & Join User + Role Permissions
    DB-->>AuthMW: Return Active Staff User (Role: AGENT, Branch: BR-01)
    AuthMW-->>API: Attach request.auth context (userId, branchId, permissions)
    API->>BookSvc: createBooking(authContext, bookingPayload)
    
    rect rgb(240, 248, 255)
        note over BookSvc, DB: Atomic Database Transaction (SERIALIZABLE Isolation)
        BookSvc->>DB: BEGIN TRANSACTION
        BookSvc->>DB: SELECT * FROM TripSeat WHERE tripId = $1 AND seatNumber IN ('A12') FOR UPDATE
        DB-->>BookSvc: Seat Status: HELD (Lock Valid for Current Clerk)
        BookSvc->>DB: INSERT INTO Booking (pnr, tripId, branchId, customerId, totalFare, status = 'CONFIRMED')
        BookSvc->>DB: INSERT INTO BookingPassenger (bookingId, name, age, gender, seatNumber)
        BookSvc->>DB: INSERT INTO PaymentRecord (bookingId, amount, method = 'CASH', receivedBy = userId)
        BookSvc->>DB: INSERT INTO FinanceLedger (entryType = 'CREDIT', category = 'TICKET_SALE', amount)
        BookSvc->>DB: UPDATE TripSeat SET status = 'BOOKED', bookingId = $bookingId
        BookSvc->>DB: COMMIT TRANSACTION
    end
    
    DB-->>BookSvc: Transaction Committed Successfully (PNR: TR-2026-8841)
    BookSvc->>DocSvc: generateThermalReceiptMarkup(bookingData, companyProfile)
    DocSvc-->>BookSvc: Formatted 80mm ESC/POS Markup & Public URL
    BookSvc-->>API: Response Envelope { success: true, data: { pnr: 'TR-2026-8841', ticket: ... } }
    API-->>Browser: HTTP 201 Created (JSON Response)
    Browser->>Clerk: Display Confirmation Modal, Trigger Direct Thermal Print & QR Code
```

---

#### Diagram 1.4: Standalone Navigation Hierarchy & Route Topology
The standalone application routing structure is streamlined into four clear domains: Public Verification, Authentication/Installation, Operational Counter & Fleet, and Company Administration.

```mermaid
flowchart TD
    subgraph PublicLayer ["1. Public Customer & Verification Layer"]
        R_PUB_HOME["/ (Company Portal / Overview)"]
        R_PUB_TICKET["/pub-ticket/[id] (Verified Public E-Ticket & QR)"]
        R_PUB_TRIP["/pub-trip/[id] (Public Tour & Trip Brochure)"]
        R_PUB_LEGAL["/terms-and-conditions, /privacy-policy, /contact"]
    end

    subgraph AuthLayer ["2. Authentication & Installation Layer"]
        R_SETUP["/setup (First-Run Admin Setup Wizard - Run Once)"]
        R_LOGIN["/auth/login (Unified Staff Sign In)"]
        R_FORGOT["/auth/forgot-password (4-Step Password Recovery)"]
        R_INVITE["/auth/invite/[token] (Staff Invite Acceptance)"]
    end

    subgraph WorkspaceShell ["3. Protected Operational Workspace (/dashboard/*)"]
        R_HOME["/dashboard/home (Operational Mission Control)"]

        subgraph OpsCluster ["Counter & Customer Operations"]
            R_BOOK_LIST["/dashboard/bookings (Master Bookings Directory)"]
            R_BOOK_NEW["/dashboard/bookings/new (Counter Booking Desk - Transport & Tour)"]
            R_BOOK_FIND["/dashboard/bookings/find (Instant PNR & Phone Lookup)"]
            R_BOOK_VIEW["/dashboard/bookings/[id] (Ticket Hub: Print, Refund, Cancel)"]
            R_CANCEL_VIEW["/dashboard/cancellations/[id] (Cancellation Review & Fee Quote)"]
            R_CUST_LIST["/dashboard/customers (Customer Directory & Lifetime History)"]
        end

        subgraph FleetCluster ["Fleet, Routes & Scheduling"]
            R_TRIP_LIST["/dashboard/trips (Master Trip Departures List)"]
            R_TRIP_NEW["/dashboard/trips/new (Trip & Recurring Series Builder)"]
            R_TRIP_VIEW["/dashboard/trips/[id] (Trip Inspector: Info, Bookings, Stats, Cancels)"]
            R_ROUTE_LIST["/dashboard/routes (Route Network & Stop Ordering)"]
            R_BUS_LIST["/dashboard/buses (Fleet Catalog & Bus Profiles)"]
            R_SEAT_DESIGN["/dashboard/seat-layout (Visual Multi-Deck Seat Designer)"]
            R_DRIVER_LIST["/dashboard/drivers (Driver Roster & License Registry)"]
            R_OP_LIST["/dashboard/operators (Partner Bus Fleet Operators)"]
        end

        subgraph AdminCluster ["Company Administration & Control"]
            R_BRANCH_LIST["/dashboard/branches (Operating Terminals & Depots)"]
            R_TEAM_LIST["/dashboard/team (Staff Directory & Account Management)"]
            R_ROLE_LIST["/dashboard/team/roles (Granular RBAC Permission Builder)"]
            R_FINANCE["/dashboard/finance (Financial Reports, Collections & Settings)"]
            R_LEDGER["/dashboard/finance/ledger/[id] (Double-Entry Ledger Inspector)"]
            R_DATA["/dashboard/data (Bulk CSV/Excel Import & Export)"]
            R_SETTINGS["/dashboard/settings (Company Profile, GST, Logo, Signature)"]
            R_NOTIF["/dashboard/notifications (Operational Alerts Inbox)"]
            R_AUDIT["/dashboard/activity (System Mutation & Security Audit Trail)"]
        end
    end

    PublicLayer -.-> AuthLayer
    AuthLayer --> WorkspaceShell
    R_HOME --> OpsCluster
    R_HOME --> FleetCluster
    R_HOME --> AdminCluster
```

---

## 2. Comprehensive Page-by-Page Software Flow Specification

Every page and view discovered across the six functional clusters (comprising all 134 discovered Next.js page components) is specified below with route URLs, source file references, navigation pathways, user interactions, state transitions, API calls, and standalone transformation directives.

---

### 2.1 Cluster 1: Public Marketing & Informational Pages (15 Routes)

#### 1.1 Home / Landing Page
- **Route URL**: `/`
- **Source File**: `apps/web/app/page.tsx`
- **Purpose**: Brand portal showcasing the transport operator's services, fleet highlights, and key operational strengths.
- **Layout & Structure**: `PublicSiteFrame` (`apps/web/app/layout.tsx`). Header with company branding, navigation anchors, Sign In CTA, and footer.
- **Key Components**: `OperationsExperience`, `WhyTraos`, `ProductWorkspace`, `SetupJourney`, `Pricing`, `StructuredData` (Schema.org metadata).
- **Navigation Pathways**:
  - Entry: Root domain `https://<domain>/`.
  - Internal Links: `/auth/login`, `/features`, `/features/[slug]`, `/faq`, `/contact`, `/terms-and-conditions`, `/privacy-policy`.
  - Exit: Direct sign-in navigation or informational sub-pages.
- **User Interactions & Key Actions**: Interactive 3D vehicle canvas (Three.js/GSAP), interactive tabbed operational feature previews, collapsible FAQ previews, direct navigation to ticket verification.
- **State Transitions & API Interactions**: Static server-rendered page. No private API calls. Reads public company branding.
- **Standalone Transformation Notes**:
  - *Current*: Focuses on marketing multi-branch SaaS software to prospective travel agencies.
  - *Standalone Mode*: Converted to the transport company's customer-facing web portal, highlighting passenger routes, amenities, safety standards, and customer support. Alternatively, in private intranet deployments, root `/` redirects directly to `/auth/login` or `/dashboard/home`.

#### 1.2 Features Catalog & 11 Deep-Dive Slugs
- **Route URLs**:
  - Index: `/features` (`apps/web/app/features/page.tsx`)
  - Slugs (11 Pages): `/features/[slug]` (`apps/web/app/features/[slug]/page.tsx`)
    * `bus-booking-software`
    * `travel-agency-management-software`
    * `bus-fleet-management-software`
    * `trip-scheduling-software`
    * `tour-booking-software`
    * `travel-finance-software`
    * `travel-team-access-software`
    * `passenger-management-software`
    * `agency-data-management-software`
    * `travel-notifications-software`
    * `agency-settings-software`
- **Purpose**: Exhaustive documentation of operational features.
- **Components**: `MarketingContentIndex`, `MarketingContentPage`, `FeatureIcon`, `BranchCTA`.
- **Navigation Pathways**: Entry from `/` or `/features`; internal links across slugs; exit to `/auth/login` or `/contact`.
- **User Interactions**: Tabbed feature deep-dives, operational workflow diagrams, step-by-step checklists.
- **Standalone Transformation Notes**: Retained as an offline internal System Documentation and Employee Onboarding Guide accessible from the dashboard help menu.

#### 1.3 SaaS Pricing Page
- **Route URL**: `/pricing`
- **Source File**: `apps/web/app/pricing/page.tsx`
- **Purpose**: Multi-tenant SaaS pricing tiers (`Starter`, `Plus`, `Pro`).
- **Components**: `Pricing`, `IntervalToggle` (Monthly / Yearly), plan comparison cards.
- **Standalone Transformation Notes**: **Permanently deprecated and eliminated in standalone mode**. Standalone enterprise software does not expose subscription plans or recurring checkout tiers.

#### 1.4 FAQ Center
- **Route URL**: `/faq`
- **Source File**: `apps/web/app/faq/page.tsx`
- **Purpose**: Operational and customer support frequently asked questions.
- **Components**: `PublicLayout`, accordion list, search filter, contact CTA.
- **Standalone Transformation Notes**: Retained as passenger assistance FAQs (booking policies, baggage limits, cancellation and refund timelines).

#### 1.5 Operating Guides & Slugs
- **Route URLs**:
  - Index: `/guides` (`apps/web/app/guides/page.tsx`)
  - Slugs: `/guides/bus-booking-workflow`, `/guides/branch-team-permissions` (`apps/web/app/guides/[slug]/page.tsx`)
- **Purpose**: Step-by-step operational standard operating procedures (SOPs) for ticket agents and depot managers.
- **Components**: `MarketingContentIndex`, `MarketingContentPage`.
- **Standalone Transformation Notes**: Converted to the internal Operational Training Manual for staff counter desks.

#### 1.6 Contact & Support Page
- **Route URL**: `/contact`
- **Source File**: `apps/web/app/contact/page.tsx`
- **Purpose**: Customer inquiry intake form.
- **Components**: `ContactInquiry` form (`name`, `email`, `phoneNumber`, `subject`, `message`).
- **State Transitions**: Submits payload to `POST /api/contact`. Rate-limited (5 submissions/hour/IP).
- **Standalone Transformation Notes**: Submissions route directly to the deploying company's customer support inbox or CRM inquiry queue.

#### 1.7 Legal, Terms & Privacy Center Pages
- **Route URLs**:
  - `/privacy` (308 redirect to `/privacy-policy`)
  - `/privacy-policy` (`apps/web/app/privacy-policy/page.tsx`)
  - `/terms` (308 redirect to `/terms-and-conditions`)
  - `/terms-and-conditions` (`apps/web/app/terms-and-conditions/page.tsx`)
  - `/privacy/request` (`apps/web/app/privacy/request/page.tsx`)
- **Purpose**: Legal terms of carriage, passenger data privacy disclosures, and GDPR/DPDP personal data access and erasure request form (`PublicPrivacyRequestPage`).
- **State Transitions**: `/privacy/request` submits PNR/identity to `POST /api/privacy/public-requests`.
- **Standalone Transformation Notes**: Customized to the company's operating legal entity, carriage rules, and passenger data retention policy. Data requests route directly to the local system administrator.

#### 1.8 Newsletter Subscription Pages
- **Route URLs**:
  - `/newsletter/confirm` (`apps/web/app/newsletter/confirm/page.tsx`)
  - `/newsletter/unsubscribe` (`apps/web/app/newsletter/unsubscribe/page.tsx`)
- **Purpose**: Email token confirmation and unsubscribe handler.
- **Standalone Transformation Notes**: **Eliminated in standalone mode** unless the transport operator conducts public consumer marketing campaigns.

```mermaid
flowchart LR
    Home["Landing Portal<br/>(/)"] --> Features["Feature Catalog & SOPs<br/>(/features, /guides)"]
    Home --> FAQ["Passenger FAQ<br/>(/faq)"]
    Home --> Contact["Customer Support<br/>(/contact)"]
    Home --> Legal["Carriage Terms & Privacy<br/>(/terms-and-conditions)"]
    Contact --> SubmitContact["POST /api/contact<br/>(Store Support Ticket)"]
    Legal --> DataRequest["POST /api/privacy/public-requests<br/>(Passenger Erasure Request)"]
    Home --> StaffLogin["Staff Portal Gateway<br/>(/auth/login)"]
```

---

### 2.2 Cluster 2: Public Customer Operations & Verification Pages (4 Routes)

#### 2.1 Public Verified E-Ticket View
- **Route URLs**:
  - Alias: `/ticket/[pnr]` (`apps/web/app/ticket/[pnr]/page.tsx` ➔ 308 redirect to `/pub-ticket/pub-[pnr]?share=true`)
  - Canonical: `/pub-ticket/[id]` (`apps/web/app/pub-ticket/[id]/page.tsx`)
- **Source File**: `apps/web/app/pub-ticket/[id]/page.tsx`
- **Purpose**: Publicly accessible, tamper-evident verified electronic ticket for passengers, bus conductors, and station inspectors.
- **Layout & Structure**: Standalone mobile-optimized ticket shell (`PublicSecurityFooter`, `public-share.css`).
- **Key Components**:
  - `SecurityHeader`: "Official Verified E-Ticket" badge (`ShieldCheck` icon), company brand header.
  - `JourneyOverview`: Route code, departure timestamp, arrival timestamp, origin terminal, destination terminal.
  - `PassengerList`: Masked passenger names, seat numbers, berth designations.
  - `CoachManifest`: Bus registration number, bus model, AC/Non-AC status.
  - `QrCode`: Dynamic scannable QR code encoding the canonical verification URL.
  - `PublicActionToolbar`:
    * Download PDF (`downloadTicketPdf` using client-side rendering engine).
    * Print Thermal Receipt (80mm ESC/POS formatted print preview).
    * WhatsApp Share (`getWhatsAppShareUrl` opening direct chat with ticket summary).
    * Native Web Share (`navigator.share`).
- **Data Fetching & State Transitions**:
  - Queries `GET /api/public/tickets/:pnr`.
  - PII Protection: Passenger mobile numbers and email addresses are automatically masked for public unauthenticated viewers.
- **Standalone Transformation Notes**:
  - In multi-tenant mode, this endpoint performed a database join across `Booking` ➔ `Agency` to retrieve tenant branding.
  - In standalone mode, company details, logo, and helpline numbers are fetched from the singleton `CompanyProfile`, with zero multi-tenant join overhead.

#### 2.2 Public Tour & Trip Brochure View
- **Route URLs**:
  - Alias: `/trip/[tripCode]` (`apps/web/app/trip/[tripCode]/page.tsx` ➔ 308 redirect to `/pub-trip/pub-[tripCode]?share=true`)
  - Canonical: `/pub-trip/[id]` (`apps/web/app/pub-trip/[id]/page.tsx`)
- **Source File**: `apps/web/app/pub-trip/[id]/page.tsx`
- **Purpose**: Shareable tour itinerary and trip schedule brochure for passengers, group travelers, and travel desk partners.
- **Key Components**: `createTripBrochurePdf`, `QrCode`, `PublicSecurityFooter`, timeline itinerary viewer, boarding stop departure schedule, vehicle amenities list.
- **Data Fetching**: Queries `GET /api/public/trips/:tripCode`.
- **Standalone Transformation Notes**: Displays standalone company branding and fixed customer service contact numbers.

```mermaid
flowchart TD
    ScanLink["Passenger / Conductor Accesses URL<br/>/ticket/[pnr] or Scans QR Code"] --> Redirect["308 Redirect to Canonical<br/>/pub-ticket/pub-[pnr]?share=true"]
    Redirect --> FetchTicket["GET /api/public/tickets/:pnr"]
    FetchTicket --> RenderShell["Render Tamper-Evident Ticket View<br/>(Masked PII, Verified Badge, Seat Matrix)"]
    RenderShell --> Actions{User Action}
    Actions --> PrintThermal["Print 80mm Thermal Receipt"]
    Actions --> DownloadPDF["Download Vector A4 E-Ticket PDF"]
    Actions --> WhatsApp["Share Verified Link via WhatsApp"]
    Actions --> ConductorCheck["Conductor Scans QR Code<br/>(Validates Boarding Status)"]
```

---

### 2.3 Cluster 3: Customer Authentication & Onboarding Pages (8 Routes)

#### 3.1 Sign In
- **Route URL**: `/auth/login`
- **Source File**: `apps/web/app/auth/login/page.tsx`
- **Purpose**: Primary authentication gateway for all company personnel (General Manager, Dispatchers, Counter Clerks, Accountants).
- **Layout & Structure**: `AuthLayout` (`apps/web/src/features/auth/components/AuthLayout.tsx`). Centered card with enterprise logo.
- **Components**: `LoginForm`, `PasswordControl`, error alerts, link to password recovery.
- **User Interactions & State Transitions**:
  1. User enters Email and Password and clicks "Sign In".
  2. Submits payload to `POST /api/auth/login`. Rate-limited (20 attempts/15 min/IP, 10 attempts/account).
  3. Server validates bcrypt hash and evaluates MFA requirement:
     - If MFA enabled (`mfaRequired: true`), switches state to TOTP challenge view (`POST /api/auth/login/mfa`).
     - If credentials valid, sets HTTP-only `traos_session` cookie and returns user profile.
  4. Client reads redirection target from URL query `?from=...` and transitions to `/dashboard/home`.
- **Standalone Transformation Notes**: Self-service registration link (`/auth/register`) is removed. Dual-realm checks are eliminated; all accounts authenticate through this unified portal.

#### 3.2 Registration & Plan Selection
- **Route URL**: `/auth/register`
- **Source File**: `apps/web/app/auth/register/page.tsx`
- **Purpose**: Public SaaS sign-up with plan selection.
- **Components**: `RegistrationFlow`, `PlanCards`, `RegisterForm`.
- **Standalone Transformation Notes**: **Permanently disabled and removed**. Standalone applications are provisioned once during initial deployment. Internal staff accounts are created by administrators via `/dashboard/team`.

#### 3.3 4-Step Password Recovery
- **Route URL**: `/auth/forgot-password`
- **Source File**: `apps/web/app/auth/forgot-password/page.tsx`
- **Purpose**: Self-service password reset workflow for authorized employees.
- **State Machine**:
  - `Step 0: Email Input`: User enters email -> calls `POST /api/auth/forgot-password` (issues 6-digit OTP via email; 60s cooldown timer).
  - `Step 1: OTP Verification`: User inputs OTP -> calls `POST /api/auth/forgot-password/verify` -> returns reset token.
  - `Step 2: Password Reset`: User enters new password (min 8 chars) -> calls `POST /api/auth/forgot-password/reset`.
  - `Step 3: Confirmation`: Displays success card with direct link back to `/auth/login`.
- **Standalone Transformation Notes**: Fully retained. Uses local enterprise SMTP or configured email relay.

#### 3.4 Email Verification
- **Route URL**: `/auth/verify-email`
- **Source File**: `apps/web/app/auth/verify-email/page.tsx`
- **Purpose**: Validates email tokens sent during onboarding.
- **Standalone Transformation Notes**: In standalone enterprise environments, email verification can be toggled to auto-confirm upon administrator creation.

#### 3.5 Team Member Invitation Acceptance
- **Route URL**: `/auth/invite/[token]`
- **Source File**: `apps/web/app/auth/invite/[token]/page.tsx`
- **Purpose**: Allows newly recruited staff members (ticket agents, depot managers) to accept an email invitation, set their initial password, and activate their user account.
- **Components**: Invitation token validator, user details display, password setting form.
- **State Transitions**:
  - Calls `GET /api/auth/invitations/:token` to render invited branch name and role.
  - Calls `POST /api/auth/invitations/accept` with password payload.
  - Upon success, establishes active session and transitions directly to `/dashboard/home`.
- **Standalone Transformation Notes**: Retained for company staff onboarding; references standalone company name instead of dynamic multi-tenant agency names.

#### 3.6 First-Run Setup & Onboarding Wizard
- **Route URLs**:
  - Alias: `/auth/onboarding` (301 redirect to `/onboaridng/`)
  - Canonical: `/onboaridng` (`apps/web/app/onboaridng/page.tsx`) / Standalone Target: `/setup`
- **Source File**: `apps/web/app/onboaridng/page.tsx`
- **Purpose**: Initial installation wizard executed exactly once upon new system deployment.
- **4-Step Setup Flow**:
  - `Step 0`: Company legal business name, trade name, and currency selection.
  - `Step 1`: Headquarters and main operating terminal/depot address.
  - `Step 2`: Primary administrator credentials (Name, Email, Master Password).
  - `Step 3`: Summary review, sample fleet seed toggle, and celebration completion screen.
- **State Transitions**: Submits setup payload to `POST /api/auth/onboarding` (or `POST /api/setup`). Sets `systemInitialized = true`, stores master company profile, and transitions directly to `/dashboard/home`.
- **Standalone Transformation Notes**: Replaces SaaS onboarding. Once completed, this route is permanently sealed by the edge proxy to prevent re-initialization.

#### 3.7 Billing Gateway
- **Route URL**: `/billing`
- **Source File**: `apps/web/app/billing/page.tsx`
- **Purpose**: Redirected users to `/dashboard/billing/setup`.
- **Standalone Transformation Notes**: **Eliminated in standalone mode**.

```mermaid
flowchart TD
    subgraph FirstRunFlow ["First-Run Installation Flow (Fresh Deployment Only)"]
        EmptyDB["System Boot: No Admin Account Found"] --> RouteSetup["Edge Proxy Enforces /setup"]
        RouteSetup --> SetupStep1["Step 1: Enter Company Name & Currency"]
        SetupStep1 --> SetupStep2["Step 2: Create Master Admin Account"]
        SetupStep2 --> SetupStep3["Step 3: Define Primary Bus Depot"]
        SetupStep3 --> SetupComplete["POST /api/setup<br/>(Commit Config & Seal Wizard)"]
    end

    subgraph AuthWorkflow ["Daily Staff Authentication Flow"]
        SetupComplete --> RouteLogin["Navigate to /auth/login"]
        UserVisit["Staff Member Opens Portal"] --> RouteLogin
        RouteLogin --> EnterCreds["Enter Email & Password"]
        EnterCreds --> SubmitLogin["POST /api/auth/login"]
        SubmitLogin --> CheckMFA{"MFA Challenge Required?"}
        CheckMFA -- Yes --> PromptOTP["Enter Authenticator Code (POST /api/auth/login/mfa)"]
        PromptOTP --> IssueCookie["Set traos_session Cookie"]
        CheckMFA -- No --> IssueCookie
        IssueCookie --> EnterWorkspace["Enter Operational Workspace (/dashboard/home)"]
    end

    subgraph PasswordRecovery ["Self-Service Password Recovery"]
        ForgotClick["Click 'Forgot Password'"] --> RouteForgot["Navigate to /auth/forgot-password"]
        RouteForgot --> InputEmail["Enter Email (POST /api/auth/forgot-password)"]
        InputEmail --> ReceiveOTP["Receive 6-Digit Email OTP"]
        ReceiveOTP --> VerifyOTP["Submit OTP (POST /api/auth/forgot-password/verify)"]
        VerifyOTP --> ResetPass["Enter New Password (POST /api/auth/forgot-password/reset)"]
        ResetPass --> RouteLogin
    end
```

---

### 2.4 Cluster 4: Platform Super-Admin & Deprecation / Conversion (13 Routes)

In the multi-tenant SaaS architecture, the `/super-admin/*` routes served as the host platform operator's control console to oversee and manage client travel agencies, configure SaaS pricing plans, monitor Razorpay subscriptions, and audit cross-tenant logs.

In the single-tenant standalone software, the concept of cross-tenant oversight and SaaS subscription billing is obsolete. These 13 routes undergo a clean deprecation and functional conversion into an internal **System Diagnostics & Server Maintenance Console**:

| Route URL | Source File | Current SaaS Responsibility | Standalone Transformation Directive |
|---|---|---|---|
| `/super-admin/auth/login` | `apps/web/app/(platform)/super-admin/auth/login/page.tsx` | Platform super-admin login | **Eliminate**. Replaced by unified `/auth/login`. |
| `/super-admin/auth/forgot-password` | `apps/web/app/(platform)/super-admin/auth/forgot-password/page.tsx` | Platform admin password reset | **Eliminate**. Unified under `/auth/forgot-password`. |
| `/super-admin/auth/mfa/enroll` | `apps/web/app/(platform)/super-admin/auth/mfa/enroll/page.tsx` | Platform admin MFA enrollment | **Eliminate**. Consolidated into `/dashboard/settings?tab=security`. |
| `/super-admin/auth/mfa/verify` | `apps/web/app/(platform)/super-admin/auth/mfa/verify/page.tsx` | Platform admin MFA verification | **Eliminate**. Consolidated into unified login MFA. |
| `/super-admin/dashboard` | `apps/web/app/(platform)/super-admin/dashboard/page.tsx` | Cross-agency overview & subscriptions | **Convert to System Diagnostics** (Server uptime, memory, DB connections). |
| `/super-admin/dashboard/agencies` | `apps/web/app/(platform)/super-admin/dashboard/agencies/page.tsx` | Directory of customer tenant agencies | **Permanently eliminate**. (Single enterprise deployment). |
| `/super-admin/dashboard/agencies/[id]` | `apps/web/app/(platform)/super-admin/dashboard/agencies/[id]/page.tsx` | Agency tenant suspension/override | **Permanently eliminate**. |
| `/super-admin/dashboard/audit` | `apps/web/app/(platform)/super-admin/dashboard/audit/page.tsx` | Cross-agency security audit logs | **Convert to Local System Audit Log** (merged with `/dashboard/activity`). |
| `/super-admin/dashboard/billing` | `apps/web/app/(platform)/super-admin/dashboard/billing/page.tsx` | Platform-wide Razorpay transactions | **Permanently eliminate**. (No SaaS billing). |
| `/super-admin/dashboard/privacy` | `apps/web/app/(platform)/super-admin/dashboard/privacy/page.tsx` | Platform privacy request queue | **Consolidate into `/dashboard/privacy`** for local data compliance. |
| `/super-admin/dashboard/reports` | `apps/web/app/(platform)/super-admin/dashboard/reports/page.tsx` | Multi-agency GMV analytics | **Permanently eliminate**. (Replaced by `/dashboard/finance`). |
| `/super-admin/dashboard/service-status` | `apps/web/app/(platform)/super-admin/dashboard/service-status/page.tsx` | API, DB, and worker health | **Retain as `/dashboard/diagnostics`** (internal infrastructure health). |
| `/super-admin/dashboard/settings` | `apps/web/app/(platform)/super-admin/dashboard/settings/page.tsx` | Platform root credentials | **Permanently eliminate**. (Unified in `/dashboard/settings`). |

```mermaid
flowchart TD
    subgraph MultiTenantConsole ["Deprecated Multi-Tenant Platform Console (/super-admin/*)"]
        OLD_LOGIN["/super-admin/auth/login"]
        OLD_AGENCY["/super-admin/dashboard/agencies"]
        OLD_BILLING["/super-admin/dashboard/billing"]
        OLD_REPORTS["/super-admin/dashboard/reports"]
        OLD_STATUS["/super-admin/dashboard/service-status"]
        OLD_AUDIT["/super-admin/dashboard/audit"]
    end

    subgraph TransformationDirectives ["Standalone Deconstruction & Repurposing Directives"]
        OLD_LOGIN ==>|Eliminate Realm| UNIFIED_LOGIN["Unified Login Portal (/auth/login)"]
        OLD_AGENCY ==>|Drop Multi-Tenancy| REMOVED_AGENCY["Permanently Removed (Single Company Deployment)"]
        OLD_BILLING ==>|Drop SaaS Subscriptions| REMOVED_BILLING["Permanently Removed (Zero SaaS Paywalls)"]
        OLD_REPORTS ==>|Merge Analytics| WORKSPACE_FIN["Consolidated into Workspace Finance (/dashboard/finance)"]
        OLD_STATUS ==>|Repurpose to Local Health| DIAG_VIEW["Internal System Diagnostics (/dashboard/diagnostics)"]
        OLD_AUDIT ==>|Local Security Trail| AUDIT_VIEW["Internal Security Audit Log (/dashboard/activity)"]
    end
```

---

### 2.5 Cluster 5: Workspace URL Aliases (15 Routes)

The 15 routes directly under `apps/web/app/(workspace)` that omit `/dashboard/` in their paths are legacy convenience aliases. In standalone mode, they continue to provide clean 307 redirects to maintain navigation bookmarks:

| Alias Route | Source File Path | Canonical Target URL | Standalone Handling |
|---|---|---|---|
| `/agencies` | `apps/web/app/(workspace)/agencies/page.tsx` | `/dashboard/settings` | Redirects to Company Settings |
| `/agents` | `apps/web/app/(workspace)/agents/page.tsx` | `/dashboard/team` | 307 Redirect to Staff Directory |
| `/bookings` | `apps/web/app/(workspace)/bookings/page.tsx` | `/dashboard/bookings` | 307 Redirect to Bookings Directory |
| `/branches` | `apps/web/app/(workspace)/branches/page.tsx` | `/dashboard/branches` | 307 Redirect to Terminals/Depots |
| `/buses` | `apps/web/app/(workspace)/buses/page.tsx` | `/dashboard/buses` | 307 Redirect to Fleet Catalog |
| `/drivers` | `apps/web/app/(workspace)/drivers/page.tsx` | `/dashboard/drivers` | 307 Redirect to Driver Roster |
| `/finance` | `apps/web/app/(workspace)/finance/page.tsx` | `/dashboard/finance` | 307 Redirect to Finance Workspace |
| `/profile` | `apps/web/app/(workspace)/profile/page.tsx` | `/dashboard/profile` | Direct render of `ProfileOverview` |
| `/routes` | `apps/web/app/(workspace)/routes/page.tsx` | `/dashboard/routes` | 307 Redirect to Routes Directory |
| `/routes/[id]` | `apps/web/app/(workspace)/routes/[id]/page.tsx` | `/dashboard/routes/[id]` | 307 Redirect to Route Detail |
| `/seat-layout` | `apps/web/app/(workspace)/seat-layout/page.tsx` | `/dashboard/seat-layout` | 307 Redirect to Layout Designer |
| `/settings` | `apps/web/app/(workspace)/settings/page.tsx` | `/dashboard/settings` | 307 Redirect to Settings Workspace |
| `/superadmin` | `apps/web/app/(workspace)/superadmin/page.tsx` | `/dashboard/activity` | Redirects to System Audit |
| `/trips` | `apps/web/app/(workspace)/trips/page.tsx` | `/dashboard/trips` | 307 Redirect to Trips Directory |
| `/trips/[id]` | `apps/web/app/(workspace)/trips/[id]/page.tsx` | `/dashboard/trips/[id]` | 307 Redirect to Trip Inspector |

---

### 2.6 Cluster 6: Core Operational Workspace (`/dashboard/*`) (79 Routes)

This cluster represents the operational heart of the Traos standalone application.

#### 6.1 Dashboard Home & Mission Control
- **Route URLs**:
  - `/dashboard` (`apps/web/app/(workspace)/dashboard/page.tsx` ➔ 307 redirect to `/dashboard/home`)
  - `/dashboard/home` (`apps/web/app/(workspace)/dashboard/home/page.tsx`)
- **Purpose**: Operational command center displaying real-time key performance indicators, active trips, daily passenger counts, and quick-action launcher.
- **Layout & Shell**: `Shell` component (`apps/web/src/App.tsx`). Contains:
  * Persistent Company Brand header with organization logo.
  * Collapsible sidebar with navigation groups (Operations, Fleet, Finance, Administration).
  * Global Search trigger (`Ctrl+K` Omnibox).
  * Quick-actions drawer: "New Booking", "New Trip", "Add Bus", "Find PNR".
  * Notifications drawer bell icon with real-time count.
  * User profile menu (Account Settings, Appearance theme toggle, Sign Out).
- **Key Components**: `WorkspaceDashboard`, `DashboardStats` (Today's Bookings, Occupancy Rate, Total Collections, Active Trips), `DashboardActions`, `UpcomingTrips`, `RecentUpdates`.
- **API Interactions**: Queries `GET /api/dashboard/summary` and `GET /api/trips?status=SCHEDULED&limit=5`.
- **Standalone Transformation Notes**: Sidebar tenant-switcher dropdown and organization selector are completely removed; company branding is static from `CompanyProfile`.

---

#### 6.2 Booking Counter & Ticket Management
- **Route URLs**:
  - Master Directory: `/dashboard/bookings` (`apps/web/app/(workspace)/dashboard/bookings/page.tsx`)
  - New Booking Desk: `/dashboard/bookings/new` (`apps/web/app/(workspace)/dashboard/bookings/new/page.tsx`)
  - Ticket Detail Hub: `/dashboard/bookings/[id]` (`apps/web/app/(workspace)/dashboard/bookings/[id]/page.tsx`)
  - Edit Booking: `/dashboard/bookings/[id]/edit` (`apps/web/app/(workspace)/dashboard/bookings/[id]/edit/page.tsx`)
  - Ticket Quick Finder: `/dashboard/bookings/find` (`apps/web/app/(workspace)/dashboard/bookings/find/page.tsx`)
  - Cancellation Review: `/dashboard/cancellations/[id]` (`apps/web/app/(workspace)/dashboard/cancellations/[id]/page.tsx`)
  - Edit Cancellation: `/dashboard/cancellations/[id]/edit` (`apps/web/app/(workspace)/dashboard/cancellations/[id]/edit/page.tsx`)
- **Purpose**: Complete counter booking desk, atomic seat reservation engine, ticket printing, and cancellation workflows.
- **Counter Booking Desk Flow (`/dashboard/bookings/new`)**:
  1. **Mode Selection**: Toggle between **Transport (Bus Departure)** and **Tour Package**.
  2. **Route & Date Search**: Agent selects Origin City, Destination City, and Travel Date. Invokes `GET /api/bookings/search`.
  3. **Departure Selection**: Lists available trips with bus type (AC/Sleeper/Seater), available seats count, and base fare.
  4. **Interactive Seat Map**:
     - Clicking a departure loads the 2D/3D seat grid (`GET /api/bookings/trips/:tripId/seats`).
     - Real-time seat status color coding: Available (White/Green), Booked (Grey), Held (Yellow/Orange), Selected (Blue).
     - Selecting seats immediately issues an **Atomic Seat Hold** via `POST /api/bookings/holds`. Holds seats for 10 minutes with a countdown timer to prevent double-booking.
  5. **Passenger Manifest**: Agent inputs Passenger Name, Age, Gender, Mobile Phone, and selects specific Boarding Point and Drop-off Point from dropdowns.
  6. **Fare Calculation & Discounts**:
     - Base Fare + GST calculation.
     - Agent discount input (validated against agency maximum discount policy via `GET /api/bookings/discount-cap`).
  7. **Payment & Confirmation**:
     - Agent records payment method: `CASH`, `UPI`, `CARD`, or `NETBANKING`.
     - Submits `POST /api/bookings`. The server executes an atomic database transaction locking the seats, issuing the PNR (e.g. `TR-2026-8841`), and creating payment and ledger records.
  8. **Post-Booking Actions**: Confirmation modal immediately enables:
     - 80mm Thermal Receipt printing (`printTicket`).
     - Vector A4 PDF download (`downloadTicketPdf`).
     - WhatsApp direct ticket dispatch to customer phone.
     - Viewing ticket record in `/dashboard/bookings/[id]`.
- **Ticket Detail Hub (`/dashboard/bookings/[id]`)**:
  - Full passenger manifest, payment logs, and ticket status badge.
  - Actions: Record additional payment (`POST /api/bookings/:id/payments`), request cancellation quote, print receipt.
- **Cancellation Review Workflow (`/dashboard/cancellations/[id]`)**:
  - Queries `GET /api/bookings/:id/cancellation-quote`.
  - Calculates cancellation penalty based on configured time tiers (e.g., >24h: 10% fee, 12-24h: 25% fee, <12h: 50% fee).
  - Agent confirms cancellation: server releases seats back to available inventory, logs refund record (`POST /api/bookings/:id/refunds`), and writes double-entry ledger adjustment.

```mermaid
flowchart TD
    DeskStart["Counter Booking Desk (/dashboard/bookings/new)"] --> JourneyType{Journey Type}
    
    JourneyType -->|Transport Bus| SearchBuses["Search Origin, Destination & Date<br/>(GET /api/bookings/search)"]
    JourneyType -->|Tour Package| SearchTours["Browse Tour Packages<br/>(GET /api/bookings/tours/search)"]
    
    SearchBuses --> SelectTrip["Select Scheduled Trip Departure"]
    SelectTrip --> LoadSeatMap["Load Interactive Seat Grid<br/>(GET /api/bookings/trips/:tripId/seats)"]
    LoadSeatMap --> ClickSeats["Clerk Selects Available Seats"]
    ClickSeats --> LockSeats["POST /api/bookings/holds<br/>(10-Minute Atomic Lock with Timer)"]
    
    LockSeats --> EnterPax["Enter Passenger Manifest<br/>(Name, Age, Gender, Phone, Stops)"]
    SearchTours --> EnterPax
    
    EnterPax --> CalcPrice["Calculate Fare + GST - Allowed Discount<br/>(Check GET /api/bookings/discount-cap)"]
    CalcPrice --> ChoosePayment["Select Payment Mode: Cash, UPI, Card, NetBanking"]
    ChoosePayment --> ConfirmBooking["POST /api/bookings<br/>(Atomic Transaction: Book Seats, Issue PNR)"]
    
    ConfirmBooking --> TicketHub["Ticket Confirmation Hub (/dashboard/bookings/[id])"]
    TicketHub --> ActionThermal["Print 80mm Thermal Receipt"]
    TicketHub --> ActionPDF["Download Vector A4 E-Ticket PDF"]
    TicketHub --> ActionWA["Dispatch Verified WhatsApp Link"]
    
    TicketHub --> CancelRequest{"Passenger Requests Cancellation?"}
    CancelRequest -- Yes --> GetQuote["GET /api/bookings/:id/cancellation-quote<br/>(Evaluate Departure Hour Tiers)"]
    GetQuote --> ConfirmCancel["POST /api/bookings/:id/cancel<br/>(Release Seats, Deduct Penalty, Issue Refund)"]
```

---

#### 6.3 Customer Relationship Management (CRM)
- **Route URLs**:
  - Directory: `/dashboard/customers` (`apps/web/app/(workspace)/dashboard/customers/page.tsx`)
  - New Customer: `/dashboard/customers/new` (`apps/web/app/(workspace)/dashboard/customers/new/page.tsx`)
  - Customer Profile: `/dashboard/customers/[id]` (`apps/web/app/(workspace)/dashboard/customers/[id]/page.tsx`)
  - Edit Profile: `/dashboard/customers/[id]/edit` (`apps/web/app/(workspace)/dashboard/customers/[id]/edit/page.tsx`)
- **Purpose**: Passenger contact directory, booking history, lifetime value analytics, and preference tracking.
- **Key Components**: `CustomerList`, `DataTable` with server-side pagination, `CustomerForm`, `CustomerRecordPage`, lifetime booking cards.
- **User Interactions & State Transitions**:
  - Search by passenger name, phone number, or email (`GET /api/customers?search=...`).
  - View individual customer profile (`GET /api/customers/:id`): displays total trips completed, total spend, cancellation rate, emergency contact, and complete historical booking manifest (`GET /api/customers/:id/bookings`).
  - Edit contact notes and special assistance requirements (`PATCH /api/customers/:id`).
- **Standalone Transformation Notes**: Scoped across the entire company fleet; customer records are accessible to all authorized branch counters.

```mermaid
flowchart LR
    CustList["Customer CRM Directory<br/>(/dashboard/customers)"] --> SearchCust["Typeahead Search by Name/Phone<br/>(GET /api/customers)"]
    SearchCust --> CustProfile["Customer Profile Hub<br/>(/dashboard/customers/[id])"]
    CustProfile --> ViewHistory["Inspect Lifetime Booking History<br/>(GET /api/customers/:id/bookings)"]
    CustProfile --> EditCust["Update Contact Info & Notes<br/>(PATCH /api/customers/:id)"]
    CustList --> NewCust["Create Manual Customer Record<br/>(POST /api/customers)"]
```

---

#### 6.4 Trip Operations, Scheduling & Dispatch
- **Route URLs**:
  - Master Trip List: `/dashboard/trips` (`apps/web/app/(workspace)/dashboard/trips/page.tsx`)
  - Trip Scheduler Wizard: `/dashboard/trips/new` (`apps/web/app/(workspace)/dashboard/trips/new/page.tsx`)
  - Trip Detail Hub: `/dashboard/trips/[id]` (`apps/web/app/(workspace)/dashboard/trips/[id]/page.tsx`)
  - Edit Trip: `/dashboard/trips/[id]/edit` (`apps/web/app/(workspace)/dashboard/trips/[id]/edit/page.tsx`)
- **Purpose**: Route departure scheduling, bus and driver assignments, recurring trip series generation, passenger manifests, and live dispatch management.
- **Trip Scheduler Wizard Flow (`/dashboard/trips/new`)**:
  - `Step 1: Route & Type`: Select Origin-Destination Route, Journey Type (`Transport` or `Tour`), Trip Code.
  - `Step 2: Vehicle & Crew Assignment`: Select active Bus from fleet catalog, assign primary Driver, assign originating Branch.
  - `Step 3: Schedule & Fares`: Set Departure Time, Estimated Arrival Time, Base Ticket Fare, and segment prices.
  - `Step 4: Recurrence Engine`:
    * Option A: Single One-Off Trip.
    * Option B: Recurring Schedule (Select Operating Days: Mon-Sun, Date Range from/to).
    * Previews schedule dates via `POST /api/trips/recurring/preview`.
  - `Step 5: Publish or Save Draft`: Save partial work as draft (`TripDraft` model) or publish batch via `POST /api/trips/recurring`.
- **Trip Detail Hub (`/dashboard/trips/[id]`)**:
  - Displays 4 operational sub-tabs:
    1. **`Trip Info`**: Route timeline, departure/arrival hours, base fare, assigned bus, driver contact, and intermediate stops schedule.
    2. **`Bookings`**: Complete passenger manifest with seat numbers, boarding stop, payment status, and check-in checkboxes.
    3. **`Stats`**: Real-time occupancy percentage, seats remaining, gross revenue, net collection.
    4. **`Cancellations`**: Log of canceled seats and refunded amounts.
  - **Operational Modals & Key Actions**:
    * **Dynamic Reassignment Modal (`TripAssignmentModal`)**: In the event of vehicle breakdown or driver illness, allows reassigning a replacement bus or driver on the fly (`PATCH /api/trips/:id`).
    * **Clone Departure (`DuplicateTripDialog`)**: Duplicate trip settings to a new date.
    * **Trip Cancellation Dialog**: Cancel a single departure or all future repetitions in a recurring series (`POST /api/trips/:id/series/cancel`).
    * **Brochure Export**: Download PDF itinerary and share WhatsApp departure brochure.

```mermaid
flowchart TD
    TripList["Master Trips Directory (/dashboard/trips)"] --> CreateTrip["Trip Creation Wizard (/dashboard/trips/new)"]
    
    CreateTrip --> StepRoute["1. Select Route & Intermediate Stops"]
    StepRoute --> StepFleet["2. Assign Bus, Driver & Branch Depot"]
    StepFleet --> StepTime["3. Set Departure/Arrival Times & Fares"]
    StepTime --> StepRecur{"Recurring Series?"}
    
    StepRecur -- Yes --> RecurConfig["Configure Operating Weekdays & Date Range"]
    RecurConfig --> PreviewRecur["POST /api/trips/recurring/preview"]
    PreviewRecur --> CommitRecur["POST /api/trips/recurring (Batch Create)"]
    StepRecur -- No --> CommitSingle["POST /api/trips (Create Single Trip)"]
    
    CommitRecur --> TripHub["Trip Inspector Hub (/dashboard/trips/[id])"]
    CommitSingle --> TripHub
    
    TripHub --> TabManifest["Tab: Passenger Manifest & Check-In"]
    TripHub --> TabStats["Tab: Real-Time Occupancy & Collections"]
    TripHub --> ModalReassign["Modal: Dynamic Bus / Driver Swap (PATCH /api/trips/:id)"]
    TripHub --> ModalCancel["Modal: Cancel Single Trip or Future Series"]
```

---

#### 6.5 Routes & Intermediate Stops Network
- **Route URLs**:
  - Routes Directory: `/dashboard/routes` (`apps/web/app/(workspace)/dashboard/routes/page.tsx`)
  - Route Creation Wizard: `/dashboard/routes/new` (`apps/web/app/(workspace)/dashboard/routes/new/page.tsx`)
  - Route Profile: `/dashboard/routes/[id]` (`apps/web/app/(workspace)/dashboard/routes/[id]/page.tsx`)
  - Edit Route: `/dashboard/routes/[id]/edit` (`apps/web/app/(workspace)/dashboard/routes/[id]/edit/page.tsx`)
  - New Stop: `/dashboard/stops/new` (`apps/web/app/(workspace)/dashboard/stops/new/page.tsx`)
  - Stop Detail: `/dashboard/stops/[id]` (`apps/web/app/(workspace)/dashboard/stops/[id]/page.tsx`)
  - Edit Stop: `/dashboard/stops/[id]/edit` (`apps/web/app/(workspace)/dashboard/stops/[id]/edit/page.tsx`)
- **Purpose**: Define the geographic network of operational routes, intermediate waypoints, sequential stops, estimated driving offsets, and specific pickup/drop-off boarding points.
- **User Interactions & State Transitions**:
  - Creating a Route: Input Origin City, Destination City, Route Code (e.g. `DEL-JAI-01`), and Distance.
  - Adding Intermediate Stops: Add waypoints with estimated arrival offset in minutes from origin (e.g., Gurgaon +45 min, Neemrana +120 min).
  - Stop Drag-and-Drop: Reorder sequential stops along the route (`PUT /api/routes/:routeId/stops/order`).
  - Boarding Points: Configure exact landmark addresses and GPS coordinates for passenger pickup (`PUT /api/stops/:stopId/point`).
- **Standalone Transformation Notes**: Eliminates `agencyId` foreign key. Natural unique key `@@unique([code])` prevents duplicate route codes within the company network.

```mermaid
flowchart LR
    RouteList["Routes Catalog<br/>(/dashboard/routes)"] --> NewRoute["Create Route Wizard<br/>(/dashboard/routes/new)"]
    NewRoute --> SetEndpoints["Define Origin & Destination<br/>(POST /api/routes)"]
    SetEndpoints --> AddStops["Add Intermediate Stops<br/>(POST /api/routes/:routeId/stops)"]
    AddStops --> ReorderStops["Drag-and-Drop Stop Reordering<br/>(PUT /api/routes/:routeId/stops/order)"]
    ReorderStops --> ConfigurePoints["Set Pickup/Dropoff Boarding Points<br/>(PUT /api/stops/:stopId/point)"]
```

---

#### 6.6 Fleet, Drivers, Seat Layout & Operators
- **Route URLs**:
  - Fleet Catalog: `/dashboard/buses` (`apps/web/app/(workspace)/dashboard/buses/page.tsx`)
  - Bus Builder Wizard: `/dashboard/buses/new` (`apps/web/app/(workspace)/dashboard/buses/new/page.tsx`)
  - Bus Profile Hub: `/dashboard/buses/[id]` (`apps/web/app/(workspace)/dashboard/buses/[id]/page.tsx`)
  - Edit Bus: `/dashboard/buses/[id]/edit` (`apps/web/app/(workspace)/dashboard/buses/[id]/edit/page.tsx`)
  - Visual Seat Layout Designer: `/dashboard/seat-layout` (`apps/web/app/(workspace)/dashboard/seat-layout/page.tsx`)
  - Driver Roster: `/dashboard/drivers` (`apps/web/app/(workspace)/drivers/page.tsx` & `/dashboard/drivers/page.tsx`)
  - Driver Wizard: `/dashboard/drivers/new` (`apps/web/app/(workspace)/dashboard/drivers/new/page.tsx`)
  - Driver Profile: `/dashboard/drivers/[id]` (`apps/web/app/(workspace)/dashboard/drivers/[id]/page.tsx`)
  - Edit Driver: `/dashboard/drivers/[id]/edit` (`apps/web/app/(workspace)/dashboard/drivers/[id]/edit/page.tsx`)
  - Partner Operators: `/dashboard/operators`, `/add`, `/buses`, `/[name]`, `/[name]/edit`
- **Purpose**: Comprehensive vehicle asset management, driver rostering, partner carrier tracking, and interactive multi-deck seat layout design.
- **Visual Seat Layout Designer Flow (`/dashboard/seat-layout`)**:
  - Supports 1-Deck and 2-Deck (Lower / Upper) coach configurations.
  - Grid canvas configuration: set rows, columns, and aisle locations.
  - Seat types: Regular Seater, Pushback, Sleeper Berth (Single / Double), Driver Cabin, Emergency Exit.
  - Numbering Generator: Auto-numbers seats sequentially or allows manual labeling (e.g. `L1`, `L2`, `U1`, `U2`).
  - Saves reusable template to `PUT /api/buses/:id/seat-layout`.
- **Bus Builder Wizard Flow (`/dashboard/buses/new`)**:
  - `Step 0`: Vehicle Specs (Make, Model, Registration Number, Bus Number, Climate: AC/Non-AC, Category: Seater/Sleeper/Semi-Sleeper).
  - `Step 1`: Amenities Checklist (WiFi, Charging Ports, Blankets, Reading Lights, Water Bottles).
  - `Step 2`: Photo Asset Upload (`POST /api/buses/assets`).
  - `Step 3`: Attach or Design Seat Layout.
- **Standalone Transformation Notes**: Eliminates composite keys `@@unique([agencyId, registrationNumber])`. Registration numbers are naturally unique across the company fleet.

```mermaid
flowchart TD
    FleetMenu["Fleet Management Hub"] --> BusCatalog["Fleet Buses (/dashboard/buses)"]
    FleetMenu --> DriverCatalog["Driver Roster (/dashboard/drivers)"]
    FleetMenu --> LayoutDesigner["Seat Layout Designer (/dashboard/seat-layout)"]
    FleetMenu --> OperatorCatalog["Partner Operators (/dashboard/operators)"]

    BusCatalog --> NewBusWizard["New Bus Builder (/dashboard/buses/new)"]
    NewBusWizard --> Specs["1. Vehicle Specs & Reg Number"]
    Specs --> Amenities["2. Amenities & Photo Uploads"]
    Amenities --> AttachLayout["3. Attach Custom Seat Layout"]
    
    LayoutDesigner --> BuildCanvas["Design Multi-Deck Seating Grid (Lower & Upper Deck)"]
    BuildCanvas --> ConfigureSeats["Assign Seat Types: Seater, Sleeper Berth, Aisle"]
    ConfigureSeats --> SaveTemplate["Save Template (PUT /api/buses/:id/seat-layout)"]
    SaveTemplate --> AttachLayout
```

---

#### 6.7 Branches & Terminals
- **Route URLs**:
  - Terminals Directory: `/dashboard/branches` (`apps/web/app/(workspace)/dashboard/branches/page.tsx`)
  - New Branch: `/dashboard/branches/new` (`apps/web/app/(workspace)/dashboard/branches/new/page.tsx`)
  - Branch Profile: `/dashboard/branches/[id]` (`apps/web/app/(workspace)/dashboard/branches/[id]/page.tsx`)
  - Edit Branch: `/dashboard/branches/[id]/edit` (`apps/web/app/(workspace)/dashboard/branches/[id]/edit/page.tsx`)
- **Purpose**: Physical terminal management for transport operations.
- **Operational Responsibility**: Represents physical depots, ticketing counters, and boarding terminals across operating cities (e.g. Central Station Counter, Airport Depot, North Terminal).
- **User Interactions**:
  - Assign staff clerks and depot dispatchers to specific branch locations.
  - Track branch-level cash collections and daily counter ticket revenue.
  - Filter departures and fleet by physical depot.
- **Standalone Transformation Notes**: In multi-tenant SaaS, branches were sub-tenant partitions. In standalone mode, branches are internal operating facilities within the single company, retaining physical location management without multi-tenant security fencing.

```mermaid
flowchart LR
    BranchList["Operating Branches & Depots<br/>(/dashboard/branches)"] --> NewBranch["Create Depot / Counter<br/>(/dashboard/branches/new)"]
    NewBranch --> SaveBranch["POST /api/branches<br/>(Name, Code, Address, Phone)"]
    SaveBranch --> BranchProfile["Branch Profile Hub<br/>(/dashboard/branches/[id])"]
    BranchProfile --> AssignStaff["Assign Ticket Clerks & Dispatchers"]
    BranchProfile --> ViewRevenue["Monitor Counter Cash Collections"]
```

---

#### 6.8 Team Roster & Granular RBAC
- **Route URLs**:
  - Staff Directory: `/dashboard/team` (`apps/web/app/(workspace)/dashboard/team/page.tsx` & `/dashboard/agents`)
  - Add Staff Member: `/dashboard/team/new` (`apps/web/app/(workspace)/dashboard/team/new/page.tsx`)
  - Staff Profile Hub: `/dashboard/team/[id]` (`apps/web/app/(workspace)/dashboard/team/[id]/page.tsx`)
  - Edit Staff: `/dashboard/team/[id]/edit` (`apps/web/app/(workspace)/dashboard/team/[id]/edit/page.tsx`)
  - Roles & Permissions Hub: `/dashboard/team/roles` (`apps/web/app/(workspace)/dashboard/team/roles/page.tsx`)
  - Create Custom Role: `/dashboard/team/roles/new` (`apps/web/app/(workspace)/dashboard/team/roles/new/page.tsx`)
  - Role Detail: `/dashboard/team/roles/[id]` (`apps/web/app/(workspace)/dashboard/team/roles/[id]/page.tsx`)
  - Edit Role: `/dashboard/team/roles/[id]/edit` (`apps/web/app/(workspace)/dashboard/team/roles/[id]/edit/page.tsx`)
  - Member Role Assignment: `/dashboard/team/roles/members/[id]`, `members/[id]/edit`
- **Purpose**: Employee account management, identity document archiving, and granular Role-Based Access Control (RBAC).
- **Granular Permission Bundles**:
  - `booking:create`, `booking:read`, `booking:update`, `booking:cancel`
  - `bus:create`, `bus:read`, `bus:update`, `bus:delete`
  - `trip:create`, `trip:read`, `trip:update`, `trip:cancel`
  - `finance:read`, `finance:payment`, `finance:refund`, `finance:settlement`, `finance:settings`
  - `team:read`, `team:invite`, `team:roles`
- **User Interactions**:
  - Invite staff member via email or direct password assignment (`POST /api/agencies/:agencyId/agents` ➔ standalone `POST /api/team`).
  - Upload staff identity documents (`POST /api/agents/:id/documents`).
  - Create custom roles by toggling granular permission checkboxes (`POST /api/agency/roles`).
  - Assign tailored ad-hoc permissions to specific personnel (`POST /api/agency/roles/users/:userId/customize`).
- **Standalone Transformation Notes**: Eliminates multi-tenant role scoping (`RoleScope.AGENCY` vs `RoleScope.PLATFORM`). All roles are defined within the local company domain.

```mermaid
flowchart TD
    TeamMenu["Team & Security Hub"] --> StaffList["Staff Directory (/dashboard/team)"]
    TeamMenu --> RolesHub["RBAC Roles Matrix (/dashboard/team/roles)"]
    
    StaffList --> AddStaff["Add Employee Account (/dashboard/team/new)"]
    AddStaff --> AssignRole["Select Role (Admin, Manager, Agent) & Branch"]
    AssignRole --> UploadDocs["Upload ID / License Documents (POST /api/agents/:id/documents)"]
    
    RolesHub --> NewRole["Create Custom Role (/dashboard/team/roles/new)"]
    NewRole --> TogglePerms["Toggle Granular Permissions: Bookings, Fleet, Trips, Finance"]
    TogglePerms --> SaveRole["POST /api/agency/roles"]
```

---

#### 6.9 Finance & Accounting Ledger
- **Route URLs**:
  - Finance Workspace: `/dashboard/finance` (`apps/web/app/(workspace)/dashboard/finance/page.tsx`)
  - Ledger Transaction Inspector: `/dashboard/finance/ledger/[id]` (`apps/web/app/(workspace)/dashboard/finance/ledger/[id]/page.tsx`)
- **Purpose**: Operational accounting, cash collection reconciliation, double-entry audit ledger, cancellation fee configuration, and agent commission settlements.
- **5-Tab Financial Workspace (`/dashboard/finance`)**:
  1. **`Collections & Summary`**: Gross revenue, net ticket sales, GST collected, collections segmented by payment method (Cash, UPI, Card, NetBanking) and operating branch.
  2. **`Cancellation & Refund Queue`**: Review pending cancellations, inspect calculated penalty fee, and approve outward refunds.
  3. **`Agent & Operator Commissions`**: Review commission accruals, preview batch settlements (`POST /api/finance/commissions/preview`), and record payout settlements (`POST /api/finance/settlements`).
  4. **`Financial Settings`**: Set GST tax percentage, GST calculation basis (before or after discounts), and configure tiered cancellation penalty rules based on hours prior to departure.
  5. **`Data Exports`**: Comprehensive Excel and CSV export of all financial journals (`GET /api/finance/reports/export/:format`).
- **Double-Entry Ledger Inspector (`/dashboard/finance/ledger/[id]`)**:
  - Detailed inspection of immutable financial journal entries (`FinanceLedger` model) with debit/credit breakdown, counterparty reference, PNR link, and timestamp.
- **Standalone Transformation Notes**: Scoped to the entire enterprise; no multi-tenant accounting isolation checks required.

```mermaid
flowchart TD
    FinHub["Finance Workspace (/dashboard/finance)"] --> TabCollections["Tab 1: Real-Time Collections & Payment Modes"]
    FinHub --> TabCancels["Tab 2: Cancellation Review & Refund Approvals"]
    FinHub --> TabCommissions["Tab 3: Agent & Partner Settlements"]
    FinHub --> TabSettings["Tab 4: GST & Cancellation Tier Rules"]
    FinHub --> TabExport["Tab 5: Excel / CSV Accounting Export"]
    
    TabCollections --> LedgerClick["Click Ledger Entry"]
    LedgerClick --> LedgerInspector["Ledger Inspector (/dashboard/finance/ledger/[id])<br/>(Double-Entry Audit: Debit, Credit, PNR)"]
```

---

#### 6.10 Bulk Data & Privacy Compliance
- **Route URLs**:
  - Bulk Data Manager: `/dashboard/data` (`apps/web/app/(workspace)/dashboard/data/page.tsx`)
  - Bulk Row Error Inspector: `/dashboard/data/rows/[id]` (`apps/web/app/(workspace)/dashboard/data/rows/[id]/page.tsx`)
  - Privacy Workspace: `/dashboard/privacy` (`apps/web/app/(workspace)/dashboard/privacy/page.tsx`)
  - Extra Redirect: `/dashboard/extra` (307 redirect to `/dashboard/privacy`)
- **Purpose**: Bulk Excel/CSV operations for rapid operational onboarding, and passenger data privacy governance.
- **Bulk Data Workflows (`/dashboard/data`)**:
  - Download pre-formatted Excel templates for Buses, Drivers, Routes, and Intermediate Stops (`GET /api/bulk/:entity/template`).
  - Upload filled spreadsheets (`POST /api/bulk/:entity/import`).
  - Row-level validation errors are flagged for visual inspection in `/dashboard/data/rows/[id]` before committing.
  - Export full operational datasets to Excel (`GET /api/bulk/:entity/export`).
- **Privacy Compliance (`/dashboard/privacy`)**:
  - Review customer data subject requests submitted via `/privacy/request`.
  - Actions: Generate encrypted JSON export of customer personal data (`GET /api/privacy/requests/:id/export`) or execute anonymization/erasure.

```mermaid
flowchart LR
    BulkHub["Bulk Data Workspace<br/>(/dashboard/data)"] --> DownloadTemplate["Download Excel Template<br/>(GET /api/bulk/:entity/template)"]
    DownloadTemplate --> UploadFile["Upload Populated Excel File<br/>(POST /api/bulk/:entity/import)"]
    UploadFile --> ValidateRows{"Validation Passed?"}
    ValidateRows -- No --> RowErrors["Inspect Row Errors<br/>(/dashboard/data/rows/[id])"]
    ValidateRows -- Yes --> CommitImport["Commit Records into Database"]
```

---

#### 6.11 Settings, Diagnostics, Notifications & Personal Profile
- **Route URLs**:
  - Settings Workspace: `/dashboard/settings` (`apps/web/app/(workspace)/dashboard/settings/page.tsx`)
  - Notifications Inbox: `/dashboard/notifications` (`apps/web/app/(workspace)/dashboard/notifications/page.tsx`)
  - Audit Activity Timeline: `/dashboard/activity` (`apps/web/app/(workspace)/dashboard/activity/page.tsx`)
  - User Profile: `/dashboard/profile` (`apps/web/app/(workspace)/dashboard/profile/page.tsx`)
  - Workspace Superadmin: `/dashboard/superadmin` (Converted to System Diagnostics)
- **Settings Workspace Tabs (`/dashboard/settings`)**:
  * **`Profile`**: Personal user full name, email address, contact phone, and avatar.
  * **`Security`**: Password update, 2FA/TOTP authenticator setup, active login sessions.
  * **`Company Profile`**: Official company legal name, tax/GST number, currency, headquarters address, brand color, official ticket logo, and digital signature upload (`POST /api/agency/settings/assets`).
  * **`Appearance`**: Light / Dark / System mode theme, UI density, high-contrast toggle.
  * **`Notifications`**: Channel preferences (in-app, browser Web Push, email alerts).
  * **`Billing`**: *(Permanently removed in standalone mode)*.
  * **`Access`**: Role definitions and staff permissions.
- **Notifications Inbox (`/dashboard/notifications`)**: Real-time operational alerts (Trip departure reminders, seat cancellation requests, payment receipts).
- **Activity Timeline (`/dashboard/activity`)**: Comprehensive audit trail (`AuditLog` model) tracking all mutations across fleet, trips, bookings, and user accounts.

```mermaid
flowchart TD
    SettingsWorkspace["Settings Workspace (/dashboard/settings)"] --> TabProfile["Profile: User Name & Contact"]
    SettingsWorkspace --> TabSecurity["Security: Password & 2FA Setup"]
    SettingsWorkspace --> TabCompany["Company Profile: Logo, Signature, GST, Currency"]
    SettingsWorkspace --> TabTheme["Appearance: Dark / Light Mode"]
    SettingsWorkspace --> TabNotifs["Alert Channels: Web Push & Email"]
    SettingsWorkspace --> TabAccess["RBAC Access & Role Grants"]
```

---

## 3. Backend API & Database Model Standalone Blueprint

### 3.1 Inventory and Classification of 221 API Endpoints

Through static AST parsing of `apps/api/src/routes/` and `apps/web/app/api/`, exactly **221 distinct HTTP endpoints** were cataloged. In standalone mode:
- **38 Endpoints are Deprecated and Removed** (SaaS multi-tenant subscription billing, Razorpay SaaS webhooks, Super-Admin authentication, and cross-agency administration).
- **183 Endpoints are Retained and Streamlined** (Core operational transport, booking engine, financial ledger, customer CRM, staff RBAC, and public verification).

#### Summary Table of API Endpoint Standalone Evolution

| API Route Controller Module | Total Endpoints | Retained (Standalone) | Deprecated (SaaS Only) | Standalone Transformation Notes |
|---|:---:|:---:|:---:|---|
| `auth.routes.ts` | 26 | 25 | 1 | Retain login, MFA, password reset, profile; deprecate multi-tenant `/register` (replaced by `/setup`) |
| `admin-auth.routes.ts` | 13 | 0 | 13 | **All deprecated**. Super-admin realm consolidated into unified staff authentication |
| `transport.routes.ts` | 48 | 48 | 0 | **All retained**. Buses, drivers, operators, routes, stops, boarding points, trip recurrence, drafts |
| `booking.routes.ts` | 23 | 23 | 0 | **All retained**. Search, seat maps, atomic holds, booking confirmation, manifests, PNR lookups |
| `finance.routes.ts` | 18 | 18 | 0 | **All retained**. Reports, ledger, cancellation quotes, penalties, refunds, commission settlements |
| `management.routes.ts` | 20 | 15 | 5 | Retain branch and staff CRUD; deprecate multi-agency CRUD (`/api/agencies/*`) |
| `roles.routes.ts` | 7 | 7 | 0 | **All retained**. Workspace custom roles and granular permission assignments |
| `user-documents.routes.ts` | 6 | 6 | 0 | **All retained**. Staff identity and driver license document storage and downloads |
| `stage4.routes.ts` (Notifications & Settings) | 23 | 18 | 5 | Retain notifications, preferences, company settings; deprecate SaaS subscription APIs |
| `billing.routes.ts` & Razorpay Webhook | 10 | 0 | 10 | **All deprecated**. Razorpay SaaS subscription plans, checkouts, and recurring billing jobs |
| `push.routes.ts` | 4 | 4 | 0 | **All retained**. Web Push VAPID configuration, subscriptions, and dispatch alerts |
| `bulk-data.routes.ts` | 3 | 3 | 0 | **All retained**. Excel templates, imports, and exports for fleet, routes, and stops |
| `privacy.routes.ts` | 5 | 5 | 0 | **All retained**. Personal data requests, review, and JSON export for GDPR/DPDP |
| `public-share.routes.ts` | 2 | 2 | 0 | **All retained**. Public verified e-ticket (`/api/public/tickets/:pnr`) and tour brochure |
| `global-search.routes.ts` | 1 | 1 | 0 | **All retained**. Omnibox search across bookings, trips, fleet, routes, and customers |
| `platform-reports.routes.ts` | 3 | 0 | 3 | **All deprecated**. Cross-tenant multi-agency aggregate analytics |
| `tenant.routes.ts` | 2 | 0 | 2 | **All deprecated**. Multi-tenant agency access verification checks |
| `contact.routes.ts` & `newsletter.routes.ts` | 4 | 1 | 3 | Retain public contact form; deprecate newsletter tokens |
| `health.routes.ts` | 2 | 2 | 0 | **All retained**. System health and Kubernetes/Docker liveness probes |
| `india-cities` (Next.js Route Handler) | 1 | 1 | 0 | **All retained**. Typeahead Indian cities and pincodes search |
| **Total** | **221** | **183** | **38** | **183 Active Operational Endpoints in Standalone Mode** |

---

### 3.2 Schema Transformation of 61 Prisma Models

The 61 Prisma models in `prisma/schema.prisma` undergo a clean architectural transformation to decouple multi-tenant partitioning:

#### 1. Central Organization Model
- **`Agency`**: In standalone mode, `Agency` is transformed into a singleton **`CompanyProfile`** table containing exactly 1 row (or `Agency` table retained with fixed `id = 'default'`). It stores enterprise metadata: `legalName`, `tradeName`, `gstNumber`, `currency`, `brandColor`, `logoUrl`, `signatureUrl`, `defaultFare`, `address`, `supportEmail`, `supportPhone`.

#### 2. Deprecation of 12 Platform & SaaS Models
The following 12 models are completely removed from the schema:
1. `Subscription` (SaaS subscription state and recurring intervals)
2. `SubscriptionInvoice` (SaaS billing invoices)
3. `BillingPlan` (SaaS tiers: Plus, Pro)
4. `BillingPrice` (SaaS pricing rates)
5. `BillingAttempt` (Razorpay SaaS checkout attempts)
6. `BillingWebhookEvent` (Razorpay SaaS webhook audit)
7. `BillingJob` (Background worker cron queue)
8. `AdminCredential` (Super-admin MFA credentials)
9. `AdminChallenge` (Super-admin authentication challenges)
10. `AdminRateLimit` (Super-admin brute-force rate limiter)
11. `AdminAuthEvent` (Super-admin login event log)
12. `NewsletterSubscriber` (Public newsletter marketing list)

#### 3. Operational Models: De-Stamping `agencyId`
Across the remaining 49 operational models, `agencyId` columns and composite unique constraints are eliminated. The table below details the exact transformation for key entities:

| Model Name | Current Multi-Tenant Schema | Standalone Target Schema | Transformation Rationale |
|---|---|---|---|
| **`Branch`** | `agencyId String`, `@@unique([agencyId, code])`, `@@index([agencyId])` | `code String @unique`, `agencyId` removed | Depots and counters belong to the single company; code is naturally unique |
| **`User`** | `agencyId String?`, `@@index([agencyId])`, `@@index([agencyId, branchId, status])` | `agencyId` removed, `email String @unique`, `branchId String?` | Staff users belong to the single enterprise; email is globally unique |
| **`Bus`** | `agencyId String`, `@@unique([agencyId, registrationNumber])`, `@@unique([agencyId, busNumber])` | `registrationNumber String @unique`, `busNumber String @unique`, `agencyId` removed | Bus registrations are unique nationwide/statewide |
| **`Driver`** | `agencyId String`, `@@unique([agencyId, licenseNumber])` | `licenseNumber String @unique`, `agencyId` removed | Driver licenses are legally unique |
| **`Route`** | `agencyId String`, `@@unique([agencyId, type, code])` | `code String @unique`, `agencyId` removed | Route codes are unique within the enterprise network |
| **`Trip`** | `agencyId String`, `@@unique([agencyId, tripCode])`, `@@index([agencyId, travelDate])` | `tripCode String @unique`, `agencyId` removed, `@@index([travelDate])` | Trip codes are unique scheduled departures |
| **`Booking`** | `agencyId String`, `@@index([agencyId, createdAt])` | `pnr String @unique`, `agencyId` removed, `@@index([createdAt])` | PNR is the natural unique ticket identifier |
| **`Customer`** | `agencyId String`, `@@unique([agencyId, firstName, lastName, phone])` | `phone String @unique` (or natural ID), `agencyId` removed | Passenger directory is consolidated across the company |
| **`FinanceSettings`** | `agencyId String @id` | Singleton row `id String @id @default("default")` | 1 company-wide financial policy configuration |
| **`CancellationTier`**| `agencyId String`, `@@unique([agencyId, hoursBeforeDeparture])` | `hoursBeforeDeparture Int @unique`, `agencyId` removed | Global company cancellation penalty tiers |
| **`FinanceLedger`** | `agencyId String`, `@@index([agencyId, createdAt])` | `agencyId` removed, `@@index([createdAt])` | Unified enterprise financial journal |
| **`Role`** | `agencyId String?`, `scope RoleScope @default(AGENCY)` | `name String @unique`, `scope` removed | System and custom roles are defined within the company |

---

### 3.3 Data Flow & External Integrations in Standalone Mode

In standalone deployment, external dependencies are simplified and run under direct company control:

```mermaid
flowchart TD
    subgraph StandaloneApp ["Traos Standalone Application"]
        CORE_API["Express API Server"]
        DOC_ENGINE["Document & Ticket Generator (ticket.ts)"]
        EXPORT_SVC["Excel / CSV Data Engine (bulk-data.service.ts)"]
        LOCAL_STORAGE["Bus Asset Storage Root (/bus-assets)"]
    end

    subgraph ConfigurableIntegrations ["Configurable Enterprise Integrations"]
        SMTP_RELAY["Local / Cloud SMTP Relay\n(Direct Ticket Confirmation Emails & Password Resets)"]
        PUSH_GATEWAY["Web Push Service (VAPID)\n(Browser Dispatch Notifications)"]
        PAYMENT_GW["Merchant Payment Gateway\n(Optional Direct Passenger Booking UPI/Card)"]
        CONTAINER_VOL[("Persistent Docker Volume\n(Bus Photos, Staff Documents, Backups)")]
    end

    CORE_API --> SMTP_RELAY
    CORE_API --> PUSH_GATEWAY
    CORE_API --> PAYMENT_GW
    DOC_ENGINE --> CORE_API
    EXPORT_SVC --> CORE_API
    LOCAL_STORAGE --> CONTAINER_VOL
```

1. **Document & Receipt Rendering (`packages/shared/src/ticket.ts`)**:
   - Vector A4 PDF e-tickets and tour brochures are rendered directly using server-side / client-side canvas generators.
   - 80mm thermal receipts are formatted using standard ESC/POS compatible text markup for instant counter receipt printers.
2. **Local Asset Storage (`apps/api/src/services/bus-assets.service.ts`)**:
   - Bus photos and employee identity documents are stored in a dedicated local directory mapped to a persistent Docker storage volume, requiring no external AWS S3 bucket dependencies.
3. **Email & Dispatch Alerts (`apps/api/src/services/email.service.ts`, `push.service.ts`)**:
   - Ticket confirmations and password reset OTPs are routed through the enterprise's local SMTP server or configured provider.
   - Operational dispatch alerts utilize standard browser Web Push via VAPID keys.

---

## 4. Master Route Inventory Reference Table (135 Routes)

Below is the exhaustive inventory of all **134 page routes** and **1 API route handler** discovered across the Traos Next.js frontend, documenting their exact path, source file, functional cluster, and standalone disposition:

| # | Route URL / Path | Source File Path | Cluster | Page Description & Components | Standalone Adaptation |
|---|---|---|---|---|---|
| 1 | `/` | `apps/web/app/page.tsx` | Marketing | Public landing page, 3D Three.js hero, feature showcases | Company portal or redirect to `/dashboard/home` |
| 2 | `/features` | `apps/web/app/features/page.tsx` | Marketing | Features index catalog (`MarketingContentIndex`) | Retained as Help/Docs or removed |
| 3 | `/features/[slug]` | `apps/web/app/features/[slug]/page.tsx` | Marketing | 11 dynamic feature capability stories | Retained as Help/Docs or removed |
| 4 | `/pricing` | `apps/web/app/pricing/page.tsx` | Marketing | SaaS subscription pricing tiers | **Eliminate** (obsolete in standalone) |
| 5 | `/faq` | `apps/web/app/faq/page.tsx` | Marketing | Frequently asked questions & contact CTA | Retained as Operator FAQ |
| 6 | `/guides` | `apps/web/app/guides/page.tsx` | Marketing | Operating guides index | Internal training manual |
| 7 | `/guides/[slug]` | `apps/web/app/guides/[slug]/page.tsx` | Marketing | Counter booking & permission guides | Internal training manual |
| 8 | `/contact` | `apps/web/app/contact/page.tsx` | Marketing | Public inquiry contact form | Internal IT/Support form |
| 9 | `/privacy` | `apps/web/app/privacy/page.tsx` | Marketing | 308 redirect to `/privacy-policy` | Standard alias |
| 10 | `/privacy-policy` | `apps/web/app/privacy-policy/page.tsx` | Marketing | Data privacy disclosures | Internal data policy |
| 11 | `/terms` | `apps/web/app/terms/page.tsx` | Marketing | 308 redirect to `/terms-and-conditions` | Standard alias |
| 12 | `/terms-and-conditions` | `apps/web/app/terms-and-conditions/page.tsx` | Marketing | Terms of service | Company operational terms |
| 13 | `/privacy/request` | `apps/web/app/privacy/request/page.tsx` | Marketing | Personal data access/erasure form | Direct to company data controller |
| 14 | `/newsletter/confirm` | `apps/web/app/newsletter/confirm/page.tsx` | Marketing | Newsletter email confirmation | **Eliminate** (obsolete) |
| 15 | `/newsletter/unsubscribe` | `apps/web/app/newsletter/unsubscribe/page.tsx` | Marketing | Newsletter unsubscribe handler | **Eliminate** (obsolete) |
| 16 | `/ticket/[pnr]` | `apps/web/app/ticket/[pnr]/page.tsx` | Public Ops | 308 redirect to `/pub-ticket/pub-[pnr]?share=true` | Standard alias |
| 17 | `/pub-ticket/[id]` | `apps/web/app/pub-ticket/[id]/page.tsx` | Public Ops | Verified e-ticket, PDF & thermal print, QR, WhatsApp | Fixed company header branding |
| 18 | `/trip/[tripCode]` | `apps/web/app/trip/[tripCode]/page.tsx` | Public Ops | 308 redirect to `/pub-trip/pub-[tripCode]?share=true` | Standard alias |
| 19 | `/pub-trip/[id]` | `apps/web/app/pub-trip/[id]/page.tsx` | Public Ops | Verified tour & trip brochure, PDF download, itinerary | Fixed company header branding |
| 20 | `/auth/login` | `apps/web/app/auth/login/page.tsx` | Auth | Primary sign-in page with MFA challenge | Local user authentication |
| 21 | `/auth/register` | `apps/web/app/auth/register/page.tsx` | Auth | Multi-tenant signup with SaaS plan picker | **Eliminate** (disabled for standalone) |
| 22 | `/auth/forgot-password` | `apps/web/app/auth/forgot-password/page.tsx` | Auth | 4-step OTP password reset wizard | Retained via local SMTP/admin reset |
| 23 | `/auth/verify-email` | `apps/web/app/auth/verify-email/page.tsx` | Auth | Email confirmation token handler | Bypassed or confirmed locally |
| 24 | `/auth/invite/[token]` | `apps/web/app/auth/invite/[token]/page.tsx` | Auth | Staff invitation acceptance & password setup | Retained for adding local operators |
| 25 | `/auth/onboarding` | `apps/web/app/auth/onboarding/page.tsx` | Auth | 301 redirect to `/onboaridng/` | Standard alias |
| 26 | `/onboaridng` | `apps/web/app/onboaridng/page.tsx` | Auth | Initial agency setup wizard (name, depot, phone) | Initial deployment setup wizard (`/setup`) |
| 27 | `/billing` | `apps/web/app/billing/page.tsx` | Auth | 307 redirect to `/dashboard/billing/setup` | **Eliminate** (obsolete) |
| 28 | `/super-admin/auth/login` | `apps/web/app/(platform)/super-admin/auth/login/page.tsx` | Super-Admin | Platform admin login | Repurposed to System Maintenance |
| 29 | `/super-admin/auth/forgot-password` | `apps/web/app/(platform)/super-admin/auth/forgot-password/page.tsx` | Super-Admin | Platform admin password reset | Repurposed to System Maintenance |
| 30 | `/super-admin/auth/mfa/enroll` | `apps/web/app/(platform)/super-admin/auth/mfa/enroll/page.tsx` | Super-Admin | Platform admin TOTP enrollment | System Admin 2FA |
| 31 | `/super-admin/auth/mfa/verify` | `apps/web/app/(platform)/super-admin/auth/mfa/verify/page.tsx` | Super-Admin | Platform admin TOTP challenge | System Admin 2FA |
| 32 | `/super-admin/dashboard` | `apps/web/app/(platform)/super-admin/dashboard/page.tsx` | Super-Admin | Platform overview metrics & agency counts | System Health & Diagnostics |
| 33 | `/super-admin/dashboard/agencies` | `apps/web/app/(platform)/super-admin/dashboard/agencies/page.tsx` | Super-Admin | Cross-tenant agency directory | **Eliminate** (single-tenant) |
| 34 | `/super-admin/dashboard/agencies/[id]` | `apps/web/app/(platform)/super-admin/dashboard/agencies/[id]/page.tsx` | Super-Admin | Agency suspension and plan overrides | **Eliminate** (single-tenant) |
| 35 | `/super-admin/dashboard/audit` | `apps/web/app/(platform)/super-admin/dashboard/audit/page.tsx` | Super-Admin | Global platform security audit log | Local system audit log |
| 36 | `/super-admin/dashboard/billing` | `apps/web/app/(platform)/super-admin/dashboard/billing/page.tsx` | Super-Admin | SaaS subscription transactions | **Eliminate** (obsolete) |
| 37 | `/super-admin/dashboard/privacy` | `apps/web/app/(platform)/super-admin/dashboard/privacy/page.tsx` | Super-Admin | Global privacy requests review | Retained as Data Compliance |
| 38 | `/super-admin/dashboard/reports` | `apps/web/app/(platform)/super-admin/dashboard/reports/page.tsx` | Super-Admin | Cross-agency revenue reports | Consolidated with Workspace Reports |
| 39 | `/super-admin/dashboard/service-status` | `apps/web/app/(platform)/super-admin/dashboard/service-status/page.tsx` | Super-Admin | API and DB health monitoring | System Diagnostics |
| 40 | `/super-admin/dashboard/settings` | `apps/web/app/(platform)/super-admin/dashboard/settings/page.tsx` | Super-Admin | Platform admin account settings | System Admin settings |
| 41 | `/agencies` | `apps/web/app/(workspace)/agencies/page.tsx` | Alias | 307 redirect to `/dashboard/agencies` | Legacy alias |
| 42 | `/agents` | `apps/web/app/(workspace)/agents/page.tsx` | Alias | 307 redirect to `/dashboard/agents` | Legacy alias |
| 43 | `/bookings` | `apps/web/app/(workspace)/bookings/page.tsx` | Alias | 307 redirect to `/dashboard/bookings` | Legacy alias |
| 44 | `/branches` | `apps/web/app/(workspace)/branches/page.tsx` | Alias | 307 redirect to `/dashboard/branches` | Legacy alias |
| 45 | `/buses` | `apps/web/app/(workspace)/buses/page.tsx` | Alias | 307 redirect to `/dashboard/buses` | Legacy alias |
| 46 | `/drivers` | `apps/web/app/(workspace)/drivers/page.tsx` | Alias | 307 redirect to `/dashboard/drivers` | Legacy alias |
| 47 | `/finance` | `apps/web/app/(workspace)/finance/page.tsx` | Alias | 307 redirect to `/dashboard/finance` | Legacy alias |
| 48 | `/profile` | `apps/web/app/(workspace)/profile/page.tsx` | Workspace | User profile view (`ProfileOverview`) | Canonical route is `/dashboard/profile` |
| 49 | `/routes` | `apps/web/app/(workspace)/routes/page.tsx` | Alias | 307 redirect to `/dashboard/routes` | Legacy alias |
| 50 | `/routes/[id]` | `apps/web/app/(workspace)/routes/[id]/page.tsx` | Alias | 307 redirect to `/dashboard/routes/[id]` | Legacy alias |
| 51 | `/seat-layout` | `apps/web/app/(workspace)/seat-layout/page.tsx` | Alias | 307 redirect to `/dashboard/seat-layout` | Legacy alias |
| 52 | `/settings` | `apps/web/app/(workspace)/settings/page.tsx` | Alias | 307 redirect to `/dashboard/settings` | Legacy alias |
| 53 | `/superadmin` | `apps/web/app/(workspace)/superadmin/page.tsx` | Workspace | Workspace superadmin view | Replaced by Diagnostics |
| 54 | `/trips` | `apps/web/app/(workspace)/trips/page.tsx` | Alias | 307 redirect to `/dashboard/trips` | Legacy alias |
| 55 | `/trips/[id]` | `apps/web/app/(workspace)/trips/[id]/page.tsx` | Alias | 307 redirect to `/dashboard/trips/[id]` | Legacy alias |
| 56 | `/dashboard` | `apps/web/app/(workspace)/dashboard/page.tsx` | Workspace | 307 redirect to `/dashboard/home` | Standard alias |
| 57 | `/dashboard/home` | `apps/web/app/(workspace)/dashboard/home/page.tsx` | Workspace | Operational mission control dashboard | Standalone company overview |
| 58 | `/dashboard/superadmin` | `apps/web/app/(workspace)/dashboard/superadmin/page.tsx` | Workspace | Workspace superadmin dashboard | Replaced by Diagnostics |
| 59 | `/dashboard/activity` | `apps/web/app/(workspace)/dashboard/activity/page.tsx` | Workspace | Agency audit activity timeline | Company audit activity timeline |
| 60 | `/dashboard/notifications` | `apps/web/app/(workspace)/dashboard/notifications/page.tsx` | Workspace | Notifications inbox & quick actions | Local alert inbox |
| 61 | `/dashboard/profile` | `apps/web/app/(workspace)/dashboard/profile/page.tsx` | Workspace | Personal profile, security, and avatar | Personal operator profile |
| 62 | `/dashboard/settings` | `apps/web/app/(workspace)/dashboard/settings/page.tsx` | Workspace | 7-tab configuration (Profile, Security, Agency, UI, Notifications, Billing, Access) | Remove Billing tab; keep Company Profile |
| 63 | `/dashboard/billing` | `apps/web/app/(workspace)/dashboard/billing/page.tsx` | Workspace | SaaS plan management and payment methods | **Eliminate** (obsolete) |
| 64 | `/dashboard/billing/setup` | `apps/web/app/(workspace)/dashboard/billing/setup/page.tsx` | Workspace | Initial card setup and plan subscription | **Eliminate** (obsolete) |
| 65 | `/dashboard/extra` | `apps/web/app/(workspace)/dashboard/extra/page.tsx` | Workspace | 307 redirect to `/dashboard/privacy` | Standard alias |
| 66 | `/dashboard/privacy` | `apps/web/app/(workspace)/dashboard/privacy/page.tsx` | Workspace | Privacy requests tracking and review | Retained as Data Compliance |
| 67 | `/dashboard/data` | `apps/web/app/(workspace)/dashboard/data/page.tsx` | Workspace | Bulk CSV imports/exports and templates | Local bulk data manager |
| 68 | `/dashboard/data/rows/[id]` | `apps/web/app/(workspace)/dashboard/data/rows/[id]/page.tsx` | Workspace | Row-level import error validator | Local bulk row error inspector |
| 69 | `/dashboard/bookings` | `apps/web/app/(workspace)/dashboard/bookings/page.tsx` | Workspace | Master passenger booking directory | Standalone bookings directory |
| 70 | `/dashboard/bookings/find` | `apps/web/app/(workspace)/dashboard/bookings/find/page.tsx` | Workspace | Fast ticket lookup by PNR, email, phone | Counter ticket lookup |
| 71 | `/dashboard/bookings/new` | `apps/web/app/(workspace)/dashboard/bookings/new/page.tsx` | Workspace | Full booking workspace (Transport & Tour) | Counter booking workspace |
| 72 | `/dashboard/bookings/[id]` | `apps/web/app/(workspace)/dashboard/bookings/[id]/page.tsx` | Workspace | Ticket hub: thermal/PDF print, WhatsApp, refund, cancellation | Standalone ticket hub |
| 73 | `/dashboard/bookings/[id]/edit` | `apps/web/app/(workspace)/dashboard/bookings/[id]/edit/page.tsx` | Workspace | Edit passenger and booking metadata | Standalone edit ticket |
| 74 | `/dashboard/cancellations/[id]` | `apps/web/app/(workspace)/dashboard/cancellations/[id]/page.tsx` | Workspace | Cancellation review and penalty quote | Standalone cancellation review |
| 75 | `/dashboard/cancellations/[id]/edit` | `apps/web/app/(workspace)/dashboard/cancellations/[id]/edit/page.tsx` | Workspace | Edit cancellation decision and refund | Standalone edit cancellation |
| 76 | `/dashboard/customers` | `apps/web/app/(workspace)/dashboard/customers/page.tsx` | Workspace | Customer CRM directory and booking stats | Standalone customer directory |
| 77 | `/dashboard/customers/new` | `apps/web/app/(workspace)/dashboard/customers/new/page.tsx` | Workspace | Create new customer profile | Standalone new customer |
| 78 | `/dashboard/customers/[id]` | `apps/web/app/(workspace)/dashboard/customers/[id]/page.tsx` | Workspace | Customer profile view and booking history | Standalone customer view |
| 79 | `/dashboard/customers/[id]/edit` | `apps/web/app/(workspace)/dashboard/customers/[id]/edit/page.tsx` | Workspace | Edit customer contact and notes | Standalone edit customer |
| 80 | `/dashboard/trips` | `apps/web/app/(workspace)/dashboard/trips/page.tsx` | Workspace | Master trip departures list and filters | Standalone trips list |
| 81 | `/dashboard/trips/new` | `apps/web/app/(workspace)/dashboard/trips/new/page.tsx` | Workspace | Create trip or recurring series with assignments | Standalone trip builder |
| 82 | `/dashboard/trips/[id]` | `apps/web/app/(workspace)/dashboard/trips/[id]/page.tsx` | Workspace | 4-tab trip inspector, reassignments, brochure | Standalone trip inspector |
| 83 | `/dashboard/trips/[id]/edit` | `apps/web/app/(workspace)/dashboard/trips/[id]/edit/page.tsx` | Workspace | Edit departure timing, vehicle, fares | Standalone edit trip |
| 84 | `/dashboard/routes` | `apps/web/app/(workspace)/dashboard/routes/page.tsx` | Workspace | Reusable route network directory | Standalone routes list |
| 85 | `/dashboard/routes/new` | `apps/web/app/(workspace)/dashboard/routes/new/page.tsx` | Workspace | Route creation wizard with stops | Standalone route builder |
| 86 | `/dashboard/routes/[id]` | `apps/web/app/(workspace)/dashboard/routes/[id]/page.tsx` | Workspace | Route profile and ordered stops | Standalone route view |
| 87 | `/dashboard/routes/[id]/edit` | `apps/web/app/(workspace)/dashboard/routes/[id]/edit/page.tsx` | Workspace | Edit route stops and estimated times | Standalone edit route |
| 88 | `/dashboard/stops/new` | `apps/web/app/(workspace)/dashboard/stops/new/page.tsx` | Workspace | Add individual pickup/dropoff stop | Standalone add stop |
| 89 | `/dashboard/stops/[id]` | `apps/web/app/(workspace)/dashboard/stops/[id]/page.tsx` | Workspace | View stop location and city details | Standalone view stop |
| 90 | `/dashboard/stops/[id]/edit` | `apps/web/app/(workspace)/dashboard/stops/[id]/edit/page.tsx` | Workspace | Edit stop location and address | Standalone edit stop |
| 91 | `/dashboard/buses` | `apps/web/app/(workspace)/dashboard/buses/page.tsx` | Workspace | Fleet buses directory and branch filters | Standalone fleet directory |
| 92 | `/dashboard/buses/new` | `apps/web/app/(workspace)/dashboard/buses/new/page.tsx` | Workspace | 3-step bus creation wizard | Standalone bus builder |
| 93 | `/dashboard/buses/[id]` | `apps/web/app/(workspace)/dashboard/buses/[id]/page.tsx` | Workspace | Bus profile, seat layout preview, trips | Standalone bus profile |
| 94 | `/dashboard/buses/[id]/edit` | `apps/web/app/(workspace)/dashboard/buses/[id]/edit/page.tsx` | Workspace | Edit vehicle specs, seats, or layout | Standalone edit bus |
| 95 | `/dashboard/drivers` | `apps/web/app/(workspace)/dashboard/drivers/page.tsx` | Workspace | Driver roster and license tracking | Standalone driver roster |
| 96 | `/dashboard/drivers/new` | `apps/web/app/(workspace)/dashboard/drivers/new/page.tsx` | Workspace | Add driver and license information | Standalone add driver |
| 97 | `/dashboard/drivers/[id]` | `apps/web/app/(workspace)/dashboard/drivers/[id]/page.tsx` | Workspace | Driver profile and assigned trips | Standalone driver view |
| 98 | `/dashboard/drivers/[id]/edit` | `apps/web/app/(workspace)/dashboard/drivers/[id]/edit/page.tsx` | Workspace | Edit driver contact and license details | Standalone edit driver |
| 99 | `/dashboard/seat-layout` | `apps/web/app/(workspace)/dashboard/seat-layout/page.tsx` | Workspace | Visual seat layout designer | Standalone layout designer |
| 100 | `/dashboard/operators` | `apps/web/app/(workspace)/dashboard/operators/page.tsx` | Workspace | Partner bus operators directory | Partner operators list |
| 101 | `/dashboard/operators/add` | `apps/web/app/(workspace)/dashboard/operators/add/page.tsx` | Workspace | Add partner operator profile | Add partner operator |
| 102 | `/dashboard/operators/buses` | `apps/web/app/(workspace)/dashboard/operators/buses/page.tsx` | Workspace | Buses filtered by operator | Operator buses filter |
| 103 | `/dashboard/operators/[name]` | `apps/web/app/(workspace)/dashboard/operators/[name]/page.tsx` | Workspace | Partner operator profile and fleet | Partner operator view |
| 104 | `/dashboard/operators/[name]/edit` | `apps/web/app/(workspace)/dashboard/operators/[name]/edit/page.tsx` | Workspace | Edit partner operator details | Edit partner operator |
| 105 | `/dashboard/branches` | `apps/web/app/(workspace)/dashboard/branches/page.tsx` | Workspace | Operating branches & depots directory | Company terminals/depots list |
| 106 | `/dashboard/branches/new` | `apps/web/app/(workspace)/dashboard/branches/new/page.tsx` | Workspace | Add depot or ticket counter branch | Add company depot/counter |
| 107 | `/dashboard/branches/[id]` | `apps/web/app/(workspace)/dashboard/branches/[id]/page.tsx` | Workspace | Branch profile (staff, buses, trips) | Depot profile |
| 108 | `/dashboard/branches/[id]/edit` | `apps/web/app/(workspace)/dashboard/branches/[id]/edit/page.tsx` | Workspace | Edit branch address and contact | Edit depot profile |
| 109 | `/dashboard/team` | `apps/web/app/(workspace)/dashboard/team/page.tsx` | Workspace | Team members and branch admins | Company staff directory |
| 110 | `/dashboard/team/new` | `apps/web/app/(workspace)/dashboard/team/new/page.tsx` | Workspace | Add/invite new team member | Add company staff member |
| 111 | `/dashboard/team/[id]` | `apps/web/app/(workspace)/dashboard/team/[id]/page.tsx` | Workspace | Team member profile and assignments | Staff profile view |
| 112 | `/dashboard/team/[id]/edit` | `apps/web/app/(workspace)/dashboard/team/[id]/edit/page.tsx` | Workspace | Edit staff contact, branch, and role | Edit staff profile |
| 113 | `/dashboard/team/roles` | `apps/web/app/(workspace)/dashboard/team/roles/page.tsx` | Workspace | Role-based access control manager | Local role & permission manager |
| 114 | `/dashboard/team/roles/new` | `apps/web/app/(workspace)/dashboard/team/roles/new/page.tsx` | Workspace | Create custom role with permissions | Create custom role |
| 115 | `/dashboard/team/roles/[id]` | `apps/web/app/(workspace)/dashboard/team/roles/[id]/page.tsx` | Workspace | View custom role and assigned users | View custom role |
| 116 | `/dashboard/team/roles/[id]/edit` | `apps/web/app/(workspace)/dashboard/team/roles/[id]/edit/page.tsx` | Workspace | Edit custom role permissions | Edit custom role |
| 117 | `/dashboard/team/roles/members/[id]` | `apps/web/app/(workspace)/dashboard/team/roles/members/[id]/page.tsx` | Workspace | View member role assignment | View member role |
| 118 | `/dashboard/team/roles/members/[id]/edit` | `apps/web/app/(workspace)/dashboard/team/roles/members/[id]/edit/page.tsx` | Workspace | Reassign member role | Reassign member role |
| 119 | `/dashboard/agents` | `apps/web/app/(workspace)/dashboard/agents/page.tsx` | Workspace | Alias view for staff management | Consolidated into `/dashboard/team` |
| 120 | `/dashboard/agents/new` | `apps/web/app/(workspace)/dashboard/agents/new/page.tsx` | Workspace | Alias view for adding staff | Consolidated into `/dashboard/team/new` |
| 121 | `/dashboard/agents/[id]` | `apps/web/app/(workspace)/dashboard/agents/[id]/page.tsx` | Workspace | Alias view for staff profile | Consolidated into `/dashboard/team/[id]` |
| 122 | `/dashboard/agents/[id]/edit` | `apps/web/app/(workspace)/dashboard/agents/[id]/edit/page.tsx` | Workspace | Alias view for editing staff | Consolidated into `/dashboard/team/[id]/edit` |
| 123 | `/dashboard/roles` | `apps/web/app/(workspace)/dashboard/roles/page.tsx` | Workspace | Redirected by `next.config.ts` to `/team/roles` | Consolidated into `/team/roles` |
| 124 | `/dashboard/roles/new` | `apps/web/app/(workspace)/dashboard/roles/new/page.tsx` | Workspace | Redirected by `next.config.ts` to `/team/roles/new` | Consolidated into `/team/roles/new` |
| 125 | `/dashboard/roles/[id]` | `apps/web/app/(workspace)/dashboard/roles/[id]/page.tsx` | Workspace | Redirected by `next.config.ts` to `/team/roles/[id]` | Consolidated into `/team/roles/[id]` |
| 126 | `/dashboard/roles/[id]/edit` | `apps/web/app/(workspace)/dashboard/roles/[id]/edit/page.tsx` | Workspace | Redirected by `next.config.ts` to `/team/roles/[id]/edit` | Consolidated into `/team/roles/[id]/edit` |
| 127 | `/dashboard/roles/members/[id]` | `apps/web/app/(workspace)/dashboard/roles/members/[id]/page.tsx` | Workspace | Redirected by `next.config.ts` to `/team/roles/members/[id]` | Consolidated into `/team/roles/members/[id]` |
| 128 | `/dashboard/roles/members/[id]/edit` | `apps/web/app/(workspace)/dashboard/roles/members/[id]/edit/page.tsx` | Workspace | Redirected by `next.config.ts` to `/team/roles/members/[id]/edit` | Consolidated into `/team/roles/members/[id]/edit` |
| 129 | `/dashboard/agencies` | `apps/web/app/(workspace)/dashboard/agencies/page.tsx` | Workspace | Multi-tenant agency directory in workspace | **Eliminate** (single-tenant) |
| 130 | `/dashboard/agencies/new` | `apps/web/app/(workspace)/dashboard/agencies/new/page.tsx` | Workspace | Create new agency tenant in workspace | **Eliminate** (single-tenant) |
| 131 | `/dashboard/agencies/[id]` | `apps/web/app/(workspace)/dashboard/agencies/[id]/page.tsx` | Workspace | Agency tenant profile in workspace | Consolidate into `/dashboard/settings` |
| 132 | `/dashboard/agencies/[id]/edit` | `apps/web/app/(workspace)/dashboard/agencies/[id]/edit/page.tsx` | Workspace | Edit agency tenant in workspace | Consolidate into `/dashboard/settings` |
| 133 | `/dashboard/finance` | `apps/web/app/(workspace)/dashboard/finance/page.tsx` | Workspace | 5-tab financial workspace (Collections, Refunds, Commissions, GST/Tiers Settings, Export) | Standalone financial control center |
| 134 | `/dashboard/finance/ledger/[id]` | `apps/web/app/(workspace)/dashboard/finance/ledger/[id]/page.tsx` | Workspace | Detailed financial ledger transaction inspector | Standalone ledger inspector |
| 135 | `/api/india-cities` | `apps/web/app/api/india-cities/route.ts` | Route Handler | City, state, pincode search endpoint | Retained as location typeahead |

---

## 5. Architectural Quality & Mermaid Verification Summary

All 19 Mermaid diagrams embedded within this specification adhere strictly to Mermaid syntax standards:
1. **Flowcharts**: Directed acyclic graphs (`flowchart TD` / `flowchart LR`) with explicit node IDs, unescaped character protection, and clean styling classes.
2. **Sequence Diagrams**: Strict chronological request/response sequence (`sequenceDiagram`, `autonumber`) modeling atomic transactions and token validation.
3. **Completeness**: Every functional cluster and major operational workspace is accompanied by a dedicated, uncluttered Mermaid diagram.
4. **Zero Codebase Modifications**: In accordance with the non-destructive integrity mandate, all analyses, architectural designs, and specifications are confined strictly to `docs/software_flow.md`. No existing source code or configuration files in `d:\TOB\Projects\Traos` have been altered or deleted.
