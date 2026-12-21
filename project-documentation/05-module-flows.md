# Traos | Complete module flows

Source-reviewed functional flow reference for the current repository, 21 December 2026. This expands [system flow](02-system-flow.md) into individual module workflows, including decisions, alternate entries, backward navigation, overlays, persistence boundaries, failures and recovery. [Review findings](REVIEW-REPORT.md) records corrections to the earlier documentation.

## How to read this guide

Each module lists entry/access, the forward path, conditional/return paths, saved effects and implementation sources. Arrows show workflow direction; arrows back to an earlier step mean an explicit correction/retry path. A successful API response, a provider acceptance, a recorded financial event and real-world delivery/payment are separate outcomes.

**Back** means a form's own Back button unless stated otherwise. **Browser Back** follows browser history and any component `popstate` listener. **Close** means X, Cancel, Escape or backdrop only where a handler implements it. **Local state** is lost on unmount unless a module explicitly saves a browser/server draft. Closing an overlay never implies rollback of completed API calls. No universal unsaved-changes guard exists across all forms.

The UI uses local component errors and disabled/busy controls for many requests. A failed network response can be ambiguous: inspect/reload persisted state before repeating non-idempotent writes. Booking confirmation and commission settlement have idempotency keys; ordinary CRUD/payment requests do not all have equivalent replay protection.

## 1. Shared access, redirects and error paths

**Entry:** any protected page or business API. Web protection is in `proxy.ts`; Express remains the authority for business actions.

```mermaid
flowchart TD
  A["Protected page"] --> B{"Session valid?"}
  B -->|No| L["Realm-specific login"]
  L --> A
  B -->|Yes| V{"Email verified?"}
  V -->|No| E["Verify email then return"]
  E --> A
  V -->|Yes| G["Onboarding and billing gate"]
  G --> P["Action permission and resource policy"]
  P -->|Allowed| C["Execute action"]
  P -->|Denied| D["Error; correct scope or assignment"]
```

| Decision/action                                 | Result and forward path                                                     | Back, cancel and failure behavior                                                                         |
| ----------------------------------------------- | --------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Invalid/expired normal session                  | Redirect to `/auth/login`; API returns 401                                  | Protected state is not an offline authorization cache; sign in again                                      |
| Admin page without valid admin session          | `/super-admin/auth/login?from=...`                                          | Successful admin login validates a safe return destination; customer login cannot sign in a Super Admin   |
| Unverified customer account                     | `/auth/verify-email`                                                        | Only permitted verification/session endpoints work until verified                                         |
| Owner onboarding unfinished                     | `/onboaridng/` (current spelling)                                           | Initial owner setup is an explicit billing-boundary exception                                             |
| Billing `SETUP_REQUIRED` / `RESTRICTED`         | Recovery/home/settings routes remain available; operational API returns 402 | Home displays the billing recovery UI; dismissing it cannot grant operational access                      |
| `LEGACY`, `PREVIEW`, `TRIAL`, `ACTIVE`, `GRACE` | Billing policy permits operations                                           | Other permissions/status/scope still apply; passing billing is not full authorization                     |
| 400 / 403 / 404 / 409 / 429                     | Correct input / scope / resource / conflict / wait and retry respectively   | Most feature clients display a message; do not assume every client automatically redirects on API 401/402 |

**Persistence:** successful mutations only; authentication can refresh admin `lastSeenAt`. Standard permissions resolve from shared code; custom permissions resolve from DB. Admin session: four-hour absolute lifetime, 15-minute inactivity limit.

**Sources:** [web proxy](../apps/web/proxy.ts), [auth middleware](../apps/api/src/middleware/auth.ts), [auth service](../apps/api/src/services/auth.service.ts), [billing gate](../apps/web/src/features/billing/BillingGate.tsx).

## 2. Public marketing, contact and newsletter

**Entry/access:** public home/features/FAQ/contact/footer/newsletter pages; no employee permission required.

```mermaid
flowchart LR
  A["Public page"] --> B{"Action?"}
  B -->|Inquiry| C["Validate contact form"]
  C --> D["Persist inquiry; queue email"]
  C -->|Invalid| C
  B -->|Newsletter| N["Subscribe email"]
  N --> T["Confirmation link"]
  T --> S["Confirmed subscription"]
  S --> U["Unsubscribe link"]
```

| Step/condition                | Forward result                                                                        | Return/error behavior                                                                                              |
| ----------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Browse feature/FAQ/site links | Open selected public content                                                          | Browser Back returns through normal page history; no business transaction                                          |
| Submit contact fields         | Server validates name/email/phone/subject/message, saves inquiry and notification job | Invalid fields or request failure stay on form with error; provider notification is asynchronous                   |
| Inquiry accepted              | Show success; platform service-status can list recent inquiries                       | Email delivery failure does not remove the persisted lead or establish that a salesperson responded                |
| Newsletter signup             | Send/queue confirmation under newsletter service rules                                | Confirmation must use a valid token; errors stay on token page; repeated actions follow service token/state checks |
| Confirmation/unsubscribe      | Update subscription state through token endpoint                                      | Closing the page does not undo already confirmed/unsubscribed state                                                |

**Persistence:** ContactInquiry, NewsletterSubscriber, relevant delivery/job records. Marketing/analytics are not passenger records. No implemented agent automatically owns an accepted lead.

**Sources:** [contact UI](../apps/web/src/features/marketing/ContactInquiry.tsx), [newsletter UI](../apps/web/src/features/marketing/FooterSignup.tsx), [contact controller](../apps/api/src/controllers/contact.controller.ts), [newsletter controller](../apps/api/src/controllers/newsletter.controller.ts), [contact job](../apps/api/src/services/contact-notification.service.ts).

## 3. Public pricing and registration plan selection

**Entry/access:** pricing/register; requires purchasable published provider offer for self-service registration.

```mermaid
flowchart TD
  A["Pricing or registration"] --> C{"Catalog configured?"}
  C -->|No| X["No purchasable offers; existing login available"]
  C -->|Yes| P["Choose plan and monthly/yearly interval"]
  P --> R["Registration fields"]
  R -->|Change plan| P
  R --> V{"Valid matching passwords?"}
  V -->|No| R
  V -->|Yes| S["Register account and agency"]
```

| Condition                                | Forward behavior                                           | Back/cancel/error behavior                                                                                |
| ---------------------------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Valid plan query selection               | Carry plan/interval into registration                      | Changing offer preserves entered registration fields within the mounted flow                              |
| Missing/invalid selection                | Registration uses plan-selection dialog/cards              | Dialog dismissal is handled by the registration component; do not assume an offer is silently purchasable |
| No configured catalog or published price | Signup/checkout unavailable                                | Existing users may return to sign in; configuring only a display card is insufficient                     |
| Valid names/email/password confirmation  | API creates owner/agency/initial branch/subscription state | Conflict/validation failure displays error; correct fields and resubmit                                   |
| Registration succeeds                    | Queue verification email and set customer session          | Closing browser after success does not undo the agency/account                                            |

**Sources:** [pricing](../apps/web/src/features/billing/Pricing.tsx), [registration flow](../apps/web/src/features/auth/components/RegistrationFlow.tsx), [registration form](../apps/web/src/features/auth/components/RegisterForm.tsx), [registration service](../apps/api/src/services/auth.service.ts), [catalog service](../apps/api/src/services/billing.service.ts).

## 4. Email verification, onboarding and walkthrough

**Entry:** `/auth/verify-email`, `/onboaridng/`, first authenticated workspace visit.

```mermaid
flowchart TD
  A["Created or invited account"] --> V{"Email verified?"}
  V -->|No| T["Open verification link or resend"]
  T -->|Invalid/expired| T
  T -->|Confirmed| O
  V -->|Yes| O{"Owner needs setup?"}
  O -->|Yes| F["Agency name, main branch, phone"]
  F -->|Validation fails| F
  F --> W["Refresh user and enter workspace"]
  O -->|No| W
  W --> G["Complete or skip guided walkthrough"]
```

| Step/condition                              | Next state                                                                | Return/failure path                                                                                           |
| ------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- |
| Verification token                          | Server checks expiry/use and updates verification or pending email change | Bad token stays unverified; resend/restart rather than assuming page load confirmed it                        |
| Resend                                      | Uses authenticated verification-resend endpoint with limits               | Rate limit/provider error displays a message; refresh account after successful verification                   |
| Owner initial business form                 | Update agency/main branch and `onboardingCompleted`                       | Incomplete/invalid details stay on form; current route spelling is `/onboaridng/`                             |
| Already-onboarded account visits onboarding | Proxy redirects to dashboard home                                         | Browser Back may be redirected again by current account state                                                 |
| Walkthrough next/back/skip/complete         | Driver.js steps navigate the configured tour; save outcome/version        | Persisted skip/completion suppresses the corresponding initial-run behavior; does not create operational data |

**Sources:** [auth pages](../apps/web/app/auth), [onboarding page](../apps/web/app/onboaridng/page.tsx), [onboarding service](../apps/api/src/services/auth.service.ts), [walkthrough controller](../apps/web/src/features/walkthrough/WalkthroughController.tsx), [walkthrough steps](../apps/web/src/features/walkthrough/steps.ts).

## 5. Customer-realm login, MFA, logout and recovery

**Entry:** `/auth/login`, forgot-password page, profile security. Super Admin is rejected by normal login.

```mermaid
flowchart TD
  A["Email and password"] --> V{"Valid active account?"}
  V -->|No| A
  V -->|Yes| M{"Account MFA enabled?"}
  M -->|No| S["Create session and route by account state"]
  M -->|Yes| C["Email or authenticator code"]
  C -->|Valid code or permitted recovery code| S
  C -->|Error| C
  C -->|Different account| A
  S --> L["Logout revokes session and clears private browser data"]
```

| Branch                                    | Forward result                                                                                | Back/retry details                                                                                                            |
| ----------------------------------------- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Valid password, no configured account MFA | Normal session, then verification/onboarding/dashboard routing                                | Failure retains error; loading disables repeated submit                                                                       |
| MFA enabled                               | Login returns challenge token/method before any final session                                 | Password input is cleared; code retry stays on MFA. Authenticator flow can toggle recovery code; switching resets code        |
| Use a different account                   | Leave MFA prompt for email/password step                                                      | Enter credentials again; not a completed session                                                                              |
| Forgot password                           | Email request → six-digit OTP verification → new password → sign in                           | Invalid/expired code or password stays in recovery; use request/resend flow as implemented by page                            |
| Logout                                    | Revoke current session/device registrations, clear private browser data, route to realm login | A failed logout request can keep UI authenticated until corrected; do not present a successful local logout if request throws |

**Persistence:** Session, password reset/account challenge/MFA state; later requests recheck account status. Sensitive account-change dialogs are covered in module 34.

**Sources:** [login component](../apps/web/src/features/auth/components/LoginForm.tsx), [auth provider](../apps/web/src/features/auth/components/AuthProvider.tsx), [auth controller](../apps/api/src/controllers/auth.controller.ts), [account security service](../apps/api/src/services/account-security.service.ts), [auth pages](../apps/web/app/auth).

## 6. Platform login, recovery and administrator sessions

**Entry:** `/super-admin/auth/login`; legacy platform roots redirect to the dedicated console.

```mermaid
flowchart TD
  A["Admin email and password"] --> V{"Active verified Super Admin?"}
  V -->|No| A
  V -->|Yes| D["Four-hour admin session"]
  D --> C["Safe requested console path"]
  C --> R{"Sensitive password/session action?"}
  R -->|Yes| P["Password reauthentication within five minutes"]
  P --> C
  C -->|Logout or idle expiry| A
```

| Condition/action                                       | Behavior                                                               | Return/failure path                                                                                  |
| ------------------------------------------------------ | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| Valid verified active admin/password                   | Create admin-realm session and Strict cookie                           | No enforced admin MFA step exists in current mounted login; old MFA pages redirect to login          |
| `from` return query                                    | `safeAdminReturn` restricts destination to safe console paths          | Invalid return target falls back to admin dashboard                                                  |
| Idle more than 15 minutes or absolute four-hour expiry | Session rejected                                                       | Redirect to login; no persistent browser admin authorization                                         |
| Forgot password                                        | Email → OTP → strong new password → success link to login              | Recovery Back controls return to earlier step; wrong data stays on current step with error           |
| Change password / revoke session                       | Require recent password reauthentication                               | Failed reauth keeps error. Password change revokes sessions and clears current cookie; sign in again |
| Service status                                         | Query DB, pending/failed jobs, integration configuration and inquiries | A configured integration flag is not a delivery/checkout test                                        |

**Sources:** [admin UI](../apps/web/src/features/platform/AdminAuthFlow.tsx), [admin client](../apps/web/src/features/platform/admin-client.ts), [admin settings](../apps/web/src/features/platform/AdminSettings.tsx), [mounted admin routes](../apps/api/src/routes/admin-auth.routes.ts), [session checks](../apps/api/src/services/auth.service.ts).

## 7. Dashboard, navigation and global search

**Entry/access:** dashboard home/workspace shell; relevant resource permissions.

```mermaid
flowchart LR
  A["Dashboard"] --> N["Permission-filtered navigation"]
  N --> M["Module list or detail"]
  A --> Q["Global search input"]
  Q --> V{"At least two characters?"}
  V -->|No| Q
  V -->|Yes| R["Scoped ranked results"]
  R --> M
  M -->|Back or navigation| A
```

Summary/cards and upcoming/recent items query authorized data. Select a row/card to open the corresponding module; browser Back follows route history. Global search normalizes whitespace/Unicode, uses up to eight tokens, limits candidates/results, and checks permission plus tenant/branch scope. Empty/short queries return no results. Selecting a result navigates to its `href`; destination checks still apply. Failed/empty search does not mutate data.

Normal navigation groups trips, bookings/cancellations, fleet/drivers/layouts, routes/stops, team/roles and Extra utilities. Branches navigation is owner/platform only; employees do not see agency activity navigation. Some older root routes are aliases. Subscription restrictions may interrupt module entry and route back to recovery/home.

**Sources:** [workspace navigation](../apps/web/src/ui/workspace-navigation.ts), [dashboard](../apps/web/src/features/management/WorkspaceDashboard.tsx), [global search service](../apps/api/src/services/global-search.service.ts), [proxy aliases](../apps/web/proxy.ts).

## 8. Platform agencies and agency lifecycle

**Entry:** platform Agencies list/detail; agency context screens. Lifecycle mutation authority is platform allowlisted; owner can update its own eligible agency details.

```mermaid
flowchart TD
  A["Agency list and filters"] --> D["Agency detail"]
  A --> N["New agency form"]
  D --> E["Edit identity/status"]
  N --> V{"Valid and authorized?"}
  E --> V
  V -->|No| E
  V -->|Yes| S["Save and refresh detail"]
  D --> X["Confirm delete or restore"]
  X -->|Cancel| D
  X --> S
```

| Action/condition                        | Forward result                                                           | Back/cancel/error                                                                               |
| --------------------------------------- | ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| Filter/search/status/deleted visibility | Reload agency rows under platform/tenant policy                          | Changing filters does not change agency state                                                   |
| Create/update                           | Validate identity/status; persist agency and applicable audit            | Failure stays on form; Cancel/Back leaves without saving form fields                            |
| Active/inactive status change           | Shared confirmation asks before saving changed status                    | Cancel confirmation leaves form uncommitted; inactive agency affects later staff authentication |
| Delete                                  | Authorized soft-delete lifecycle action marks relevant operational group | Confirmation decline does nothing; historical booking/finance rows remain                       |
| Restore                                 | Validate deadline, purged state and relationships                        | Expired/stub cannot restore; parent/dependency errors remain until resolved                     |

**Sources:** [platform agency list](../apps/web/src/features/platform/PlatformAgencies.tsx), [agency detail](../apps/web/src/features/platform/PlatformAgencyDetail.tsx), [entity forms](../apps/web/src/features/management/EntityRecordPage.tsx), [management service](../apps/api/src/services/management.service.ts).

## 9. Branches and assignment scope

**Entry/access:** agency owner Branches; branch context via other modules. Default branch CRUD is owner-controlled.

```mermaid
flowchart LR
  A["Branch directory"] --> D["Branch profile"]
  D --> E["Edit branch or add branch"]
  E --> V{"Own agency and valid fields?"}
  V -->|No| E
  V -->|Yes| S["Save branch and refresh"]
  E -->|Cancel| A
  D --> R["Deactivate, delete or eligible restore"]
  R --> D
```

Create under the selected/own agency, enter branch identity/contact/location, validate and save; success opens profile/list according to the hosting form. Edits retain entered data on API failure. Status changes use confirmation. Branch admins/employees may read permitted branch context but cannot gain branch CRUD through a visible profile.

Primary and additional branch assignments on users/resources are separate from creating a branch. Team/resource saves require valid active parent scope. Deleting a branch can mark related records with the same deletion group; restoration is deadline- and parent-dependent. Inactive/deleted primary branch can prevent associated user authentication. Canceling a form does not undo independent stop/resource saves or previously posted operations.

**Sources:** [branch UI routes](<../apps/web/app/(workspace)/dashboard/branches>), [entity forms](../apps/web/src/features/management/EntityRecordPage.tsx), [management service](../apps/api/src/services/management.service.ts), [team branch validation](../apps/api/src/services/team-policy.ts).

## 10. Team creation, invitations and member editing

**Entry/access:** Team list/new/member detail/edit. Only standard owner/branch-admin manager roles pass service management checks; platform writes remain restricted.

```mermaid
flowchart TD
  A["Team list"] --> F["Member details, branches and role"]
  F --> V{"Eligible manager, role and active branches?"}
  V -->|No| F
  V -->|Yes| P{"Explicit password supplied?"}
  P -->|No| I["Create user and seven-day invitation"]
  I --> AC["Recipient accepts token and password"]
  P -->|Yes| W["Create user and send welcome"]
  AC --> L["Normal login and verification checks"]
  W --> L
```

| Condition/action                | Result                                                                                     | Return/error path                                                                                                   |
| ------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- |
| Owner assigns admin/custom role | Eligible agency role and active primary/additional branches required                       | Unavailable role/other agency/incomplete branch selection blocks save                                               |
| Branch admin assigns staff      | Only employees in allowed branch scope                                                     | Cannot appoint admin or assign custom role; correct choices rather than bypassing UI                                |
| No explicit password            | Store hashed random password, invitation token hash/expiry; asynchronously send invitation | User creation is not rolled back by a later email-send failure; delivery log/recipient follow-up needed             |
| Explicit password               | Create credentials and send welcome rather than invitation                                 | Normal verification/active-account checks still apply; do not assume welcome bypasses them                          |
| Invitation accepted             | Validate token/expiry and current role/branch; update credentials/acceptance               | Invalid/expired/already-used token displays error; return to manager/account entry                                  |
| Edit member                     | Save account/access and personal detail operations as implemented                          | Self-access edits rejected; last active owner cannot be removed; multi-request edits can have partial saved effects |

**Back/close:** member edit Cancel/Back returns to profile/list or embedding parent; no blanket draft persistence. Deactivate/delete confirmation declines leave existing state. A saved role change affects subsequent authenticated requests.

**Sources:** [member form](../apps/web/src/features/management/MemberEditForm.tsx), [entity creation](../apps/web/src/features/management/EntityRecordPage.tsx), [management service](../apps/api/src/services/management.service.ts), [invitation service](../apps/api/src/services/auth.service.ts), [team policy](../apps/api/src/services/team-policy.ts).

## 11. Custom roles and per-member access

**Entry/access:** Team roles/access settings. Agency owners manage custom roles; branch admins have limited employee-role inspection.

```mermaid
flowchart TD
  A["Role list or member access"] --> E["Choose scope and permissions"]
  E --> V{"Valid agency permission set?"}
  V -->|No| E
  V -->|Yes| S["Save custom role or assignment"]
  S --> R["Refresh roles and member context"]
  A --> D{"Delete role still assigned?"}
  D -->|Yes| U["Reassign users/invitations first"]
  U --> A
  D -->|No| X["Soft delete; eligible restore"]
```

Choose/create a role, name it, choose agency/branch scope, select available permissions and save. Unknown permission codes are rejected. Branch-scoped roles cannot include agency-wide create/update/delete permissions. Assigning a branch role requires the target's branch; changing a role with existing users is constrained by service rules. System/platform roles cannot be edited as ordinary custom roles.

Customizing a member can create a member-specific custom role; self-access mutation and last-owner removal protections apply. Delete is blocked while users/invitations refer to the role; reassign before retrying. Eligible restore requires a live parent agency and unexpired retention window.

**Back/cancel:** leave the role form or close the hosting access editor without saving; server-granted permissions remain unchanged. Saving permission strings does not satisfy explicit role-code checks: a custom role is not a team manager, billing owner or commission-settlement admin merely because it has related permission strings. Standard-role runtime grants always use the shared contract.

**Sources:** [roles UI](../apps/web/src/features/management/RolesPage.tsx), [access settings](../apps/web/src/features/management/AccessSettings.tsx), [role service](../apps/api/src/services/roles.service.ts), [shared role helpers](../packages/shared/src/team-access.ts), [commission service](../apps/api/src/services/commission.service.ts).

## 12. Bus creation/editing, coach layout and photos

**Entry/access:** Buses → New/Edit; nested bus creation from trip/operator workflows. Requires bus create/update and associated layout permissions.

```mermaid
flowchart TD
  A["Bus details"] --> B["Seats and coach"]
  B --> C["Seat layout and restrictions"]
  C --> D["Bus layout items"]
  D --> E["Features and photos"]
  E --> R["Review"]
  R -->|Edit prior step| A
  R --> V{"Valid details, features and layout?"}
  V -->|No| C
  V -->|Yes| S["Create/update bus then save layout"]
  S -->|Layout fails| R
  S -->|Both saved| P["Profile or parent callback"]
```

| Branch/condition                            | Forward behavior                                                             | Back/cancel/persistence                                                                                                                              |
| ------------------------------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| Six-step standalone wizard                  | Details → seats/coach → layout → items → features/photos → review            | Back decrements step; step selection and URL/history support revisiting. First-step Cancel returns to fleet or parent callback                       |
| New standalone bus draft                    | Saves supported draft state to sessionStorage; URL step/popstate can restore | This is browser/session draft behavior, not TripDraft or shared DB draft; successful full save clears it                                             |
| Invalid identity/assignment/features/layout | Error and step correction                                                    | Final save routes details/features issues to details, layout issues to layout; mixed layout needs seat and berth capacity; at least one enabled seat |
| Photo selection                             | Up to 12 photos; validate JPEG/PNG/WebP ≤8 MB each, upload sequentially      | Upload persists before bus save. Canceling the bus form does not delete already uploaded files; upload failure may follow earlier successful uploads |
| New save                                    | Create bus, retain created ID, then save seat layout in a separate request   | Layout failure can leave a saved bus; retry updates same ID in mounted wizard rather than blindly creating another                                   |
| Layout in use                               | Server prevents invalid changes to held/booked seat structure                | Return to layout and preserve occupied inventory; deactivate/delete is a distinct workflow                                                           |
| Nested operator add                         | Save operator then return selected operator to bus form                      | Closing parent later does not undo a successfully created operator                                                                                   |

**Preview/backdrop:** bus preview X/Escape/outside behavior is local to the preview; it does not save. Quick-resource wrapper has its own dismissal policy and can close nested bus creation. Do not assume its close behavior is identical to standalone Cancel.

**Sources:** [bus wizard](../apps/web/src/features/transport/BusFormWorkspace.tsx), [layout editor](../apps/web/src/features/transport/SeatLayoutEditor.tsx), [layout builder](../apps/web/src/features/transport/SeatLayoutBuilder.tsx), [bus assets](../apps/api/src/services/bus-assets.service.ts), [booking layout policy](../apps/api/src/services/booking.service.ts).

## 13. Drivers and partner operators

**Entry/access:** driver roster/profile/new/edit, operator list/add/profile/edit, inline Add operator. Drivers use driver permissions; operator read/create/update use bus permissions.

```mermaid
flowchart TD
  A["Directory or inline selector"] --> F["Driver/operator form"]
  F --> V{"Valid tenant, identity and assignment?"}
  V -->|No| F
  V -->|Yes| S["Persist record"]
  S --> D["Profile/list or return selected resource"]
  F -->|Cancel| A
  D --> X["Delete/deactivate preview when requested"]
  X --> D
```

Enter driver contact/license and applicable branch/operator details; enter operator business/contact details; validate and save. Duplicate identity/invalid parent gives an error on the form. Operator selection filters related fleet; linking an operator is not configuring an automatic payment provider.

Driver edits/status changes follow the entity form and confirmation pattern. Deletion uses resource service rules and retained history. Shared operator deletion additionally requires owner authority in the deletion service, even if an employee has `bus:delete`. Do not infer all operator mutations from a bus permission alone.

**Back/close:** standalone Cancel/Back navigates to list/profile. Inline Add operator supports its own X/Escape/backdrop/Cancel and invokes parent selection only after success. No global promise that modal dismissal cancels a request already submitted. Deletion/deactivation and soft restoration are described in module 37.

**Sources:** [driver/entity form](../apps/web/src/features/management/EntityRecordPage.tsx), [operators](../apps/web/src/features/transport/OperatorsPage.tsx), [operator add](../apps/web/src/features/transport/OperatorAddPage.tsx), [inline operator](../apps/web/src/features/transport/AddOperatorModal.tsx), [deletion service](../apps/api/src/services/transport-deletion.service.ts).

## 14. Routes, ordered stops and boarding/drop-off points

**Entry/access:** Routes → New/Edit/Profile; nested route creation in a trip. Route/stop/point mutation permissions are owner grants by default.

```mermaid
flowchart TD
  A["Route details and route type"] --> V{"Name, source, agency and required destination?"}
  V -->|No| A
  V -->|Yes| S["Stops step"]
  S -->|Back| A
  S --> E["Add/edit/reorder stop draft"]
  E --> S
  S --> C["Create route with stops"]
  C --> P["Route profile"]
  P --> I["Existing stop/point edits save immediately"]
  I --> P
```

| Condition/action                         | Forward path                                                                                             | Back/close/error                                                                                          |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| Normal route                             | Destination required; generated route code; automatic source boarding and destination drop-off endpoints | Additional stops optional; source/destination differ from editable additional stop rows                   |
| Tour route / allowed empty destination   | Destination may be empty; stops optional                                                                 | Changing type changes required validation; generated code follows current locations                       |
| Add stop in new route wizard             | Stop editor validates city/name/purpose; updates local stop array                                        | Escape/X/backdrop/Cancel discard unsubmitted editor values; Add returns to Stops. No DB stop exists yet   |
| Reorder before route creation            | Drag/arrows reorder local array; remove drops local row                                                  | Back to details preserves local wizard state; leaving/unmounting does not create the route                |
| Existing route Stop manager              | Add/edit/reorder/point changes use immediate API requests                                                | Leaving the route edit page does not undo already-saved stop operations                                   |
| Endpoint deletion or conflicting history | Deletion preview can block                                                                               | Keep endpoint or correct related state; generic delete cannot remove the route's protected main endpoints |

**Sources:** [route wizard](../apps/web/src/features/transport/RouteCreateWizard.tsx), [stop editor](../apps/web/src/features/transport/StopEditorDialog.tsx), [stop manager](../apps/web/src/features/transport/RouteStopsManager.tsx), [transport service](../apps/api/src/services/transport.service.ts), [deletion service](../apps/api/src/services/transport-deletion.service.ts).

## 15. Normal-trip creation and editing

**Entry/access:** Trips → New normal trip/Edit; quick-create parent workflows. Requires trip create/update, with additional permission checks for inline route/resource operations.

```mermaid
flowchart TD
  A["Trip type if shown"] --> R["Normal trip route and timing"]
  R --> S["Route stops"]
  S --> F["Normal trip fare"]
  F --> P["Repeat schedule for new trip"]
  P --> V["Review"]
  V -->|Edit prior step| R
  V --> C{"Valid and saveable?"}
  C -->|No| S
  C -->|Yes| D["Persist trip; show created result or profile"]
```

| Condition                    | Forward behavior                                                                           | Back/cancel/error                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- |
| Type already fixed / editing | Type step can be omitted; edit omits Repeat schedule                                       | Current UI labels map internal steps; browser URL `type`/`step` supports standalone new flow history  |
| Existing vs new route        | Select eligible route or create an eligible new route inline                               | Inline new route is separately persisted. Closing the trip later does not undo it                     |
| Boarding/drop-off stops      | Need valid travel order and purposes                                                       | Validation/save errors mentioning route stops route back to Stops step rather than losing draft       |
| Bus/driver not assigned yet  | Scheduling can exist without final assignment where service permits                        | Transport booking later requires a bus; the booking UI shows bus-required prompt for unassigned trips |
| Continue/step edit           | Validate current logical stage; advance or return to requested prior stage                 | Validation keeps entered values. Back updates step/URL in supported standalone mode                   |
| Save                         | Single create shows `TripCreated`; edit opens trip profile; embedded save invokes callback | API failure stays in wizard. Multi-call inline changes may already be saved                           |

**Cancel dialog:** Keep editing closes the dialog; Remove everything deletes an existing saved draft if present and leaves; Save as draft persists current draft and exits. Clicking the cancel-dialog backdrop closes that dialog and keeps editing. There is no automatic database rollback of resources created earlier in the wizard.

**Sources:** [trip wizard](../apps/web/src/features/transport/TripWizard.tsx), [created result](../apps/web/src/features/transport/TripCreated.tsx), [transport controller](../apps/api/src/controllers/transport.controller.ts), [transport service](../apps/api/src/services/transport.service.ts).

## 16. Tour package builder and itinerary/pricing

**Entry/access:** Trips → New tour/Edit; `Trip.type=TOUR`, not a separate tenant entity.

```mermaid
flowchart TD
  A["Type and tour package details"] --> I["Itinerary"]
  I --> P["Tour category pricing and discounts"]
  P --> R["Repeat tour package"]
  R --> V["Review and preview"]
  V -->|Edit| I
  V --> C{"Dates, itinerary and prices valid?"}
  C -->|No| P
  C -->|Yes| S["Save package departure(s)"]
  S --> B["Created page, brochure and booking entry"]
```

Package details establish route/business context, travel/return timing, duration and optional numeric capacity. Itinerary rows include kind, location/place, visit/day/timing/overnight notes; the preview is a view of current content, not a save. Pricing supports category dimensions (bus/seat/berth), a default category and configured discount audiences. Category fares are fixed prices; percentage limits, unique categories/defaults and discount rules are validated by UI/service.

**Conditional paths:** select existing route or create one; add/edit/remove/reorder itinerary; choose fixed/open capacity; add applicable discounts; configure no repeat/selected dates/weekly repeat. Repeat preview can send the user back to dates/timing before committing. Edits with existing bookings are constrained by the service and historical pricing/inventory rules.

**Back/close:** step Back/edit returns to the selected stage retaining mounted draft; itinerary preview closes without saving. Shared trip cancel dialog offers keep/remove/save-draft. A successfully saved package remains even if its later brochure download/share fails. Traveller document-file byte storage is not part of this builder or booking file picker.

**Sources:** [trip wizard](../apps/web/src/features/transport/TripWizard.tsx), [pricing editor](../apps/web/src/features/transport/TourPricingEditor.tsx), [itinerary validation](../apps/web/src/features/transport/itinerary-preview.ts), [preview modal](../apps/web/src/features/transport/ItineraryPreview.tsx), [transport service](../apps/api/src/services/transport.service.ts).

## 17. Recurring departures and series actions

**Entry/access:** trip/tour Repeat stage, weekly calendar/modal, series controls. Requires appropriate create/cancel permissions.

```mermaid
flowchart TD
  A["Choose dates or weekly schedule"] --> P["Preview dated occurrences"]
  P -->|Adjust dates/times| A
  P --> C["Commit each occurrence"]
  C --> R["Created and skipped results"]
  R --> D["Inspect series"]
  D --> X{"Cancel or delete from cutoff?"}
  X -->|No| D
  X -->|Cancel| S["Mark scheduled occurrences cancelled"]
  X -->|Delete| T["Soft delete eligible occurrences"]
```

| Branch                  | Actual behavior                                                                                | Recovery/return                                                                                        |
| ----------------------- | ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| No repetition           | Single departure save                                                                          | Return to review or choose repetition                                                                  |
| Weekly / selected dates | Validate range/weekdays/timing; generate preview                                               | Invalid/empty occurrences stay on repeat/review; calendar changes invalidate/rebuild preview           |
| Commit recurrence       | Service attempts occurrences individually; returns `created` and `skipped` with reasons        | Partial success is possible; inspect created results before retrying skipped dates to avoid duplicates |
| Cancel series from date | Validate cutoff; update matching scheduled occurrences to `CANCELLED`                          | Does not invoke booking cancellation/refund for their passengers                                       |
| Delete series from date | Select occurrences; block if target includes in-progress trip; mark cancelled and soft deleted | Does not use the stricter generic transport dependency preview; historical bookings remain             |

**Back/close:** weekly schedule dialog Close/Escape/backdrop follows its own handler; applying the schedule updates wizard state, not live departures. Browser Back in standalone new wizard follows URL type/step. A committed recurring set cannot be undone by returning to the calendar.

**Sources:** [repeat stage](../apps/web/src/features/transport/TourRepeatStep.tsx), [calendar](../apps/web/src/features/transport/TourRepeatCalendar.tsx), [weekly modal](../apps/web/src/features/transport/WeeklyScheduleModal.tsx), [series/recurrence service](../apps/api/src/services/transport.service.ts).

## 18. Trip drafts, duplicate and resume

**Entry/access:** trip wizard cancel → Save as draft; Trips drafts list; duplicate-trip action. Drafts are owner/creator scoped, not universally branch-shared.

```mermaid
flowchart TD
  A["Unfinished wizard"] --> C{"Leave choice?"}
  C -->|Keep editing| A
  C -->|Save draft| D["Persist TripDraft JSON"]
  C -->|Remove everything| X["Delete existing draft and leave"]
  D --> L["Draft list"]
  L --> R["Resume saved stage/data"]
  R --> A
  A --> S["Save real trip then complete/remove draft"]
```

Save-as-draft persists draft fields, stops, pricing, branch selections, wizard version/step and repeat configuration. Failure stays in wizard with error. Owners can inspect eligible agency drafts; other users are restricted to their own drafts, with additional primary-branch checks in draft reads. Resume loads saved JSON and restores supported versioned wizard state.

Deleting a user-selected draft marks the six-month soft-delete window; eligible restoration checks agency/creator/parent state. Completing a real trip validates its agency and physically removes the completed draft as workflow cleanup, which is distinct from user-selected deletion.

Duplicate opens a configuration workflow based on the selected trip; review new identity/dates/resources before saving. It does not silently duplicate passenger bookings or their finance history. Closing duplicate/configuration without commit does not create a new departure. Browser-local bus drafts and DB TripDraft records are separate features.

**Sources:** [draft/duplicate list](../apps/web/src/features/transport/TripPage.tsx), [duplicate dialog](../apps/web/src/features/transport/DuplicateTripDialog.tsx), [wizard save/resume](../apps/web/src/features/transport/TripWizard.tsx), [draft services](../apps/api/src/services/transport.service.ts).

## 19. Trip detail, reassignment, price and brochure

**Entry:** trip profile and related bookings/stats/cancellations/resource actions.

```mermaid
flowchart TD
  A["Trip profile"] --> B["Bookings, stats or cancellations tab"]
  A --> R["Branch/bus/driver assignment dialog"]
  R --> V{"Valid active scope/resources?"}
  V -->|No| R
  V -->|Yes| S["Update trip and reload"]
  R -->|Cancel| A
  A --> P["Price, itinerary or share preview"]
  P -->|Close| A
  P --> D["Download/copy/share"]
```

Assignments load active branches/buses/drivers and filter resources against the primary branch. Branch selection/primary changes can reset incompatible selected resources. Save validates against current server state; failure stays in modal; success invokes profile refresh. `TripAssignmentModal` blocks its close callback while saving and uses focus/Escape handling.

Price and itinerary dialogs are read/preview surfaces. Trip/brochure sharing can copy a public trip URL or render/download output; closing it does not alter the trip. A failed file/share/clipboard action should be retried at that action, not by recreating the departure. BookingShareModal currently swallows some clipboard/PDF errors without a visible error message; do not assume every failed share action displays an error.

Trip status cancellation, dedicated trip deletion and generic deletion preview are different paths. Direct cancellation only changes trip status/audit. Dedicated trip deletion rejects in-progress trips, then marks cancelled/deleted; it does not cancel/refund bookings. Generic `/transport/.../delete` applies stronger live-hold/confirmed-booking/dependency checks. This difference is an implementation inconsistency, not a guarantee that every delete path checks identical conditions.

**Sources:** [trip profile](../apps/web/src/features/transport/TripPage.tsx), [assignment dialog](../apps/web/src/features/transport/TripAssignmentModal.tsx), [price dialog](../apps/web/src/features/transport/TripPriceDialog.tsx), [share dialog](../apps/web/src/features/transport/TripShareModal.tsx), [transport service](../apps/api/src/services/transport.service.ts), [generic deletion](../apps/api/src/services/transport-deletion.service.ts).

## 20. Normal-trip booking: search, seats, travellers and payment

**Entry/access:** Booking type chooser → normal trips; direct trip prefill; trip Book action. Requires booking read/create and optional payment permission.

```mermaid
flowchart TD
  subgraph A["1. Find departure"]
    direction LR
    S["Search/browse"] --> B{"Bus assigned?"}
    B -->|No| X["Prompt; return to results"]
    B -->|Yes| G["Open seat dialog"]
  end
  subgraph H["2. Reserve and enter details"]
    direction LR
    C["Choose seats"] --> V{"Hold acquired?"}
    V -->|Conflict| C
    V -->|Yes| P["Travellers and journey points"]
  end
  subgraph R["3. Review and confirm"]
    direction LR
    F["Price and payment"] --> Q["Confirmation dialog"]
    Q -->|Cancel| F
    Q -->|Confirm| D["Atomic save and PNR"]
  end
  A --> H --> R
  R -->|Back: preserve hold| H
```

| Stage/condition    | Forward result                                                                                                                | Back/cancel/retry                                                                                                                            |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Type selector      | Normal vs tour catalog; URL `type` updates                                                                                    | Browser `popstate` resets search/results and restores recognized type; not a full passenger-draft restore                                    |
| Search             | Optional city/date filters; source and destination cannot match                                                               | Search releases current hold best-effort, clears selection and loads results; error remains on search/results                                |
| Trip without bus   | Show bus-required backdrop prompt                                                                                             | Return to results; assigning bus is a separate authorized trip action                                                                        |
| Choose trip        | Open seat dialog; refresh availability every four seconds                                                                     | No seat is reserved until hold succeeds; fetch failure allows retry                                                                          |
| Continue seats     | Transaction locks selected seats, returns ten-minute hold; create one passenger row per seat and a confirmation key           | Conflict refreshes availability. Change seats asks release confirmation, then releases/clears passengers and returns to Seats                |
| Passenger details  | Choose ordered boarding/drop-off points, primary contact and seat-compliant traveller attributes                              | Client supports defaults for optional traveller fields; server validates normalized input, seat restrictions and points                      |
| Price/payment      | Apply configured category discounts, permitted manual discount/final-price UI normalization, optional GST; Later/Full/Partial | Partial must be positive and no more than total; permission required for initial payment. Back returns to passengers preserving current hold |
| Final confirmation | Shared confirmation, then server locks/rechecks hold, prices and inventory; persist booking/passengers/finance/jobs           | Decline stays on review. Errors retain current key; existing authorized key result is reused rather than issuing another booking             |
| Success            | Navigate `/dashboard/bookings/{pnr}?confirmed=1`                                                                              | Ticket/export failure does not mean booking failed                                                                                           |
| Hold expires       | Clear hold/seats/passengers, return to Seats with message                                                                     | Select and reserve again; server expiry is authoritative                                                                                     |

**Dialog exits:** X/Cancel booking and Escape call `cancelBookingFlow`, return to search, clear in-memory journey/payment/selection and release hold best-effort. The booking dialog does not attach a backdrop-click cancel handler. Busy saving prevents explicit cancellation. Shared final-confirmation backdrop/Escape cancels only the confirmation, preserving booking review/hold. If the tab closes unexpectedly, expiry releases inventory; no confirmed booking exists from a hold alone.

**Sources:** [booking workspace](../apps/web/src/features/booking/BookingWorkspace.tsx), [booking type selector](../apps/web/src/features/booking/BookingTypePicker.tsx), [booking controller](../apps/api/src/controllers/booking.controller.ts), [booking service](../apps/api/src/services/booking.service.ts), [seat cleanup](../apps/api/src/services/seat-hold-cleanup.service.ts).

## 21. Tour booking: categories, places and travellers

**Entry/access:** Tour catalog, direct `tourId`, or package Book action. Uses quantity holds on TourHold rather than transport seat rows.

```mermaid
flowchart TD
  subgraph A["1. Reserve places"]
    direction LR
    P["Tour and quantities"] --> V{"Eligible capacity?"}
    V -->|No| P
    V -->|Yes| H["Ten-minute hold"]
  end
  subgraph B["2. Prepare booking"]
    direction LR
    T["Traveller details"] --> F["Price and payment"]
    F -->|Back| T
  end
  subgraph C["3. Commit"]
    direction LR
    Q["Confirm under Trip lock"] --> R{"Valid live hold?"}
    R -->|Yes| S["Persist and show ticket"]
    R -->|No| E["Return to stage 1 and reserve"]
  end
  A --> B --> C

```

| Condition/action    | Forward behavior                                                                                                                                         | Return/close/error                                                                                                                    |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| Numeric capacity    | Available places = capacity minus confirmed travellers and live holds                                                                                    | Sold-out/insufficient quantity blocks Reserve; null capacity is displayed as open capacity                                            |
| Category quantities | Match available fare categories; one row per traveller                                                                                                   | Default/category-specific prices feed server recomputation; invalid categories reject confirmation                                    |
| Reserve             | Create ten-minute quantity hold, new confirmation key and traveller rows                                                                                 | Error stays in package step; server serializes capacity with a Trip-row lock                                                          |
| Traveller stage     | Primary phone required; optional other fields can be supplied/defaulted; primary-details prompt supports deferred entry                                  | Back returns through flow stages; All traveller details and primary prompt are separate native dialogs                                |
| File picker         | Set selected filename and passenger document reference/type                                                                                              | File bytes are not uploaded by this picker. The displayed storage claim is not implemented; do not rely on it for ID document storage |
| Price/payment       | Server applies package discounts (including applicable couple/child/custom audiences), agency operator-discount cap and optional GST; Later/Full/Partial | Invalid discount/partial amount/primary phone stays on review with error; change earlier stage to correct                             |
| Confirm             | Validate hold ownership/expiry/count and current capacity; persist booking, passengers, finance snapshots/jobs                                           | Retrying same key resolves authorized existing result; failed confirmation does not imply a new booking exists                        |
| Confirmed           | Render ticket and export controls in current component                                                                                                   | Back to bookings link leaves confirmed result; returning to catalog cannot undo the booking                                           |
| Expiry              | Return to package/places stage and refresh availability                                                                                                  | Traveller details are not a new reservation; acquire a new hold before confirming                                                     |

**Cancel/back:** Cancel releases hold best-effort, removes `step`/`tourId` from URL with `replaceState`, then returns to catalog. Step navigation uses `replaceState`; it does not add a browser-history entry for each form stage. Do not equate Browser Back with the form Back control. Closing nested traveller dialogs returns to the current stage rather than releasing places unless the explicit cancel path is invoked.

**Sources:** [tour booking UI](../apps/web/src/features/booking/TourBookingFlow.tsx), [catalog](../apps/web/src/features/booking/TourCatalog.tsx), [tour service](../apps/api/src/services/tour-booking.service.ts).

## 22. Customer profiles, leads and booking history

**Entry/access:** Customers list/new/profile/edit; requires booking read and booking-create for mutations.

```mermaid
flowchart LR
  A["Customer directory"] --> P["Profile, statistics and bookings"]
  A --> F["New customer form"]
  P --> F
  F --> V{"Valid details and linked trip in scope?"}
  V -->|No| F
  V -->|Yes| S["Save and open profile"]
  P --> B["Open booking/ticket"]
  P --> D["Confirm customer deletion"]
  D --> A
```

Create/update reusable customer contact/lead details and optionally link an interested trip. Quick trip/tour creation can return a newly saved trip into the form; canceling the customer form later does not undo that trip. Profile tabs load statistics/history and open individual bookings through their PNR route.

The customer list also derives some entries from booking passengers. Deleting such a derived profile can create a tombstone to hide it; deleting a stored profile sets `deletedAt`. Passenger/booking history is not erased. Editing reusable contact data does not promise rewriting historical passenger snapshots.

**Back/cancel/error:** form Cancel/Back returns to profile/list; error stays on form; nested quick-trip backdrop/X closes its unsaved UI but may leave completed independent saves. Duplicate/invalid details or other-scope trip linkage are rejected. **No customer Restore route or six-month purge-worker handling currently exists.** The general Deleted/Restore promise must not be applied to this module.

**Sources:** [customer form](../apps/web/src/features/management/CustomerForm.tsx), [profile](../apps/web/src/features/management/CustomerRecordPage.tsx), [customer tabs](../apps/web/src/features/management/CustomerDetailTabs.tsx), [customer service](../apps/api/src/services/customer.service.ts).

## 23. Booking records, ticket lookup, sharing and downloads

**Entry:** booking history/list/PNR lookup, confirmation destination, customer/trip booking links, public ticket share.

```mermaid
flowchart TD
  A["PNR lookup or booking row"] --> V{"Accessible booking?"}
  V -->|No| E["Error or return to list"]
  V -->|Yes| D["Booking/ticket detail"]
  D --> S["Share dialog or ticket export menu"]
  S --> C["Copy link, browser share or download"]
  C -->|Failure| S
  S -->|Close| D
  D --> F["Permitted payment/cancellation action"]
```

Authenticated lookup loads full authorized booking detail. Public `/api/public/tickets/:pnr` exposes a constrained masked view; it does not authorize staff finance. Status display may mark a ticket cancelled when its trip is cancelled even if the booking record itself has not been financially cancelled; reconcile the two states before concluding a refund exists.

Ticket export can open automatically on confirmation through its menu logic, or be invoked later. Sharing offers public URL/copy/provider/browser mechanisms as implemented by component; a successful clipboard/download is not message delivery. Native/browser sharing may be unavailable; copy/download remain separate actions. No server edit is undone by closing a read-only detail, price, passengers or share modal.

**Back/close:** record Back returns to bookings; detail dialog backdrop/Escape/X closes detail only; share Escape/X closes share. Finalize financial actions through their own confirmations. A ticket render/download failure after API confirmation should retry the export, not create a replacement booking.

**Sources:** [record page](../apps/web/src/features/booking/BookingRecordPage.tsx), [lookup](../apps/web/src/features/booking/TicketLookup.tsx), [ticket menu](../apps/web/src/features/booking/TicketExportMenu.tsx), [share modal](../apps/web/src/features/booking/BookingShareModal.tsx), [public API](../apps/api/src/routes/public-share.routes.ts).

## 24. Passenger collections and initial payments

**Entry/access:** booking confirmation payment choice, booking payment action or finance lookup. Requires finance-payment authority for recording.

```mermaid
flowchart TD
  A["Booking payment view"] --> S{"Booking confirmed?"}
  S -->|No| X["Cannot collect on cancelled booking"]
  S -->|Yes| F["Amount, method and reference"]
  F --> V{"Positive amount within remaining balance?"}
  V -->|No| F
  V -->|Yes| L["Lock booking and recheck payments"]
  L -->|Concurrent balance conflict| F
  L --> P["Payment record, ledger and audit"]
  P --> R["Reload balance and history"]
```

The standalone collection API validates finite positive money, locks Booking and rejects overpayment using current posted payments. It writes PaymentRecord, positive PAYMENT ledger and audit. Supported methods are cash/bank transfer/card/UPI/other; these are recording labels, not provider payment initiation.

Initial booking payment has Later, Full and Partial choices. Later creates no initial collection. Full uses the server total; Partial must be greater than zero and no greater than that total. Initial records are part of booking confirmation's transaction/idempotency behavior.

**Back/cancel/error:** decline the action confirmation or leave a payment form before submit and no collection is posted. An API error stays on the initiating screen. Standalone payment posting is not universally idempotent: after an ambiguous timeout, reload history/balance before submitting again. Closing the screen does not reverse a saved payment. Refund/cancellation are separate controlled posting paths.

**Sources:** [record actions](../apps/web/src/features/booking/BookingRecordPage.tsx), [finance workspace](../apps/web/src/features/finance/FinanceWorkspace.tsx), [payment service](../apps/api/src/services/finance.service.ts), [initial booking payments](../apps/api/src/services/booking.service.ts).

## 25. Direct booking cancellation and recorded refund

**Entry/access:** booking record Cancel; requires finance-cancel, confirmed booking and departure still in future at commit.

```mermaid
flowchart TD
  A["Open cancellation review"] --> Q["Load policy quote"]
  Q --> F["Review or enter cancellation fee"]
  F -->|Keep booking / Escape| K["Close with booking unchanged"]
  F --> R["Refund details stage"]
  R -->|Back| F
  R --> C["Confirm cancellation"]
  C --> V{"Current status, time and amount valid?"}
  V -->|No| R
  V -->|Yes| S["Cancel, release inventory, post refund and reversals"]
  S --> H["Reload booking and financial history"]
```

| Decision/step            | Actual forward effect                                                                                                                                                                                                           | Return/error behavior                                                                                                                       |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Open                     | Load quote; initialize editable fee from policy                                                                                                                                                                                 | Already cancelled/unavailable quote gives error; booking remains unchanged                                                                  |
| Policy `NONE`            | Apply cancellation tiers; no configured tiers means 100% fee                                                                                                                                                                    | `NONE` does not mean zero. Explicit fixed amount can differ from policy after validation                                                    |
| Fixed fee review         | UI requires 0..total, at most two decimals; API caps fixed fee at total                                                                                                                                                         | Invalid fee stays at review; Continue obtains current quote with selected fee                                                               |
| Refund details           | Enter real-world refund method/reference as required by UI; review eligible amount                                                                                                                                              | Back returns to fee review. Keep booking/X/Escape closes before posting; cancellation dialog has no explicit backdrop-click dismiss handler |
| Commit                   | Lock Booking, recheck confirmed status/departure, calculate fee/refund, mark cancelled, create cancellation, release booked seats, reverse applicable operator payable/commission, update pending review and queue notification | Atomic failure leaves these transaction effects uncommitted; refresh if response is ambiguous                                               |
| Positive eligible refund | Automatically create RefundRecord, negative REFUND ledger and audit in cancellation transaction                                                                                                                                 | If refund metadata absent, use OTHER / AUTO-CANCELLATION-RECORD; audit says `transferInitiated: false`                                      |
| Success                  | Report `refundRecorded`, reload cancelled booking                                                                                                                                                                               | There is no actual bank transfer. Operational payout must be reconciled with recorded history                                               |

The service uses departure timestamp or fallback `travelDate + 24 hours`; cancellation at/after that boundary fails. A previously displayed quote does not guarantee later commit will succeed. A cancelled trip status alone has not performed this booking transaction.

**Sources:** [two-stage cancellation UI](../apps/web/src/features/booking/BookingRecordPage.tsx), [charge picker](../apps/web/src/features/finance/CancellationChargePicker.tsx), [controller](../apps/api/src/controllers/finance.controller.ts), [transaction](../apps/api/src/services/finance.service.ts), [policy calculations](../apps/api/src/services/finance-calculations.ts).

## 26. Separate refund recording and cancellation-request review

**Entry/access:** remaining refund action; cancellation review list/detail/edit. Refund needs finance-refund; request creation needs booking-read; review needs finance-cancel plus scope.

```mermaid
flowchart TD
  subgraph A["1. Submit request"]
    direction LR
    B["Confirmed booking"] --> V{"Already pending?"}
    V -->|Yes| E["Inspect existing request"]
    V -->|No| P["Persist PENDING and notify"]
  end
  subgraph R["2. Review"]
    direction LR
    D{"Decision"} -->|Reject| J["Record rejection"]
    D -->|Approve| C["Cancel booking atomically"]
  end
  subgraph F["3. Financial record"]
    direction LR
    G["Eligible refund auto-recorded"] --> Q{"Any unrecorded balance?"}
    Q -->|No| X["No further refund allowed"]
    Q -->|Yes| U["Separate refund endpoint"]
  end
  A --> R
  R -->|Approval only| F
```

| Condition/action                    | Result                                                                              | Back/error/retry                                                                                                                                   |
| ----------------------------------- | ----------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Submit request on confirmed booking | Lock Booking; upsert request as PENDING; audit and durable event                    | Existing pending request rejects duplicate; a previously reviewed request can be reset if booking still confirmed                                  |
| Review list                         | Pending requests scoped to agency and service branch rules                          | View opens read-only detail; edit/review route performs decision. Empty pending list is not complete cancellation history                          |
| Reject                              | Conditional PENDING update, reviewer/note/time and rejection event                  | Concurrent review gives REQUEST_CLOSED; refresh list                                                                                               |
| Approve                             | Invoke cancellation with selected charge policy/amount and pending-request link     | Status/departure/charge conflicts leave request unresolved until corrected; successful approval includes cancellation's automatic refund recording |
| Standalone refund                   | Requires CANCELLED booking and positive amount ≤eligible cap minus recorded refunds | Normal cancellation already records full eligible balance, so another refund usually fails REFUND_LIMIT                                            |
| Close/cancel review or detail       | Return to list/record with no unsubmitted decision                                  | A saved rejection/approval is not undone by Back; notification follow-up failure does not reverse committed review                                 |

**Sources:** [review UI](../apps/web/src/features/finance/CancellationRequests.tsx), [detail overlay](../apps/web/src/features/finance/CancellationDetailModal.tsx), [request/review service](../apps/api/src/services/stage4.service.ts), [refund service](../apps/api/src/services/finance.service.ts).

## 27. Commission report, adjustment and settlement

**Entry/access:** finance commission workspace. Employee view is self-only; settlement preview/post requires exact owner or branch-admin role **and** finance-settlement permission.

```mermaid
flowchart TD
  A["Report with employee, branch, period and timezone"] --> O["Open settlement"]
  O --> P["Choose amount/percentage and calculate preview"]
  P --> E{"Valid target and available payout?"}
  E -->|No| P
  E -->|Yes| C["Enter payout, method and reference"]
  C -->|Change calculation| P
  C --> S["Post using stable idempotency key"]
  S -->|Stale balance| P
  S --> H["Linked booking allocations, ledger and settlement history"]
```

Select employee/date period and an authorized branch; multi-branch branch-admin settlement requires a branch choice. Opening a single row can scope the preview to its employee/day, while a report-level action uses chosen filters. The period timezone defines date boundaries; changing it changes the calculation window.

Preview computes eligible sales, current/target commission, adjustment, already-paid amount, ledger balance, available payout and debt. Changing value/mode clears preview/payout; stale async results are ignored by request revision. Payout must fit current availability and money precision. Zero payout is allowed only when a nonzero commission adjustment is being recorded.

Commit revalidates under transaction, allocates/link records to bookings, posts adjustments/payout ledger and audit, and stores a settlement idempotency key. Exact authorized replay returns the prior result; a reused key with different scope/amount/method/reference/period/calculation is rejected. A stale settlement limit requires refreshed preview.

**Back/close:** close settlement overlay without submit returns to report; calculation changes are local until commit. Settlement close callback blocks while saving, and Escape/backdrop use that callback; success closes modal, switches to Settled and refreshes history. CSV export pages through the chosen report/history; it is not payout execution.

**Sources:** [commission UI](../apps/web/src/features/finance/CommissionWorkspace.tsx), [commission scope](../apps/api/src/services/commission-access.ts), [settlement service](../apps/api/src/services/commission.service.ts), [settlement allocation logic](../apps/api/src/services/commission-calculations.ts).

## 28. Operator settlement, ledger and financial reports

**Entry/access:** finance workspace/ledger record and report exports. Finance-read for viewing; generic settlement additionally exact finance-admin role.

```mermaid
flowchart TD
  A["Finance filters and period"] --> R["Reports, ledger and cancellation activity"]
  R --> D["Inspect linked record"]
  D -->|Back| R
  R --> E["XLSX/PDF export"]
  A --> S["Operator settlement form"]
  S --> V{"Valid party, amount and scope?"}
  V -->|No| S
  V -->|Yes| P["Post settlement and ledger"]
  P --> R
```

Finance filters retain agency/branch/employee/date/trip context. Employees have self-only restrictions for finance/commission-sensitive data; not all finance-read users receive all employee payables. Ledger detail independently checks row ownership and commission visibility. Booking-date, payment/refund-date and travel-date reports must not be mixed as if their totals share a basis.

Generic settlement accepts operator party rules and positive money; employee payouts are rejected with `USE_COMMISSION_SETTLEMENT` and must use booking-linked commission settlement. Party/agency/branch mismatches are rejected. Save writes settlement/ledger/audit; no bank transfer is initiated.

**Back/error/export:** detail Back returns to workspace/list; export failure leaves report intact. Empty results prompt filter review, not permission widening. Standalone settlement and payment recording require history inspection after an ambiguous timeout before repetition. Downloaded report is a snapshot; Back/close does not delete ledger history.

**Sources:** [finance workspace](../apps/web/src/features/finance/FinanceWorkspace.tsx), [ledger detail](../apps/web/src/features/finance/FinanceRecordPage.tsx), [finance service](../apps/api/src/services/finance.service.ts), [report controller/export](../apps/api/src/controllers/finance.controller.ts).

## 29. Finance settings and agency discount limits

**Entry/access:** finance/settings UI. Finance settings require exact owner authority in service plus route finance-settings grant; discount cap route requires `AGENCY_ADMIN`.

```mermaid
flowchart TD
  A["Load current settings and cap"] --> E["Edit GST, commission and tier rows"]
  E --> V{"Valid rates, values and unique tier hours?"}
  V -->|No| E
  V -->|Yes| S["Persist FinanceSettings and tiers"]
  A --> C["Enable/type/value discount cap"]
  C --> D{"Owner and valid cap?"}
  D -->|No| C
  D -->|Yes| P["Persist agency discount limits"]
```

Load persisted settings, edit GST rate/order, commission type/value and cancellation tiers. Validation enforces money/rate constraints, non-negative hours and unique tier thresholds with fee percentages 0..100. Settings save replaces tier configuration in its service transaction. No tiers does not block cancellation: policy fallback is 100% fee.

Discount cap is a separate agency write and can be enabled/disabled with fixed/percentage rules. Booking clients normalize manual discount/final-price input to the allowed server contract; the server rejects disabled/mismatched/excess discounts. These settings affect subsequent calculations; they are not an automatic rewrite of previously posted booking snapshots.

**Back/cancel:** unsubmitted fields are local; leaving does not save them. Separate Save settings and Save discount-limit actions do not form one universal atomic screen transaction. Failure shows error and keeps current form; reload server state after uncertain save.

**Sources:** [finance workspace](../apps/web/src/features/finance/FinanceWorkspace.tsx), [finance settings service](../apps/api/src/services/finance.service.ts), [discount service](../apps/api/src/services/booking.service.ts), [finance calculations](../apps/api/src/services/finance-calculations.ts).

## 30. Agency billing setup, preview and checkout

**Entry/access:** billing/setup, billing recovery gate, owner settings Billing. Owner role required for checkout; staff are directed to contact owner.

```mermaid
flowchart TD
  A["Current access and published offers"] --> P["Choose plan/interval"]
  P --> Q["Create or recover checkout attempt"]
  Q --> R["Review renewal and trial timing"]
  R -->|Change plan / Back| P
  R --> C["Explicit terms agreement"]
  C --> K["Razorpay authorization modal"]
  K -->|Dismiss/fail| R
  K -->|Authorization| V["Server verify and provider reconcile"]
  V --> S["Refresh access or pending status"]
```

| Condition/stage                            | Forward behavior                                                           | Back/cancel/retry                                                                                                                                    |
| ------------------------------------------ | -------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| PREVIEW / permitted access                 | Creation-anchored calendar-month preview can allow Explore/dismiss         | Dismissal records local reminder state only; it does not extend preview/trial dates                                                                  |
| SETUP_REQUIRED / RESTRICTED                | Recovery gate restricts operations; permitted home/settings/billing remain | Current backdrop/Escape dismiss closes the UI even outside preview; API/proxy restrictions still apply. Only valid-preview dismiss starts a reminder |
| BillingSetup stages                        | Intro → plan → review → authorization consent → status/completion          | Implemented Back buttons return to intro/plan/review; changing selection resets relevant checkout/consent state                                      |
| Catalog unavailable                        | Show unavailable state                                                     | Retry/configure provider and published offer; display price alone is not checkout readiness                                                          |
| Terms not agreed                           | Authorization action disabled/no-op                                        | Review and agree before opening provider                                                                                                             |
| Provider script/network failure            | Show error; script loader clears failed load for retry                     | No local success state assumed                                                                                                                       |
| Provider modal dismissed or payment.failed | Promise rejects with retry message                                         | Remains in billing flow; dismissal is not subscription cancellation. Attempt may already exist; recover/reconcile before creating another            |
| Authorization returned                     | POST verify then reload billing/user                                       | Provider/webhook state can still be pending. Use refresh/reconcile rather than assuming checkout callback alone grants access                        |

**Persistence:** BillingAttempt, provider subscription references, access windows and durable jobs. First checkout/trial usage is anchored to persisted state. Legacy access has a separate enrollment path. Billing display does not initiate passenger collections.

**Sources:** [billing setup](../apps/web/src/features/billing/BillingSetup.tsx), [billing workspace](../apps/web/src/features/billing/BillingWorkspace.tsx), [gate](../apps/web/src/features/billing/BillingGate.tsx), [provider modal API](../apps/web/src/features/billing/api.ts), [billing service](../apps/api/src/services/billing.service.ts), [policy](../apps/api/src/services/billing-policy.ts).

## 31. Subscription change, cancellation, renewal and reconciliation

**Entry/access:** owner billing summary/actions; provider webhooks and background worker.

```mermaid
flowchart TD
  A["Current mandate and access windows"] --> D{"Owner action or provider event?"}
  D -->|Change| N["Authorize replacement mandate"]
  N -->|Not authorized| A
  N -->|Authorized| S["Schedule replacement; cancel old mandate as defined"]
  D -->|Cancel| C["Confirm mandate/pending-change cancellation"]
  C --> A
  D -->|Webhook / renewal| W["Persist event/job and fetch provider state"]
  W --> R["Reconcile invoices and access windows"]
  R --> A
```

Changes use a replacement mandate, normally scheduled for next renewal. Current mandate is cancelled only after required replacement authorization; local remaining entitlement is retained. Cancel pending checkout/change and cancel current subscription are separate actions, each with a confirmation description. Declining confirmation leaves state unchanged. An already cancelled original mandate cannot be reactivated by closing the UI or cancelling its replacement; another authorization may be needed to continue after current access ends.

Subscription cancellation ends the provider mandate but does not refund earlier charges. App access can continue through persisted trial/paid-through deadline. Unpaid renewal can enter three-day grace from its due date; reconciliation does not endlessly extend it. Confirmed recurring invoices restore paid access; authorization transactions are not recurring subscription payments.

Webhook verifies signed raw bytes, stores deduplicated event/job and acknowledges. Worker leases durable jobs, fetches current provider state and reconciles replay/out-of-order events. Five-second worker tick is separate from scheduled minute/hour reconciliation keys. Refresh/reconcile buttons fetch current state rather than editing it manually.

**Return/failure:** a provider timeout can be ambiguous; service recovers attempts via provider references before another creation. UI errors remain in billing; refresh after a cancellation/change before leaving. Losing a tab does not stop webhook/worker updates. Provider-managed state cannot be bypassed through the legacy manual subscription endpoint.

**Sources:** [billing UI](../apps/web/src/features/billing/BillingWorkspace.tsx), [billing service](../apps/api/src/services/billing.service.ts), [worker](../apps/api/src/services/billing-worker.service.ts), [billing routes/webhook](../apps/api/src/routes/billing.routes.ts).

## 32. Platform plans, price versions and legacy invoices

**Entry/access:** platform Billing plans/prices and agency subscription/invoice screens. Platform allowlist and service role checks apply.

```mermaid
flowchart TD
  A["Plan administration"] --> E["Edit description/order/published state"]
  E --> S["Save plan"]
  S --> P["Publish monthly/yearly price version"]
  P --> C["Public catalog when plan and price published"]
  A --> I["Agency manual invoice"]
  I --> V{"Provider-managed invoice?"}
  V -->|Yes| R["Provider reconciliation only"]
  V -->|No and OPEN| M["Record manual paid method/reference"]
```

Plan editor saves descriptive/publication fields and publishes eligible provider prices. Publication creates immutable price versions and provider mapping; it does not silently alter existing subscription agreements. A save/publish sequence can have partial effects: plan saved but a later provider price publication failed. Review current plan/price state before retrying.

Legacy subscription administration can update manual subscription state where service permits, but Razorpay-managed subscriptions reject manual overrides with `PROVIDER_MANAGED`. Manual invoice creation is platform-only. Mark-paid accepts platform or own-agency owner for OPEN non-provider invoices; already closed or provider-linked invoice rejects. Marking a manual invoice paid does not establish a Razorpay renewal or automatically prove bank receipt.

The retained `PUT /api/subscription` plan-request endpoint always rejects with `USE_BILLING_CHECKOUT`; follow owner checkout instead. Catalog pricing uses paise internally for provider amounts; current integration does not produce statutory GST invoices.

**Back/cancel/error:** unsubmitted edits stay local; Back does not unpublish a saved offer. Provider/API error remains on editor. Manual paid actions require review of history if response is ambiguous; do not resubmit under the assumption that failed UI rendering means no saved payment.

**Sources:** [plan editor](../apps/web/src/features/billing/PlanAdministration.tsx), [platform billing](../apps/web/src/features/platform/PlatformBilling.tsx), [legacy subscription admin](../apps/web/src/features/management/SubscriptionAdmin.tsx), [plan service](../apps/api/src/services/billing.service.ts), [legacy invoice service](../apps/api/src/services/stage4.service.ts).

## 33. Inbox, staff delivery preferences and browser devices

**Entry/access:** bell/quick inbox, Notifications page and settings notifications tab. Ownership is user/session/category scoped.

```mermaid
flowchart TD
  A["Inbox or notification settings"] --> P["Save channel/category preferences"]
  A --> I["Read/unread/delete or restore inbox item"]
  A --> B{"Enable this browser?"}
  B -->|Unsupported/blocked| E["Unavailable or browser-settings guidance"]
  B -->|Permission granted| D["Register current session device"]
  D --> T["Queue test or eligible event delivery"]
  T --> R["Provider acceptance or retry/expiry"]
  I --> A
```

| Action/condition               | Forward result                                                                                                     | Back/failure/persistence                                                                                                            |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------- |
| Inbox filters/cursor/load more | Fetch authorized records and unread counts                                                                         | Retry failed load; quick inbox Escape/close/outside handler closes overlay, not records                                             |
| Read/unread/read-all           | Update own inbox state and announce cross-tab change                                                               | Opening an eligible item can mark it read before target navigation. Back does not revert read state                                 |
| Delete/restore                 | Soft-delete supported own item; restore if deadline/ownership valid                                                | Deleted visibility required to find it; delivery history remains separate from inbox visibility                                     |
| Save preferences               | Persist independent in-app/email/browser masters and retained category choices                                     | Turning master off retains category choices. Unsubmitted changes are local; account/required passenger messages have separate rules |
| Enable device                  | Check secure context/support/config; request permission only on explicit action; register vendor endpoint and keys | Denied permission requires browser settings; retrying API cannot force browser permission                                           |
| Disable device / logout        | Remove this session's registration; keep other devices/preferences as applicable                                   | Browser permission and app registration are separate; logout/revocation invalidates delivery eligibility                            |
| Test push/email                | Queue eligible test respecting settings/limits                                                                     | Queued/accepted is not inbox/OS display proof; SIMULATED development email is not real delivery                                     |
| Delivery failure               | Backoff/retry according to NotificationDelivery; expired endpoints removed                                         | Durable provider delivery attempts are bounded; do not assume every BillingJob kind shares the same terminal retry rule             |

Required verification/recovery/invitation/billing/passenger transactional messages are not all disabled by optional staff email switches. Recipients are rechecked for current role/branch; employees do not receive manager-review requests. Push registration requires an agency session; a platform allowlisted push route alone does not satisfy that requirement for an agency-less Super Admin.

**Sources:** [inbox](../apps/web/src/features/management/NotificationsPage.tsx), [preferences/device UI](../apps/web/src/features/management/NotificationSettings.tsx), [quick inbox](../apps/web/src/features/management/NotificationQuickView.tsx), [push routes](../apps/api/src/routes/push.routes.ts), [notification service/policy](../apps/api/src/services/notifications.service.ts), [category policy](../apps/api/src/services/notification-policy.ts).

## 34. Profile, account-security dialogs and local UI settings

**Entry:** Profile/Settings tabs; account email/password/MFA dialogs; locale/density/table controls.

```mermaid
flowchart TD
  A["Settings/profile"] --> F["Edit own profile or eligible agency identity"]
  F --> S["Save and refresh user"]
  A --> C["Sensitive account-change dialog"]
  C --> V["Start and confirm required challenge"]
  V -->|Wrong/expired| V
  V -->|Valid| P["Commit email/password/MFA change"]
  C -->|Close| A
  A --> U["Language and local appearance controls"]
```

Profile updates save own names/phone and, only for an eligible agency-scoped user with agency-update permission, embedded agency identity. Sensitive customer email/password changes and MFA enrollment/removal use challenge start/confirm actions. Optional MFA methods include email and authenticator, with recovery-code handling where implemented. Follow exact dialog prompts; normal profile Save does not silently change a password.

Legacy email-change request uses password validation and a verification link; confirming can revoke sessions and require login. Security challenge expiry/retry errors stay in dialog; closing it discards local input but cannot undo a completed change or an already sent code. Do not confuse customer security dialogs with current password-only admin login/settings.

Settings tabs are reflected in URL/history and `popstate`; switching tabs follows configured valid tab names. Density, table page size/stripes and language/browser presentation settings have local storage/cookie or locale-provider behavior, distinct from DB notification preferences. They are not automatically shared agency policy. Closing the settings page does not roll back an already persisted preference or immediate local appearance change.

**Sources:** [tabbed settings](../apps/web/src/features/management/TabbedSettings.tsx), [profile](../apps/web/src/features/auth/components/ProfileWorkspace.tsx), [account-security dialog](../apps/web/src/features/auth/components/AccountSecurityDialog.tsx), [profile service](../apps/api/src/services/profile.service.ts), [security service](../apps/api/src/services/account-security.service.ts), [locale provider](../apps/web/src/i18n/LocaleProvider.tsx).

## 35. Staff personal information and private document images

**Entry/access:** team member Profile/Documents and member edit. Document routes require agent-read or agent-update plus target-member service authorization.

```mermaid
flowchart TD
  A["Authorized member profile"] --> L["Load personal details/documents"]
  L --> U["Select image, label and document type"]
  U --> V{"Valid JPEG/PNG/WebP at most 1 MB?"}
  V -->|No| U
  V -->|Yes| S["Store private bytes and metadata"]
  S --> R["Read authorized data URL"]
  R --> D["Delete or eligible restore"]
  D --> L
```

Member edits can save account/access and personal details using separate requests; a later failure can leave earlier account changes saved. Document upload validates base64 canonical encoding, decoded size and format signature, not only claimed MIME. It stores UserDocument bytes in PostgreSQL and metadata/uploader attribution. Read returns an authorized data URL and omits internal raw content/uploader fields as defined by service.

Image viewing is not a public asset URL. Deleting a document uses six-month soft retention; restore checks current user/parent/window. Purge removes expired document bytes. Ordinary employees do not gain document administration from self-profile navigation. Tour booking's filename-only picker is a different feature and does not use this upload endpoint.

**Back/error:** cancel file selection causes no upload; validation failure stays on form; failed document read can be retried. Closing image preview does not delete it. Delete/restore mutations remain after leaving profile. Use active/deleted/all visibility to find eligible retained document rows.

**Sources:** [member profile](../apps/web/src/features/management/MemberProfile.tsx), [member edit](../apps/web/src/features/management/MemberEditForm.tsx), [document routes](../apps/api/src/routes/user-documents.routes.ts), [document service](../apps/api/src/services/user-documents.service.ts).

## 36. Activity, audit and privacy access/erasure

**Entry:** activity/audit pages, public privacy request, staff privacy workspace, platform privacy review.

```mermaid
flowchart TD
  A["Public subject or signed-in staff request"] --> P["PENDING request"]
  P --> V{"Authorized reviewer verifies identity?"}
  V -->|Reject| J["REJECTED"]
  V -->|Yes| Q["VERIFIED"]
  Q --> E["Export verified subject data"]
  Q --> R{"Complete or retain?"}
  R -->|Retention required| T["RETAINED with reason"]
  R -->|Eligible access/erasure| C["COMPLETED and audit event"]
```

Activity/audit reads are filtered by service scope and should retain agency/branch/actor/time context. They are observational records, not a replay/undo control. Back/filter changes do not alter audit history. Platform service status exposes redacted operational diagnostics/configuration flags and recent inquiries; it is not comprehensive provider health monitoring.

| Privacy branch       | Actual behavior                                                                                                                              | Back/error/review loop                                                                                                                                                     |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public submission    | Save subject name/contact/PNR/type/reason, initially unassigned to an agency                                                                 | Form success does not verify identity or disclose passenger data                                                                                                           |
| Staff submission     | Link own user/agency and type                                                                                                                | Other staff generally see their own requests; owner sees eligible agency and own requests; platform sees all                                                               |
| Review authorization | Super Admin or own-agency owner for assigned request                                                                                         | Public unassigned requests need platform handling before agency ownership is resolved                                                                                      |
| VERIFY               | PENDING only; find booking/subject match or valid staff context, set VERIFIED/agency                                                         | Invalid/mismatched identity rejects verification; correct evidence rather than manually exporting                                                                          |
| Export               | Reviewer and exactly VERIFIED status required; export own scoped subject projection                                                          | Ambiguous passenger identity blocks. Export before COMPLETE: completed requests are no longer accepted by export endpoint                                                  |
| COMPLETE access      | VERIFIED → COMPLETED                                                                                                                         | Retain review/audit evidence; no general reopen endpoint                                                                                                                   |
| COMPLETE erasure     | Requires booking subject, completed trip or cancelled booking, no payment/refund/ledger retention references, exactly one matching passenger | Staff-account erasure is rejected for separate retention approval. Active travel/financial history/ambiguity returns conflict; choose reviewed retention where appropriate |
| RETAIN / REJECT      | Verified retention or allowed pending/verified rejection, with review note                                                                   | Terminal reviewed states are not undone by closing the review screen                                                                                                       |

Successful erasure redacts the matched booking passenger/request fields; it is not a universal deletion of every historical entity. Legal approval of retention remains external to application implementation.

**Sources:** [activity page](../apps/web/src/features/management/ActivityPage.tsx), [platform audit](../apps/web/src/features/platform/PlatformAudit.tsx), [privacy UI](../apps/web/src/features/platform/PlatformPrivacy.tsx), [privacy service](../apps/api/src/services/privacy.service.ts), [platform service status](../apps/web/src/features/platform/AdminServiceStatus.tsx).

## 37. Deactivate, delete, restore and purge

**Entry/access:** entity status edit/deactivation modal, DeleteRecordButton, Deleted visibility/Restore, hourly worker. Exact semantics depend on endpoint.

```mermaid
flowchart TD
  subgraph A["1. Choose action"]
    direction LR
    R["Existing record"] --> C{"Action"}
    C -->|Deactivate| I["Confirm INACTIVE"]
    C -->|Generic delete| P["Dependency preview"]
  end
  subgraph B["2. Delete decision"]
    direction LR
    V{"Dependency block?"} -->|Yes| K["Keep; resolve block"]
    V -->|No| D["Confirm deletion group"]
  end
  subgraph F["3. Retention"]
    direction LR
    Q{"Restore eligible?"} -->|Yes| O["Restore supported rows"]
    Q -->|Expired| S["Purge or retain stub"]
  end
  A -->|Generic delete only| B
  B -->|Confirmed deletion only| F
```

| Path                                  | Effect and condition                                                                                                                                                    | Return/failure                                                                                                    |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| Status deactivate                     | Set INACTIVE with confirmation; preserves records/history                                                                                                               | Decline leaves status unchanged. Deactivation modal label does not mean soft delete                               |
| Generic transport delete              | Server preview counts dependencies, blocks live holds/in-progress/protected route endpoints and applicable confirmed scheduled bookings; confirm revalidates plan/token | Stale/changed plan requires new preview. X/Escape/backdrop cancels unless submitting; server error stays in modal |
| Dedicated trip delete / series delete | Marks CANCELLED + deletion metadata; blocks in-progress target(s), but does not use identical generic dependency checks                                                 | No automatic passenger cancellation, refund, notification cascade or financial settlement is implied              |
| Management delete                     | Agency/branch/user group soft-delete with access/last-owner checks                                                                                                      | Existing operational history retained; own-access/last-owner removal denied                                       |
| Restore                               | Supported resources require `deletedAt`, unexpired `purgeAt`, null `purgedAt`, permission and live required parents                                                     | Restore parent first; restore only the same eligible deletion group, not unrelated prior deletions                |
| Hourly purge                          | Bounded repeated batches; expired documents/notifications/drafts removed; eligible other resources deleted or sanitized/stubbed                                         | Failures log/retry; users/branches/agencies always follow stub updates in current worker                          |
| Customer delete exception             | `deletedAt` tombstone, sometimes materialized from derived passenger profile                                                                                            | No matching restore endpoint/deadline/purge worker; do not promise six-month customer restoration                 |
| Completed draft cleanup               | Physical removal only after a real trip is validated                                                                                                                    | Not the same as restorable user-selected draft deletion                                                           |

A shared confirmation's Cancel/Escape/backdrop returns false, and navigation dismisses pending confirmations. A server operation already completed cannot be reversed by closing its modal; use a supported restore/correction workflow where one exists.

**Sources:** [deactivation modal](../apps/web/src/features/management/DeactivateRecordModal.tsx), [delete button](../apps/web/src/ui/DeleteRecordButton.tsx), [restore button](../apps/web/src/ui/RestoreRecordButton.tsx), [generic deletion service](../apps/api/src/services/transport-deletion.service.ts), [dedicated trip service](../apps/api/src/services/transport.service.ts), [purge](../apps/api/src/services/soft-delete-purge.service.ts), [customer exception](../apps/api/src/services/customer.service.ts).

## 38. Bulk import/export and location helpers

**Entry/access:** Extra/Data management; bulk router owner/platform-role guard, with earlier platform mutation boundary blocking imports. Supported entities: buses, drivers, routes, stops.

```mermaid
flowchart TD
  A["Select entity and agency"] --> T["Download template/export or choose CSV"]
  T --> P["Parse rows and request validation preview"]
  P --> V{"Invalid rows?"}
  V -->|Yes| E["Edit CSV/preview and validate again"]
  E --> P
  V -->|Reviewed| C["Confirm import"]
  C -->|Cancel| P
  C --> S["Process rows individually; report successes/failures"]
  S --> R["Download failed-row errors; inspect saved records"]
```

Preview sends rows with commit false; server checks tenant, referenced branch/route, identifiers and within-file duplicates. Maximum batch is 500 rows. Preview does not reserve unique identifiers or make the later import atomic. If DB state changes, a previously valid row can fail at commit.

Commit reprocesses rows individually, catches failures and retains successful writes; audit reports imported/failed counts. UI clears selected rows/file after the returned result and downloads failure CSV when needed. Correct/retry only failed rows after inspecting saved records; blindly repeating the entire file can produce duplicates/conflicts. Leaving before commit only discards local preview; leaving after partial commit does not roll back successful rows.

Template/export are downloads, with formula-safe escaping. Preview row editing and its Save action update local preview state as implemented, not an existing live bus/route. Location inputs call Next `/api/india-cities`; empty/error search returns to text/location selection and does not create a stop/route by itself.

**Sources:** [bulk UI](../apps/web/src/features/management/BulkDataPage.tsx), [row editor](../apps/web/src/features/management/BulkRowPage.tsx), [bulk service](../apps/api/src/services/bulk-data.service.ts), [bulk router](../apps/api/src/routes/bulk.routes.ts), [location route](../apps/web/app/api/india-cities/route.ts).

## 39. Platform reports, deployment and background recovery

**Entry/access:** Super Admin reports/service-status; operator release scripts; running API workers.

```mermaid
flowchart LR
  A["Reviewed release and staging evidence"] --> B["Backup and compatible migration plan"]
  B --> D["Build, migrate, switch release and reload"]
  D --> H{"Local and public checks pass?"}
  H -->|No| R["Restore compatible app release; DB recovery separate"]
  H -->|Yes| M["Monitor process, DB, delivery and billing work"]
  M --> J["Retry durable jobs and reconcile provider state"]
  J --> M
```

Platform reports load read-only cross-agency summaries using agency/branch/date/timezone/trip-type/section filters, paginate rows and export CSV. Changing agency resets or reloads dependent branch choices as implemented; failures keep reporting UI with an error. Finance/occupancy date bases differ. Export/Back cannot mutate tenant operations.

Deploy scripts use immutable release directories, shared configuration/media, Prisma generation/typecheck/build/migrate, current symlink, PM2 reload and local service checks. Health-check rollback restores application code, not a database migration. Startup checks schema/database before starting hold, billing/delivery and purge timers. No public deployment was performed for this documentation review.

Seat hold cleanup runs each minute; billing/delivery worker each five seconds with independently scheduled reconciliation; soft-delete purge hourly. Jobs surviving restart resume from DB state under leases/retry rules. Failed provider delivery does not necessarily roll back the original booking. Service-status flags only establish configuration/pending diagnostics, not provider receipt or production acceptance.

**Sources:** [platform reports](../apps/web/src/features/platform/PlatformReports.tsx), [reports service](../apps/api/src/services/platform-reports.service.ts), [startup](../apps/api/src/server.ts), [worker](../apps/api/src/services/billing-worker.service.ts), [release script](../deploy/hostinger/deploy-release.sh), [VPS runbook](../VPS_SETUP.md).

## 40. Agency business settings, logo and signature

**Entry/access:** Agency Settings business/branding form. Service requires exact `AGENCY_ADMIN`, an agency and agency-update permission.

```mermaid
flowchart TD
  subgraph A["1. Prepare branding"]
    direction LR
    L["Load agency form"] --> U["Choose logo/signature"]
    U --> V{"Valid image and config?"}
    V -->|No| U
  end
  subgraph B["2. Upload asset"]
    direction LR
    S["Supabase object upload"] --> C{"Public read works?"}
    C -->|No| E["Storage error: retry stage 1"]
    C -->|Yes| R["Return public URL"]
  end
  subgraph D["3. Save business settings"]
    direction LR
    F["Edit form and image URL"] --> P["Save agency record"]
  end
  A --> B
  B -->|Upload succeeded| D

```

Business form reads name/contact/address/GST number/social/website and image URLs. Image upload requires configured Supabase URL/service key/bucket and a valid PNG/JPEG/WebP image no larger than 1 MB. Server stores a generated object path, then verifies public read access. A failed public-read check reports `BUCKET_NOT_PUBLIC`; an uploaded object may already exist at that point.

Successful upload returns a public URL to the form and records an asset audit; it does **not** automatically update Agency.logoUrl/signatureUrl. The UI explicitly asks the owner to Save agency details to retain that URL on the agency. Save validates/normalizes fields, updates supported agency attributes and writes audit. Read-only values such as currency/default fare/brand color are not all editable through this same endpoint.

**Back/cancel/error:** leaving without final Save discards the form URL but does not remove the uploaded object. Upload and agency Save are separate operations. Invalid settings/API errors keep the form, while external storage objects already uploaded remain. These public branding assets differ from VPS bus photos and private DB staff documents; no single storage policy covers all three.

**Sources:** [agency settings UI](../apps/web/src/features/management/SettingsWorkspace.tsx), [asset/settings routes](../apps/api/src/routes/stage4.routes.ts), [upload and save service](../apps/api/src/services/stage4.service.ts).

## Appendix A. Back, Escape and backdrop behavior by overlay

This table records implemented handlers, not an assumed universal modal policy. Browser-native dialogs supply modal focus behavior; div overlays depend on hooks/listeners. Do not infer Escape or outside-click cancellation from the presence of a backdrop alone.

| Overlay/control                         | Back / X / Cancel                                                                  | Escape                                                            | Backdrop / outside                                        | Saved-effect boundary                                                                                 |
| --------------------------------------- | ---------------------------------------------------------------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Registration plan dialog                | X closes plan selection and keeps registration fields                              | `onCancel` closes selection                                       | Background hit-test closes selection                      | No agency exists until registration commits                                                           |
| Shared ConfirmationModal                | Resolve false                                                                      | Resolve false                                                     | Resolve false on dialog background                        | No new action unless caller receives true; navigation also resolves false                             |
| Standard booking dialog                 | Explicit cancel resets flow/releases hold; Change seats asks separate confirmation | Same explicit cancel, guarded during save                         | No explicit backdrop-click dismiss handler                | Holds expire/release; confirmed booking remains                                                       |
| Booking final confirmation              | Cancel returns to review                                                           | Shared confirmation false                                         | Shared confirmation false                                 | Preserves current hold/review, does not create booking                                                |
| Tour booking stages                     | Form Back; Cancel releases places and returns catalog                              | Nested dialog handlers only; no universal tour-page Escape cancel | Per nested dialog, not entire page                        | Earlier hold/API actions are not undone by arbitrary navigation                                       |
| Booking cancellation dialog             | Keep booking/X close before commit; second-stage Back to fee                       | Close unless saving                                               | No explicit background-click close                        | Commit posts cancellation and eligible refund together                                                |
| Booking detail inspector                | X/Close                                                                            | Close                                                             | Dialog background closes                                  | Read-only                                                                                             |
| Trip wizard leave dialog                | Keep editing / Remove everything / Save draft                                      | No universal page Escape guarantee                                | Backdrop closes leave dialog, keeps editing               | Saved inline resources remain; explicit draft action controls TripDraft                               |
| QuickTripResourceModal                  | X/Cancel returns to parent                                                         | Close unless nested stop dialog is active                         | Wrapper backdrop closes                                   | Nested completed resource save remains; not a transaction rollback                                    |
| QuickTripCreateModal                    | X/Cancel returns to customer/parent                                                | No explicit wrapper listener in this component                    | Wrapper backdrop closes                                   | Saved trip remains; unfinished mounted draft can be lost                                              |
| Trip assignment modal                   | Close only when not saving                                                         | `useModalFocus` close callback honors saving                      | Same guarded close callback                               | Server update only on Save                                                                            |
| Stop editor                             | X/Cancel when not busy                                                             | Close when not busy                                               | Close when not busy                                       | Draft-array change or immediate API save depends on parent                                            |
| Stop details                            | Close; Edit opens allowed edit destination                                         | Close                                                             | Close                                                     | Read-only view                                                                                        |
| Bus layout preview                      | X/Close                                                                            | Component Escape handler                                          | Component background close                                | View does not save layout                                                                             |
| AddOperatorModal                        | X/Cancel                                                                           | Component Escape handler                                          | Background handler closes                                 | Completed operator save persists even if parent closes                                                |
| Trip price / itinerary / weekly dialogs | Close/Cancel; Apply where offered updates parent state                             | Native onCancel close                                             | Use their explicit background hit-test handlers           | Preview read-only; applied schedule remains wizard state until trip save                              |
| Booking/trip share overlays             | X/Close                                                                            | Component Escape handler                                          | Only each component's explicit wrapper handler            | Clipboard/download/provider actions already completed remain completed                                |
| DeactivateRecordModal                   | Cancel/X unless submitting                                                         | Close unless submitting                                           | Close unless submitting                                   | Calls parent's status action; UI label is not proof of soft deletion                                  |
| DeleteRecordButton confirmation         | Cancel/X as implemented                                                            | Dialog close path                                                 | Explicit dialog background handler                        | Preview/token then committed service action; restore is separate                                      |
| Commission settlement                   | X/Cancel use guarded close callback                                                | `useModalFocus` invokes same callback                             | Guarded close callback                                    | Disabled while saving; success already posts allocations/ledger                                       |
| BillingGate                             | Explore is preview-conditional; visible X and generic dismiss close UI             | Calls dismiss                                                     | Calls dismiss without checking `canDismiss`               | Closing UI never extends entitlement or bypasses blocked APIs; only preview dismissal starts reminder |
| Razorpay provider modal                 | Provider dismissal rejects authorization promise                                   | Provider-owned behavior                                           | Provider-owned behavior; do not assume app's modal policy | Persisted checkout attempt may remain; reconcile/retry                                                |
| Notification quick inbox                | Close button                                                                       | Explicit Escape closes                                            | Outside handler closes                                    | Read updates may already be persisted before target navigation                                        |

**Sources:** [confirmation](../apps/web/src/ui/ConfirmationModal.tsx), [booking](../apps/web/src/features/booking/BookingWorkspace.tsx), [record dialogs](../apps/web/src/features/booking/BookingRecordPage.tsx), [trip wizard](../apps/web/src/features/transport/TripWizard.tsx), [quick resources](../apps/web/src/features/transport/QuickTripResourceModal.tsx), [quick create](../apps/web/src/features/transport/QuickTripCreateModal.tsx), [assignment](../apps/web/src/features/transport/TripAssignmentModal.tsx), [stop editor](../apps/web/src/features/transport/StopEditorDialog.tsx), [billing gate](../apps/web/src/features/billing/BillingGate.tsx), [provider modal](../apps/web/src/features/billing/api.ts).

## Appendix B. Where no automatic undo or persistence exists

1. Back/Cancel does not undo an inline route/bus/driver/operator that already saved; parent wizard and nested resource calls are not one transaction.
2. Bus photo uploads happen before bus completion; canceling the form is not an uploaded-file cleanup operation.
3. Bus create/update and layout save are separate requests; team account and personal-detail saves can also partially complete.
4. Trip recurrence and bulk import retain successful per-item writes when other items fail.
5. Browser Back is not always form Back: tour booking replaces history; trip/bus wizards have their own step listeners; plain forms often just leave.
6. Trip cancellation/deletion does not itself run booking cancellation/refund logic; ticket cancelled appearance is not proof of a posted refund.
7. Cancellation automatically records eligible refunds but initiates no payout; the remaining-refund endpoint must respect those existing records.
8. Customer tombstones have no general restore/purge path. TripDraft completion physically removes the draft, unlike restorable user-selected draft deletion.
9. Public share/download, queued delivery, provider acceptance, inbox receipt and OS display are distinct completion states.
10. A service/network error after a write may be ambiguous. Inspect persisted history before replaying any action without documented idempotency.

## Appendix C. Review scope and limits

Flows were traced across route/page entry, feature event handlers, client API calls, mounted router/controller and domain service/schema. The accompanying [review report](REVIEW-REPORT.md) maps material corrections to source. Generated inventories in the other documents cover page registrations, endpoint registrations, models and permission codes. They are source snapshots, not exhaustive automated path-coverage proofs.

This guide records observable code behavior and known inconsistencies; it does not invent missing recovery screens, draft support, rollback, provider delivery or stricter authorization than implemented. Browser/production acceptance and external-provider tests remain separate. No application code, credential, database or deployment was changed by this documentation task.
