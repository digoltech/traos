# Security deployment and release gates

Use the [Hostinger PM2 release runbook](../VPS_SETUP.md) for the single-origin production configuration and recovery commands. The public hostname is `https://traos.digoltech.com`; the API and web processes are bound to loopback ports 4105 and 3105. Keep the database migration URL in the operator-only `migration.url`, separate from the restricted runtime role in `api.env`.

## Required staging evidence

- Restore a production-shaped backup into isolated staging. Run pending migrations and verify bookings, passenger records, sessions, subscription records, and finance reports.
- Provision the restricted runtime role using `deploy/hostinger/runtime-role.sql.example`. Check every creator role's default privileges; an `ALTER DEFAULT PRIVILEGES` run for one role does not cover objects created by other roles. Disable the Supabase Data API if unused, and verify `anon` and `authenticated` have no public table or sequence access. Run the strict audit with the actual runtime URL and CA-verified TLS.
- Run the disposable PostgreSQL tenant tests in CI and complete the [route evidence matrix](security-release-evidence.json) against staging. A `pass` entry needs a report reference; use `not_applicable` only for a route scenario with an explanation. Every external gate must pass. Run `bun run security:release-gate` and retain its result with the release record.
- Obtain an independent penetration test and a written retest of critical and high findings. Verify authorization, cross-agency and cross-branch access, session revocation, rate limits, exports, webhooks, and privacy requests.
- Exercise actual Razorpay test-mode monthly and yearly authorization, renewal success and failure, cancellation, and webhook redelivery. Verify account and contact email delivery, mobile and desktop journeys, backup restore, rollback, controlled load, alerts, and dependency review.

## Production boundary

Configure Nginx HTTPS, HSTS, and loopback-only listeners; expose only ports 80 and 443. Set `WEB_URL` and `CORS_ORIGIN` to the canonical origin, leave `COOKIE_DOMAIN` unset, and keep `NEXT_PUBLIC_API_URL` empty. Use a persistent upload directory outside release folders. Run one API worker process while the in-memory rate limiter is used; its counters are not shared across processes. Monitor failed `BillingJob` records, including contact inquiries, and alert on unresolved failures.

Do not set `SEO_INDEXABLE=true` or open paid registration until the legal, business, security, and operational gates in the [launch readiness report](launch-readiness.md) are signed off. The privacy notice displays approved organization details only when `PRIVACY_POLICY_APPROVED=true` and all required legal fields are configured. Counsel must review the notice, processor locations, retention schedule, request handling, and terms before that switch.
