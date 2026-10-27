# Subscription billing setup

New self-service agency accounts choose a plan, create an account, verify email,
complete business onboarding, and then review and authorize a Razorpay
subscription before accessing operational APIs. Existing accounts
keep their legacy access until their owner explicitly enrolls in Razorpay.

## Configure Razorpay

Set these **API server** environment variables, then restart the API:

```dotenv
RAZORPAY_KEY_ID=rzp_test_your_key
RAZORPAY_KEY_SECRET=your_api_secret
RAZORPAY_WEBHOOK_SECRET=your_webhook_secret
```

Use matching test credentials first. Enable Subscriptions for your Razorpay
account before using live credentials. Only the public key ID is returned to
Checkout; secrets remain on the API server. Missing configuration disables
checkout without preventing signup, business setup, or existing-account sign-in.

Configure an HTTPS webhook in Razorpay pointing to:

```text
https://traos.digoltech.com/api/webhooks/razorpay
```

Subscribe to subscription lifecycle events (authenticated, activated, charged,
pending, halted, cancelled, completed, updated, paused and resumed), payment
failure, and invoice payment events. Set the webhook secret above. The endpoint
verifies the raw request signature, persists events, and acknowledges delivery;
the worker fetches current provider state rather than trusting event ordering.

Email uses the existing `RELOOP_API_KEY` and verified `MAIL_FROM` configuration.
Registration, billing notices, and receipts are queued with persistent retries.
Keep the API running continuously: its worker runs every 30 seconds, schedules
hourly reconciliation (every minute for pending checkouts/changes), and processes
renewal reminders. Multiple instances claim jobs using database leases.

## Database and plans

For a fresh deployment, apply the repository migrations and generate the client:

```powershell
bunx --bun prisma migrate deploy --config prisma.config.ts
bunx --bun prisma generate --config prisma.config.ts
```

The billing migration creates hidden Plus, Pro, and Premium drafts without prices.
All subscriptions that predate the migration retain `LEGACY` billing. During this
implementation, only `20261016000000_razorpay_billing` was applied to the connected
database and recorded as applied; the previously pending whole-tours migration
was left untouched. Review outstanding migrations before deployment.

Open **Platform → Billing → Plans and prices**:

1. Edit each plan's description and display order.
2. Enter the final monthly and/or yearly prices in INR and publish the prices.
   Publication creates matching Razorpay plans and immutable price versions.
3. Publish the plan to make it visible at `/pricing`.

An option can only be purchased after both its plan and its price are published.
Before Razorpay is configured, the public catalog offers the advertised Plus and
Pro plans for registration. These are signup selections, not provider prices;
they do not authorize access or start a trial. Owners can finish account and
business setup while payment configuration is pending.
All current app features are included in each tier. New plans can be added from
the same screen. Existing subscribers retain their agreed price when you publish
a new version. Test and live price mappings are separate: after switching API
credentials, publish live prices before accepting live subscriptions.

## Customer behavior

- `/pricing` offers monthly/yearly selection and preserves it in registration.
- Public signup links open registration. Registration without a valid selection
  opens an accessible plan dialog using the same cards as pricing. Changing plans
  preserves entered registration details. Sign-in resumes verification, business
  setup, or billing as needed.
- Verified owners can complete their initial business setup before authorization;
  operational APIs remain restricted. Final review requires agreement to the
  renewal amount, interval, trial deadline, and cancellation terms before Checkout.
- Use matching test credentials and test-published prices for the signup test
  journey. Checkout identifies test mode; production credentials are not replaced
  or exposed by the signup UI.
- `/billing` is available even when workspace access is restricted. Only owners
  can authorize, change, or cancel billing; staff are directed to their owner.
- A new agency's persisted first checkout timestamp sets a calendar-month trial
  deadline, clamped at month-end. Checkout retries reuse that deadline. Only
  confirmed mandate authorization grants trial access; no upfront subscription
  fee is added. Razorpay may require a separate authorization transaction.
- Billing begins at the displayed trial deadline. Yearly plans charge the full
  configured annual amount. Returning/legacy agencies do not receive a new trial.
- Cancellation ends the Razorpay mandate immediately while the app preserves
  access until the trial/paid-through date. It does not refund previous payments.
- Changes use a replacement mandate scheduled for the next renewal. The current
  mandate is canceled only after replacement authorization; its remaining local
  access is retained. If an authorized scheduled change is canceled, the original
  mandate cannot be reactivated: the owner must authorize another subscription
  to continue beyond the displayed access end date.
- An unpaid renewal receives three days from its due date. Reconciliation does
  not extend this deadline. Confirmed recurring invoices restore paid access;
  authorization invoices do not count as subscription payments.
- These are subscription payment records, not statutory GST invoices. INR prices
  are final charge amounts; separate tax computation is not implemented.

## Verification

```powershell
bun run test
bun run typecheck
bun run lint
bun run build
```

The API test command runs policy tests and an isolated, stateful Razorpay fixture
suite, covering retries, authorization, invoice replay, scheduled changes, access
control, webhook signatures, legacy enrollment, and manual payment bypasses.

Before enabling live checkout, complete actual Razorpay test-mode monthly and
yearly mandate authorization, trial cancellation, renewal success/failure and
webhook redelivery. This requires your credentials and a reachable webhook;
automated fixture tests do not substitute for bank/provider sandbox testing.

Check failed jobs with a restricted database/admin connection:

```sql
SELECT "kind", "attempts", "runAt", "lastError"
FROM "BillingJob"
WHERE "completedAt" IS NULL AND "lastError" IS NOT NULL
ORDER BY "runAt";
```

Do not log stored webhook payloads, verification links, API secrets, or customer
payment details. A checkout creation timeout is recovered using the persisted
attempt ID in Razorpay subscription notes before another mandate can be created.

Provider references: [subscription creation](https://razorpay.com/docs/api/payments/subscriptions/create-subscription/),
[Checkout integration](https://razorpay.com/docs/payments/subscriptions/integration-guide/),
[cancellation](https://razorpay.com/docs/api/payments/subscriptions/cancel-subscription/),
[subscription invoices](https://razorpay.com/docs/api/payments/subscriptions/fetch-invoices/).
