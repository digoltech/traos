# Security deployment runbook

The application uses one public HTTPS origin: `https://traos.digoltech.com`. Follow [the VPS setup guide](../VPS_SETUP.md) for ordered Ubuntu 24.04 commands and the templates in `deploy/hostinger/`. Nginx routes `/api/` to Express on `127.0.0.1:4000`, except `/api/india-cities`, which belongs to Next.js on `127.0.0.1:3000`. Other paths go to Next.js. The API runs on Bun; Next.js runs on Node.js 24. Bind both processes explicitly to loopback. Set `WEB_URL=https://traos.digoltech.com`, `NEXT_PUBLIC_SITE_URL=https://traos.digoltech.com`, `NEXT_PUBLIC_API_URL=` (empty), and `API_INTERNAL_URL=http://127.0.0.1:4000`. Build Next.js with those public settings, since `NEXT_PUBLIC_*` is compiled into browser assets. Use the HTTP-only template for initial certificate issuance before enabling the final HTTPS site.

If the frontend and API are intentionally hosted on separate subdomains, for example `travos.digoltech.com` and `apitravos.digoltech.com`, set `COOKIE_DOMAIN=.digoltech.com`, `WEB_URL=https://travos.digoltech.com`, and `CORS_ORIGIN=https://travos.digoltech.com` in the API environment. `CORS_ORIGIN` is used for both CORS and cookie-authenticated origin checks. This lets the Next.js server-side middleware receive the session cookie while the browser calls the API subdomain. Keep `NODE_ENV=production`; rebuild/restart the web and API services after changing deployment variables. Prefer the single-origin `/api` setup above when possible.

### PM2 login succeeds but dashboard returns to login

The root `ecosystem.config.js` uses web port **3105** (override with `TRAVOS_WEB_PORT`) and API port **4105**. This differs from the systemd setup above. Dashboard requests validate the cookie by calling `/api/auth/me` from the Next.js process; a successful browser login does not verify that this internal connection works. The PM2 web environment must set `API_INTERNAL_URL=http://127.0.0.1:4105`. Both `proxy.ts` and server-rendered data use this setting. Remove a stale `API_SERVICE_URL` if present: it takes precedence over `API_INTERNAL_URL`.

For the split-subdomain PM2 deployment, use these web build settings:

```dotenv
NEXT_PUBLIC_API_URL=https://apitravos.digoltech.com
NEXT_PUBLIC_SITE_URL=https://travos.digoltech.com
API_INTERNAL_URL=http://127.0.0.1:4105
```

The API environment needs `WEB_URL=https://travos.digoltech.com`, `CORS_ORIGIN=https://travos.digoltech.com`, `COOKIE_DOMAIN=.digoltech.com`, and `NODE_ENV=production`. Both public hosts must actually be under `digoltech.com`; `digoltechj.com` is a different domain and cannot share this cookie. Route the API hostname to port 4105 and the web hostname to port 3105 in Nginx (or match `TRAVOS_WEB_PORT`).

After deploying the updated files and environment, run from the repository root:

```bash
curl -i http://127.0.0.1:4105/api/health/live
bun run build:web
pm2 startOrReload ecosystem.config.js --update-env
pm2 save
pm2 logs travos-web --lines 50
```

If PM2 logs `/usr/bin/bash: run: No such file or directory`, recreate only these two process entries with the updated configuration. This briefly stops the application. The configuration uses `interpreter: "none"` to execute the Bun binary directly, rather than sending `run start` to Bash. From the repository root:

```bash
export TRAVOS_BUN_BIN="$(command -v bun)"
test -x "$TRAVOS_BUN_BIN" || exit 1
pm2 delete travos-web travos-api
pm2 start ecosystem.config.js
pm2 save
pm2 logs --lines 30 --nostream
```

PM2 logs retain historical errors; compare timestamps, uptime, and restart counts before treating old lines as a current failure. Check `pm2 describe travos-api` and `pm2 describe travos-web` for the actual executable, arguments, and working directories.

The health probe should return 200. Clear old cookies for these hosts, then sign in again. In browser DevTools, confirm the dashboard document request includes `traos_session`, and that the API cookie domain is `.digoltech.com`. A missing dashboard cookie indicates a domain issue; a cookie present alongside `Customer session validation could not reach or read the API` in web logs indicates an internal API connection issue. An internal 401/403 indicates the API rejected the session. Never paste session tokens into logs or shared diagnostics.

### Valid internal session still redirects from the dashboard

If the same `traos_session` returns 200 from `http://127.0.0.1:4105/api/auth/me` but the web process on 3105 redirects to `/auth/login`, inspect the guard-to-page handoff. The dashboard page also redirects when it does not receive the `x-traos-auth-user` request header from `proxy.ts`, so this redirect alone does not identify which stage failed.

Deploy the updated source and rebuild the web app; restarting `next start` does not compile changes to `proxy.ts`. From the VPS repository root:

```bash
bun run build:web
AUTH_DEBUG=1 pm2 restart travos-web --update-env
```

Repeat one authenticated dashboard request and inspect `pm2 logs travos-web --lines 100 --nostream`. `[auth-debug] proxy.request` records whether the expected cookie is present, `session.request` records the internal API origin, `session.response` records its status, and `proxy.result` records whether the validated user header was forwarded. `[auth-debug] page.user-header` records whether the rendered page received that header. Session cookies, tokens, response bodies and user identities are never logged. With debugging enabled, responses also include `X-Traos-Auth-Proxy: next` or `redirect`; a missing marker on the direct loopback request suggests an older build or a request not passing through this guard.

Disable diagnostics when done:

```bash
AUTH_DEBUG=0 pm2 restart travos-web --update-env
pm2 save
```

## Release order

1. Take a Supabase backup and restore it into a separate staging project. Test the application there first. Keep the old app deployed until the migration and new app are ready together: the API checks for `Session`, `PrivacyRequest`, and `SecurityEvent` at startup.
2. In Supabase Database settings, download this project's CA certificate. Put it at a root-owned, readable path on the VPS, such as `/etc/traos/supabase-ca.crt`. Set both the runtime and migration URLs to `sslmode=verify-full&sslrootcert=/etc/traos/supabase-ca.crt`; confirm the hostname matches the certificate. Keep migration credentials in an operator-only environment, not in the API service environment. Production API startup rejects a runtime URL without these TLS parameters.
3. Create a database runtime role limited to the objects Prisma needs. Run the migrations with a separate migration role that can create and alter schema objects. Grant runtime `USAGE` on schema `public`, `SELECT, INSERT, UPDATE, DELETE` on the application tables, and sequence `USAGE` only where required. Do not give the runtime role `BYPASSRLS`, `CREATEROLE`, `CREATEDB`, or schema ownership. Test migration and runtime roles on staging. Rotate the current database password after cutover.
4. Apply pending migrations with `bunx --bun prisma migrate deploy --config prisma.config.ts` using the migration URL. The second new migration revokes `anon` and `authenticated` grants on all public tables and sequences. Run `bun run security:supabase-audit` afterward; no application table should show those roles with table privileges. Check new objects too because existing default privileges may have been set by more than one creator role.
5. In the Supabase dashboard, disable the Data API if no other client uses it. Enable SSL enforcement after all clients have moved to TLS; this causes a database restart. Restrict database network access to the VPS egress IP and approved maintenance IPs when feasible. Recheck pooled and direct connection modes after changes.
6. Install the systemd service units as the dedicated `traos` account. Keep secret environment files root-owned with mode 600; systemd reads them before dropping privileges. The CA and non-secret web environment file can be readable. Keep source read-only to services and grant Next.js write access only to its `.next` build directory, restoring ownership after each build. Verify both loopback listeners with `ss -lntp`.
7. Open only ports 80 and 443 publicly in the Hostinger firewall. Restrict SSH to administrator IPs, use key authentication, disable root login and password authentication after confirming a working key session. Enable unattended security updates. Add health, process restart, TLS expiry, disk, database connectivity, and 429/5xx rate alerts. Protect backups and periodically perform a timed restore test.
8. Test from outside the VPS: HTTP redirects to HTTPS; `/api/health` works; API and web ports cannot be reached directly; HSTS and security headers are present; cookie has `Secure`, `HttpOnly`, `SameSite=Lax`; cross-origin writes fail; excessive controlled requests return 429 then recover after their window. Do not send load tests to production.

## Privacy release gate

The `/privacy-policy` page is public even when legal contact details have not been configured. With `PRIVACY_POLICY_APPROVED=true` and `PRIVACY_LEGAL_NAME`, `PRIVACY_POSTAL_ADDRESS`, `PRIVACY_EMAIL`, and `PRIVACY_RETENTION_SUMMARY` supplied, it displays those approved details; otherwise it links to the contact page and uses a general retention description. Have Indian privacy counsel review the notice, the actual processor list and transfer locations, lawful retention periods, grievance contact, and request handling before approving organization-specific details. The public request form remains available for intake and routes cases to Super Admin for manual identity verification. Record the verification method in the review note without copying identity documents into that note. Never send exports from an unverified request.

## Availability boundary

Nginx and in-process API limits protect normal abusive clients and application resources. Keep a single API process: counters reset on restart and are not shared between processes. Redis is not required or configured. Hostinger's VPS firewall does not absorb a large volumetric DDoS. Arrange upstream CDN/WAF protection and a provider escalation path if that availability risk is unacceptable.

## Acceptance evidence to collect in staging

- `bun run typecheck`, `bun run lint`, `bun run test`, `bun run build`, `bun run prisma:validate`.
- Role-by-role, two-agency API tests for reads, writes, CSV/PDF exports, bulk imports, finance, role mutation, and privacy review/export. Include branch and custom roles, inactive users, and revoked sessions.
- `bun run security:supabase-audit` with an SSL connection and no `anon`/`authenticated` table grants. Test a direct Data API read with an anon key fails or confirm Data API disabled in dashboard.
- Restore a production-shaped backup to isolated staging; confirm bookings, passenger records, sessions, and finance reports after migration.

Supabase guidance: [direct connections and CA verification](https://supabase.com/docs/guides/database/connecting-to-postgres), [SSL enforcement](https://supabase.com/docs/guides/platform/ssl-enforcement), [securing the Data API](https://supabase.com/docs/guides/api/securing-your-api). Hostinger guidance: [VPS firewall scope](https://www.hostinger.com/support/8172641-how-to-use-a-managed-vps-firewall-at-hostinger/).

## Current security gate

Use [the current verification report](security-verification-2026-10-19.md) and [route evidence matrix](security-release-evidence.json). `/privacy` redirects to the canonical `/privacy-policy`. `/api/health` checks database readiness; `/api/health/live` checks only the API process. Monitor both and test the alert destination. Nginx must send the Next.js `/api/india-cities` handler to the web listener, as in the updated template, and return 429 when edge request limits fire.

The tenant-constraint migration validates existing relationships and runs in one transaction. Apply it to a restored staging backup first. If validation finds inconsistent ownership, investigate each record; never guess which agency should own it. Verify same-branch bus/driver transfers and booking/trip writes after migration. Composite constraints also prevent moving a referenced bus to another branch behind existing trips.

Provision a restricted runtime role using `deploy/hostinger/runtime-role.sql.example`, configure its login credentials securely, and keep migration credentials separate. Reapply appropriate table/sequence grants when later migrations add objects. Review `supabase-default-privileges.sql.example` with an operator able to alter each creator role reported by the audit; do not assume a schema-level revoke removes global defaults. Rerun `bun run security:supabase-audit --strict` using the actual runtime URL.

Local fixture tests require migrations in a disposable loopback database named `Traos_security`. Provision the restricted role and point `SECURITY_TEST_DATABASE_URL` at it, then run `bun run test:security-db`. The suite writes synthetic fixtures and refuses hosted databases. CI creates a fresh PostgreSQL service and runs these steps automatically. Frontend boundary tests run with `bun run test:security-web`.

Before release, complete every route scenario and external gate in `security-release-evidence.json` with report references. `bun run security:release-gate` intentionally fails while results are pending. An independent tester must receive the route inventory, two-agency accounts and staging URL and supply a written report plus successful retest of critical/high findings. Configure GitHub's protected `staging` environment with the staging URL/CA secrets and require the workflow checks before release.
