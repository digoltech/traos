# Subscription exploration

New, unsubscribed Razorpay workspaces have seven days of operational access from the subscription record's existing `createdAt` timestamp. This is shared by the agency owner and team; signing in, retrying checkout, dismissing a reminder, or changing browsers never restarts it. No database migration is needed. Existing unpaid workspaces older than seven days are already outside this window.

During that window, `/api/auth/me` reports `billingAccess: "PREVIEW"` and `billingPreviewEndsAt`. The API permits normal operations within the user's role permissions. The subscription dialog can be closed with its close button, Explore dashboard button, Escape, or the backdrop. A small reminder shows the remaining days. The dialog returns after navigating to another page or successfully saving an important booking, trip, fleet, customer, team, branch, route, or finance action. Reminders never initiate checkout or prevent that successful action.

At the exact server-owned deadline, unpaid access becomes `SETUP_REQUIRED` and operational API requests return 402. An already-open browser tab also switches to the mandatory dialog. There is no dismissal control and Escape/backdrop clicks do not close it. Billing, onboarding, and sign-out remain available. Authorized subscriptions continue through the existing Razorpay verification and reconciliation flow; its existing introductory offer is unchanged. Existing legacy and paid subscription policies are unchanged.

The UI uses the API deadline only for display; the server checks access on every new request. Changing the browser clock or hiding the dialog cannot extend API access.

After deploying source changes, rebuild the web app and restart both `travos-api` and `travos-web` on the VPS. No Nginx change is required.

Validation includes billing policy deadline tests, role-level API access tests, billing lifecycle tests, frontend guard tests, and browser checks for close/reopen, navigation, expiry, subscribed accounts, and responsive layout.
