# Browser, email, and inbox notifications

Open **Settings → Notifications** (`/dashboard/settings?tab=notifications`).
Users can independently control the email, browser, and in-app masters. Turning a
master off retains the category selections for when it is enabled again.

Email/browser categories cover booking confirmations, cancellation reviews and
results, trials, and scheduled subscription changes. Owners additionally control
browser alerts for payment and billing status. Category visibility and delivery
follow the user's current role, permissions, agency, and branch. Employees do not
receive manager review requests. Custom manager roles need `finance:cancel`.

Verification, password recovery, invitations, receipts, failed payments, and
subscription cancellation confirmations remain enabled. Passenger ticket and
cancellation emails are transactional and do not follow staff email preferences.
Existing SMS/WhatsApp settings are retained; this release adds no new providers.

## Enable browser push

Generate VAPID keys locally using the installed dependency:

```powershell
bun --cwd apps/api x web-push generate-vapid-keys
```

Set these on the API server, then restart it. Keep the private key private:

```dotenv
WEB_PUSH_PUBLIC_KEY=your_generated_public_key
WEB_PUSH_PRIVATE_KEY=your_generated_private_key
WEB_PUSH_CONTACT=mailto:your-real-support-address@example.com
```

Use HTTPS in production. Localhost is a secure-context exception for development.
No Firebase account or separate push hosting service is required. The server
uses the browser's HTTPS push endpoint with VAPID authentication. Supported
endpoints are restricted to browser-vendor push services; arbitrary endpoints
cannot be registered.

In Settings, click **Enable this device**, grant browser permission, save any
other preference changes, and use **Send test notification**. Permission is never
requested on page load. If permission was blocked, change Notifications in the
browser's site settings and return to Settings. Unsupported browsers or missing
server keys show an unavailable state without blocking email or the inbox.

Each device registration belongs to the signed-in user and session. Logout
removes server registrations, and delivery checks current session expiry and
revocation. After the same user signs in again, a previously enabled device
re-registers silently if browser permission remains granted. Disabling one
device preserves preferences and other device registrations. Dismissing the
login prompt stops it from recurring on that browser; setup remains available
in Notification settings.

Background alerts use a notification-only root service worker; it does not cache
private pages or API responses. Notification text contains no booking, passenger,
or financial details. Clicking an alert opens the authenticated application.
Closed-tab delivery depends on browser background execution, connectivity, and
OS notification settings; a fully closed browser may not receive alerts.

## Persistence and delivery

Apply migrations and regenerate Prisma Client before starting the updated API.
The notification migration is additive and preserves historical notifications,
existing preferences, and previously queued billing/registration jobs. Only
`20261016010000_notification_delivery` was applied during this change; the older
unrelated whole-tours migration remains untouched.

Booking and cancellation transactions persist a notification event in the
existing durable job table. The worker resolves recipients, records inbox items,
and queues email/device deliveries with stable deduplication keys. Billing
messages use the same pipeline, preserving existing queue keys. Reloop SDK sends do not support provider idempotency; ambiguous failures may cause duplicates when retried. The 15-second local deadline does not cancel an in-flight send.

Keep the API worker running continuously. It wakes every five seconds. Delivery
failures retry with backoff, stopping after eight provider attempts; expired
push endpoints (`404`/`410`) are removed immediately. Provider acceptance means
the provider accepted the request, not that an email reached the inbox or the
OS displayed the alert. Read/deleted inbox state is separate from delivery state.
Development email logging without a provider is recorded as `SIMULATED`.

The bell and inbox refresh periodically and synchronize read/delete changes
across tabs. Notification settings remain accessible when billing restricts the
workspace; operational APIs remain restricted.

Inspect failed deliveries through a restricted database connection:

```sql
SELECT "channel", "status", "attempts", "lastError", "createdAt"
FROM "NotificationDelivery"
WHERE "status" IN ('FAILED', 'EXPIRED')
ORDER BY "createdAt" DESC;
```

Do not log push encryption keys, endpoints, email bodies, or provider error
payloads. Use the existing Reloop key and verified sender for real email delivery.

## Verification

```powershell
bun run test
bun run typecheck
bun run lint
bun run build
```

The tests cover channel/category combinations, required emails, tenant and branch
boundaries, deduplication, worker retries/restarts, session revocation, expired
devices, passenger-email independence, and registration endpoint validation.

Before production rollout, verify Chrome and Edge on HTTPS: explicit permission,
test push, closed-tab delivery, OS/browser blocked states, multiple devices,
logout/account switching, notification clicks, and an actual email to an approved
test recipient. Local fixture tests do not confirm external provider delivery.
