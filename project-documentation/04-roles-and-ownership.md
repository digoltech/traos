# Traos | Roles and ownership

Who may act, which records they own, and who should receive each operational handoff. Snapshot: 21 December 2026. Runtime access is determined by current middleware/services, standard shared-code grants and stored custom-role permissions. Suggested operational assignments below are recommendations; the repository does not identify named accountable people.

Detailed forward, conditional, back/cancel/backdrop and recovery paths are in [Complete module flows](05-module-flows.md); [review findings](REVIEW-REPORT.md) records source-confirmed corrections.

## 1. Role hierarchy and tenant scope

```mermaid
flowchart TD
  P["SUPER_ADMIN: platform governance"] --> A["Agency lifecycle, plans, billing and cross-agency reports"]
  O["AGENCY_ADMIN: agency owner"] --> B["Agency branches, team, settings and operations"]
  B --> M["BRANCH_ADMIN: assigned branch management"]
  M --> E["AGENT: employee operations in assigned branches"]
  O --> C["Agency-specific custom roles"]
  V["Visitors and passengers"] --> S["Public content, constrained shares and requests"]
```

This is a responsibility hierarchy, not unrestricted inheritance of every action. The platform mutation boundary makes tenant operations read-only for Super Admin except explicitly allowlisted governance/account actions. Branch scope, explicit role checks, active status, subscription state and soft-delete rules can narrow a permission grant.

| Code                              | User-facing label              | Normal scope                                  | Primary responsibility                                                                            |
| --------------------------------- | ------------------------------ | --------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `SUPER_ADMIN`                     | Super Admin                    | Platform and cross-agency reads               | Tenant lifecycle, offers/billing administration, privacy review and platform oversight            |
| `AGENCY_ADMIN`                    | Agency owner                   | Own agency, all applicable branches           | Agency setup, team/roles, commercial configuration, billing and operations                        |
| `BRANCH_ADMIN`                    | Branch admin                   | Assigned branch scope in own agency           | Branch operations, employees and permitted settlements                                            |
| `AGENT`                           | Employee                       | Assigned branch scope in own agency           | Bookings, customers, fleet/trips and permitted finance actions                                    |
| Agency custom role                | Configured name                | Stored role scope plus tenant/resource policy | Selected agency permissions; explicit owner/manager checks still apply                            |
| Unauthenticated visitor/passenger | Public visitor/share recipient | Public routes only                            | Pricing, account entry, inquiry, newsletter, constrained ticket/trip views and privacy submission |

Sources: [standard labels/permissions](../packages/shared/src/team-access.ts), [auth context](../apps/api/src/types/auth.ts), [tenant policy](../apps/api/src/middleware/tenant-policy.ts).

## 2. How access is enforced

```mermaid
flowchart TD
  subgraph I["1. Identity and access state"]
    direction LR
    R["Current session"] --> S["Realm, active user, verification"] --> B["Subscription access"]
  end
  subgraph II["2. Action authorization"]
    direction LR
    P["Platform mutation boundary"] --> M["Permission or exact role"] --> V["Input validation"]
  end
  subgraph III["3. Scoped execution"]
    direction LR
    T["Tenant, branch, record policy"] --> D["Transaction and integrity"] --> A["Result, audit and jobs"]
  end
  I --> II --> III
```

`authenticate` loads current context and enforces account, verification, billing and platform boundaries. `requirePermission` checks the resolved permission codes for non-platform roles. Standard-role codes come from `standardRolePermissions` on every authenticated request; custom-role assignments are read from RolePermission. `requireRole` enforces exact role membership where used. Services resolve the target record and check its agency/branch, parent state and business invariants.

The frontend filters navigation and layouts, but a visible screen is not an authorization guarantee. A hidden menu is likewise not the API control. An employee cannot gain another agency's data by replacing an ID or an `agencyId` query parameter.

`canAccessTenant` allows platform reads, requires agency equality for tenant users, and checks provided branch IDs for branch-scoped contexts. Services that handle trips or multi-branch assignments perform additional array checks. A call that omits branch context still requires the caller/service to apply the resource-specific scope rules.

Sources: [auth middleware](../apps/api/src/middleware/auth.ts), [tenant policy](../apps/api/src/middleware/tenant-policy.ts), [team policy](../apps/api/src/services/team-policy.ts), [role service](../apps/api/src/services/roles.service.ts).

## 3. Platform administrator

### Workspace and responsibilities

The platform console handles agencies, subscription administration, plans/prices, privacy/audit views, account security and cross-agency reporting. Dedicated admin authentication uses its own realm/session with password login, email-OTP recovery and recent-password reauthentication. It currently does not enforce admin MFA; the old enroll/verify pages redirect to login. Sessions have a four-hour absolute lifetime and a 15-minute inactivity limit. The platform owner is bootstrapped through `bun run platform:bootstrap` with operator-provided credentials; development seeds are not production onboarding.

Platform reports provide read-only summaries and CSV exports with agency/branch/date/trip-type filters. Agency lifecycle actions can create, update, soft-delete and restore tenants under the allowlist. Billing actions manage approved offers and subscription records; privacy review follows request verification and retention rules.

### Boundary

Super Admin bypasses ordinary permission membership, but `isPlatformMutationAllowed` restricts mutating requests. Current allowlisted groups include dedicated admin account/session actions, specific agency lifecycle mutations, plan/price publication, agency subscription/invoice administration, privacy review, and selected account/notification actions. Consult the exact method/path patterns rather than assuming all mutations in a router are allowed.

Passenger booking creation, ordinary fleet/trip writes, tenant finance posting and bulk imports are not general platform privileges. For example, the bulk router names `SUPER_ADMIN`, but a non-allowlisted import still fails the earlier platform boundary.

```mermaid
flowchart LR
  A["Admin password login"] --> C["Platform console"]
  C --> G["Agency lifecycle"]
  C --> B["Approved billing offers and agency subscriptions"]
  C --> R["Cross-agency read-only reports"]
  C --> P["Privacy and audit review"]
  C --> S["Admin sessions and account security"]
```

**Owns:** platform governance configuration and review responsibility. **Does not replace:** the agency operator who accepts a passenger booking, records cash or pays a refund.

Sources: [platform boundary](../apps/api/src/middleware/auth.ts), [platform report routes](../apps/api/src/routes/platform-reports.routes.ts), [admin security](../docs/super-admin-security.md), [bootstrap/runbook](../VPS_SETUP.md).

## 4. Agency owner

### Workspace and responsibilities

The owner has agency-wide operational access, including branches, staff, roles, fleet, route network, trips/tours, bookings/customers, finance, settings and activity. They set agency identity and ticket branding, discount caps, tax/commission settings and cancellation tiers. They authorize/change/cancel agency subscription billing.

Owners appoint branch admins and employees, and may assign eligible agency custom roles. Roles from another agency and the platform role cannot be assigned through ordinary agency team management. Owner changes preserve at least one active owner, and self-access changes are rejected through team administration.

The default owner permissions include settlement posting, agency updates, branch administration, team administration, route/stop/point mutations and finance settings, in addition to everyday operational permissions. Agency creation/deletion are not ordinary agency-owner grants in the shared default map.

```mermaid
flowchart LR
  O["Account and business setup"] --> B["Subscription and settings"]
  B --> T["Branches and team"]
  T --> N["Network, fleet and rules"]
  N --> P["Booking oversight"]
  P --> F["Finance and settlement"]
```

**Owns:** agency commercial policy, staff delegation, billing mandate, agency data stewardship and final operational escalation. **Handoff:** branch admins receive branch/staff assignments; employees receive sellable departures and clear collection/cancellation instructions.

Sources: [shared permissions](../packages/shared/src/team-access.ts), [team policy](../apps/api/src/services/team-policy.ts), [billing routes](../apps/api/src/routes/billing.routes.ts), [stage4 settings](../apps/api/src/routes/stage4.routes.ts).

## 5. Branch administrator

Branch admins operate within assigned branches in the agency. Their standard permissions include everyday fleet/trip/booking/customer and finance actions, settlement posting, and employee administration. They may inspect/manage eligible employee records within their branch scope, while the team policy denies owner/admin appointment and custom role assignment.

The navigation presents Branch activity, and does not expose the owner-only Branches navigation group. Reading agency/branch context is not permission to create or edit the agency's branch structure. Route/stop/point reads are available by default, but their mutation permissions belong to the owner default map.

```mermaid
flowchart LR
  A["Assigned branch scope"] --> T["Manage branch employees"]
  A --> O["Coordinate fleet and trips"]
  O --> B["Supervise bookings and exceptions"]
  B --> F["Review cancellations, collections and settlement"]
  F --> E["Escalate agency policy or billing issues to owner"]
```

**Owns:** branch execution, employee coordination, authorized financial reconciliation and escalation. **Escalates:** route/commercial setting changes, other-branch issues, owner/admin appointments and subscription problems.

Sources: [team policy](../apps/api/src/services/team-policy.ts), [shared permissions](../packages/shared/src/team-access.ts), [workspace navigation](../apps/web/src/ui/workspace-navigation.ts).

## 6. Employee

`AGENT` is displayed as Employee. The default role is broader than a ticket-only clerk: it can read/create/update/delete buses and drivers, read/create/update/delete/cancel trips, read/create bookings, manage permitted customer actions, read finance, and record payments, refunds and cancellations. Tenant/branch and business validation still applies to every action.

Employees do not receive staff administration, settlement posting, route/stop/point mutations, agency settings, branch administration or finance-settings permissions by default. Owners should review whether this broad operational grant fits their business before delegating it; the document records the current grant rather than a proposed least-privilege redesign.

```mermaid
flowchart LR
  S["Search eligible trip or tour"] --> H["Hold seats or places"]
  H --> P["Verify traveller details and price"]
  P --> B["Confirm booking and provide ticket"]
  B --> F["Record authorized collection or cancellation/refund"]
  F --> E["Hand reconciliation and exceptions to branch admin"]
```

**Owns:** correctness of entered customer/passenger data, booking choices, payment references and actions performed under their account. **Handoff:** branch admin/owner receives unresolved conflicts, settlement review and policy exceptions. Passenger money movement must be verified in the real world before recording it as completed.

Sources: [standard permission map](../packages/shared/src/team-access.ts), [booking routes](../apps/api/src/routes/booking.routes.ts), [finance routes](../apps/api/src/routes/finance.routes.ts).

## 7. Custom roles

Custom roles are agency-owned, have a stored scope and a selected set of permissions, and can be assigned through owner-controlled workflows. Custom-role permissions are persisted through RolePermission. Standard-role runtime grants instead come from the shared contract.

Exact role checks still matter. `canManageTeam` recognizes the standard owner/platform/branch-admin codes. Granting `agent:update` to an arbitrary custom role does not make it a team manager when that helper is required. Owner-only billing and discount-cap routes also remain exact-role guarded. Commission settlement also requires exact `AGENCY_ADMIN` or `BRANCH_ADMIN` in the service; granting `finance:settlement` to a custom role alone is insufficient. A custom role with `finance:cancel` can be a manager recipient for cancellation notifications where the notification policy supports it; that does not imply owner powers elsewhere.

Review a custom role across navigation, route permission checks, service role checks, role scope, branch assignment and notification categories. Test intended workflows and denials with that specific role. Avoid documenting a custom permission set as a universal owner substitute.

Sources: [roles service](../apps/api/src/services/roles.service.ts), [team policy](../apps/api/src/services/team-policy.ts), [notification policy](../apps/api/src/services/notification-policy.ts).

## 8. Visitors, passengers and external services

Unauthenticated callers may use public marketing/account entry endpoints, contact/newsletter flows, public privacy submissions, published pricing, health and constrained ticket/trip views. Public share endpoints mask designated personal fields and do not expose staff finance or customer mutation APIs. Possessing a PNR/share code should still be treated as a sensitive customer handoff.

Passengers receive ticket/cancellation communications under transactional rules. They are BookingPassenger records and possibly linked customer profiles, not agency employees. SMS, WhatsApp, email, browser push and Razorpay services are delivery/payment providers, not application user roles.

A verified provider webhook may persist a billing event; it cannot authorize a staff action. An inquiry form acceptance does not assign an internal lead owner automatically. Assign actual people/processes for provider failures, privacy review and customer response.

Sources: [public share routes](../apps/api/src/routes/public-share.routes.ts), [privacy routes](../apps/api/src/routes/privacy.routes.ts), [billing webhook](../apps/api/src/routes/billing.routes.ts), [notification policy](../apps/api/src/services/notification-policy.ts).

## 9. Default role-by-module matrix

`Yes` means the shared standard map grants the relevant family, subject to resource/service policy. `Read` means read permissions only. Platform cells summarize the mutation boundary, not ordinary permission membership. A list permission never guarantees access to every record.

| Capability                            | Super Admin                                  | Agency owner               | Branch admin                       | Employee                 |
| ------------------------------------- | -------------------------------------------- | -------------------------- | ---------------------------------- | ------------------------ |
| Cross-agency reporting                | Yes                                          | No                         | No                                 | No                       |
| Agency lifecycle                      | Allowlisted governance                       | Own agency update          | Read own context                   | Read own context         |
| Branch create/update/delete           | Read operationally                           | Yes                        | No                                 | No                       |
| Team read/create/update/delete        | Read operationally                           | Yes, eligible agency staff | Own-scope employees only           | No                       |
| Custom role creation/assignment       | Mutation boundary restricts                  | Yes                        | Limited assignable-role inspection | No                       |
| Bus/driver CRUD                       | Read operationally                           | Yes                        | Yes, scoped                        | Yes, scoped              |
| Operator read/create/update           | Read operationally                           | Bus permission family      | Bus permission family              | Bus permission family    |
| Route/stop/point reads                | Yes                                          | Yes                        | Yes                                | Yes                      |
| Route/stop/point mutations            | No operational write                         | Yes                        | No by default                      | No by default            |
| Trip create/update/cancel/delete      | Read operationally                           | Yes                        | Yes, scoped                        | Yes, scoped              |
| Booking read/create                   | Read operationally                           | Yes                        | Yes, scoped                        | Yes, scoped              |
| Customer update/delete                | Read operationally                           | `booking:create`           | `booking:create`, scoped           | `booking:create`, scoped |
| Collections/refunds/cancellation      | Read operationally                           | Yes                        | Yes, scoped                        | Yes, scoped              |
| Settlement posting                    | No operational write                         | Yes                        | Yes, scoped                        | No                       |
| Finance settings                      | Read operationally                           | Yes                        | Read                               | Read                     |
| Discount-cap update                   | No operational write                         | Exact owner role           | No                                 | No                       |
| Agency settings update                | Boundary restricts ordinary writes           | Yes                        | No                                 | No                       |
| Owner subscription checkout/cancel    | Platform subscription administration instead | Yes                        | No                                 | No                       |
| Plan/price administration             | Allowlisted                                  | No                         | No                                 | No                       |
| Bulk export/template                  | Router allows, scope required                | Yes                        | No                                 | No                       |
| Bulk import                           | Platform boundary blocks                     | Yes, scoped                | No                                 | No                       |
| Personal notification/profile actions | Selected allowlisted admin actions           | Own account                | Own account                        | Own account              |

The exact shared permission strings are generated in Appendix A. Some actions use distinct codes: trip `DELETE` requires `trip:cancel`, layout saving requires `bus:update` after booking-read authentication, and operator mutations use bus permissions. Read the route and service together.

## 10. Data ownership and persistence responsibility

| Record family                               | Logical owner                                  | Who initiates changes                      | Service authority                                                 |
| ------------------------------------------- | ---------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------- |
| Agency, subscription                        | Agency/platform relationship                   | Platform lifecycle admin; owner billing    | Management/billing services and platform boundary                 |
| Branch and team                             | Agency, applicable branch                      | Owner; branch admin for eligible employees | Management/team policy                                            |
| Custom roles                                | Agency                                         | Owner                                      | Roles service, scope and system-role protection                   |
| Bus/driver/operator                         | Agency and applicable branch                   | Authorized operational staff               | Transport and deletion services                                   |
| Route/stops/points                          | Agency                                         | Owner by standard grant                    | Transport service and permission guards                           |
| Trip/draft/itinerary/price                  | Agency, applicable branch assignments          | Authorized trip staff                      | Transport service and recurrence policy                           |
| Seat/quantity hold                          | Trip plus acting user/token                    | Booking employee                           | Transactional booking/tour service                                |
| Booking/passengers                          | Agency/branch/trip historical context          | Authorized booking user                    | Booking/tour service; immutable commercial history where required |
| Customer                                    | Agency                                         | Booking-authorized staff                   | Customer service and retained booking references                  |
| Payment/refund/commission/settlement/ledger | Agency and applicable operational scope        | Finance-authorized users                   | Finance/commission services and posting invariants                |
| Private user document                       | Target user plus controlled agency/team access | Team-authorized user with route permission | Document service; bytes remain private                            |
| Notifications/device registrations          | User and current session                       | User preferences; business events          | Notification/push policy and worker                               |
| Audit/security/privacy                      | Governance context and request subject         | Events and authorized reviewers            | Audit/security/privacy services                                   |
| Bus images                                  | Agency-managed asset, publicly served          | Authorized uploader                        | Bus asset service and persistent disk                             |

Owning an agency operationally does not imply direct access to migration credentials, MFA storage keys, provider secrets or database administration. Those belong to the deployment/operator trust boundary.

## 11. Who owns each handoff

| Trigger               | Initiator                      | Receiver                                 | Required handoff/evidence                                                      |
| --------------------- | ------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------ |
| New agency setup      | Owner/platform lifecycle admin | Agency owner                             | Verified account, agency context and current billing state                     |
| Staff invitation      | Owner or eligible branch admin | Invited staff member                     | Correct role/active branch, private invitation and acceptance                  |
| Trip publication      | Authorized trip operator       | Booking staff                            | Correct dated trip, route/points, layout/capacity and price rules              |
| Booking confirmation  | Booking employee               | Passenger and branch operations          | Confirmed PNR, traveller details, journey and actual collection status         |
| Inventory conflict    | Booking API/employee           | Employee or supervisor                   | Refresh inventory; reselect or restart hold, without manual DB override        |
| Cancellation request  | Requesting staff               | Authorized cancellation reviewer         | Booking, current quote, reason and recorded decision                           |
| Refund                | Authorized finance user        | Passenger/payment operator               | Approved refundable amount and real-world payout reference                     |
| Commission settlement | Branch admin/owner             | Recipient and reconciliation owner       | Reviewed preview, period/scope, posted settlement and linked bookings          |
| Subscription failure  | Worker/provider                | Agency owner; platform support if needed | Current reconciled provider state and recovery route                           |
| Failed delivery       | Worker                         | Assigned platform/support operator       | Channel, attempt state and redacted error; verify before manual resend         |
| Privacy request       | Subject/staff                  | Authorized reviewer                      | Identity verification, approved export/erasure or justified retention          |
| Restore/purge issue   | Authorized user/worker         | Agency owner and engineering/operations  | Parent/dependency status, retention deadline and audit trail                   |
| Release/incident      | Deployment operator            | On-call owner                            | Reviewed commit, backup reference, migration compatibility and health evidence |

These assignments describe responsibilities. Approval authority still follows the actual route/service policy; a job title in this table cannot grant application access.

## 12. Proposed operational accountability

| Workstream                         | Accountable responsibility        | Supporting responsibility               | Evidence to retain                                             |
| ---------------------------------- | --------------------------------- | --------------------------------------- | -------------------------------------------------------------- |
| Feature behavior and documentation | Engineering owner                 | Product/QA                              | Reviewed changes, scoped checks, refreshed docs/exports        |
| Agency commercial configuration    | Agency owner                      | Branch finance lead                     | Approved cancellation/discount/tax/commission settings         |
| Platform plans and promises        | Platform business owner           | Billing engineer and legal/tax reviewer | Approved pricing, terms and publication record                 |
| Provider delivery and jobs         | Platform operations               | Backend/support                         | Failed-job review, alerts and actual delivery acceptance       |
| Production deployment and backups  | Deployment/on-call owner          | Database operator                       | Staging rehearsal, restore/rollback evidence, host health      |
| Privacy and retention decisions    | Designated privacy/business owner | Authorized reviewer and engineering     | Verified request, review reason and export/retention outcome   |
| Passenger reconciliation           | Agency owner/branch lead          | Authorized employee                     | Payment/refund/settlement references and ledger reconciliation |

No named staff, on-call rota or signed responsibility acceptance was found in the inspected project configuration. The organization should assign these roles before launch; this documentation does not invent those appointments.

## 13. Access review and incident checklist

When an action is denied, identify the current role, permissions, session realm, agency, branch assignments, account/parent status, billing state and target resource. A 402 subscription response requires owner billing recovery; a 403 tenant/role denial requires an authorized scope or assignment correction. A 409 booking conflict requires fresh inventory, not broader permissions.

For staff departures, revoke/disable access through controlled management/security flows and review device/session state. Preserve historical booking and finance attribution. For suspected misconfiguration, reproduce with an isolated test account and recorded context rather than using production credentials in documents.

For launch access review, use the existing security route inventory, disposable tenant tests and release evidence gate. This document explains authorization design; it is not an independent penetration-test result or a certification of every endpoint.

Sources: [security deployment](../docs/security-deployment.md), [route inventory](../docs/security-route-inventory.json), [tenant tests](../apps/api/tests/tenant-database.integration.test.ts), [launch readiness](../docs/launch-readiness.md).

<!-- GENERATED-PERMISSIONS -->

## Appendix A. Exact standard permission map

Generated from [packages/shared/src/team-access.ts](../packages/shared/src/team-access.ts). This is the authoritative standard runtime contract, not a dump of the database's RolePermission rows. Authentication uses this shared map for standard roles even when stored grants differ. Super Admin is omitted because authentication bypasses permission membership while enforcing its explicit mutation boundary. Custom-role grants and deployed role identity/scope must be reviewed separately.

| Permission              | Agency owner | Branch admin | Employee |
| ----------------------- | ------------ | ------------ | -------- |
| `agency:read`           | Yes          | Yes          | Yes      |
| `agency:update`         | Yes          | -            | -        |
| `agent:create`          | Yes          | Yes          | -        |
| `agent:delete`          | Yes          | Yes          | -        |
| `agent:read`            | Yes          | Yes          | -        |
| `agent:update`          | Yes          | Yes          | -        |
| `boarding_point:create` | Yes          | -            | -        |
| `boarding_point:delete` | Yes          | -            | -        |
| `boarding_point:read`   | Yes          | Yes          | Yes      |
| `boarding_point:update` | Yes          | -            | -        |
| `booking:create`        | Yes          | Yes          | Yes      |
| `booking:read`          | Yes          | Yes          | Yes      |
| `branch:create`         | Yes          | -            | -        |
| `branch:delete`         | Yes          | -            | -        |
| `branch:read`           | Yes          | Yes          | Yes      |
| `branch:update`         | Yes          | -            | -        |
| `bus:create`            | Yes          | Yes          | Yes      |
| `bus:delete`            | Yes          | Yes          | Yes      |
| `bus:read`              | Yes          | Yes          | Yes      |
| `bus:update`            | Yes          | Yes          | Yes      |
| `driver:create`         | Yes          | Yes          | Yes      |
| `driver:delete`         | Yes          | Yes          | Yes      |
| `driver:read`           | Yes          | Yes          | Yes      |
| `driver:update`         | Yes          | Yes          | Yes      |
| `finance:cancel`        | Yes          | Yes          | Yes      |
| `finance:payment`       | Yes          | Yes          | Yes      |
| `finance:read`          | Yes          | Yes          | Yes      |
| `finance:refund`        | Yes          | Yes          | Yes      |
| `finance:settings`      | Yes          | -            | -        |
| `finance:settlement`    | Yes          | Yes          | -        |
| `route:create`          | Yes          | -            | -        |
| `route:delete`          | Yes          | -            | -        |
| `route:read`            | Yes          | Yes          | Yes      |
| `route:update`          | Yes          | -            | -        |
| `stop:create`           | Yes          | -            | -        |
| `stop:delete`           | Yes          | -            | -        |
| `stop:read`             | Yes          | Yes          | Yes      |
| `stop:update`           | Yes          | -            | -        |
| `trip:cancel`           | Yes          | Yes          | Yes      |
| `trip:create`           | Yes          | Yes          | Yes      |
| `trip:delete`           | Yes          | Yes          | Yes      |
| `trip:read`             | Yes          | Yes          | Yes      |
| `trip:update`           | Yes          | Yes          | Yes      |
