# Super-admin access and recovery

## Entry points

Use /super-admin/auth/login. Existing /platform/_, /superadmin/_ and /dashboard/superadmin/* links redirect to /super-admin/dashboard/*. Customer login never issues an admin session. Admin accounts are provisioned only through the existing platform:bootstrap command.

On first sign-in, verify the password, scan the authenticator QR code, verify a six-digit code, and save the ten recovery codes. Enrollment challenges last five minutes and cannot open a dashboard or an operational API. Refreshing an enrollment screen requires restarting sign-in; setup secrets are never saved in browser storage.

## Deployment

1. Back up the database using the existing operator backup procedure. Validate pending migrations in staging, including any previously pending tenant constraints.
2. Set ADMIN_MFA_ENCRYPTION_KEY in the API service secret environment to 32 cryptographically random bytes encoded as 64 hex characters. Generate it through a secret manager; do not paste it into tickets, logs, browser environment variables or source control. Retain a protected backup: changing it makes existing authenticators unreadable.
3. Run bun run prisma:generate and bunx --bun prisma migrate deploy --config prisma.config.ts with the migration connection. Grant the restricted API runtime role SELECT/INSERT/UPDATE/DELETE on the new AdminCredential, AdminChallenge, AdminRateLimit and AdminAuthEvent tables, following deploy/hostinger/runtime-role.sql.example. Public Supabase API roles must have no access to these tables.
4. Restart the API and web services together. Production refuses startup without the encryption key. The migration revokes only existing super-admin sessions and outstanding admin reset/email-change tokens. Existing customer sessions remain valid.
5. Verify login, first enrollment, sign out, session expiry and service status. Admin cookies require HTTPS in production. Ensure the API is reachable only through the configured trusted proxy; do not expose its port directly to untrusted networks or trust arbitrary forwarded headers.

## Operational behavior

Admin sessions use a separate HttpOnly, SameSite=Strict cookie, a signed admin audience/realm, server-side MFA state, 15-minute idle expiry, and four-hour absolute expiry. Sessions are checked against current account status and role. Password resets/changes and authenticator replacement revoke all sessions; reauthentication rotates the current session. Challenges are bound to the password hash verified at initiation; completing MFA and issuing its session share a transaction and the same user lock as password changes.

Security changes require password and a fresh authenticator code within the previous five minutes. Logging in with a recovery code does not satisfy this requirement. A used authenticator code cannot be reused during its time step. Recovery codes are single-use, shown once and stored as hashes; generating a new set invalidates the old set and pending challenges.

Rate limits are stored atomically in PostgreSQL, shared across API instances, and fail closed when the database is unavailable. Password login: five/account and ten/IP per 15 minutes. MFA: five/challenge and ten/account per 15 minutes. Reset requests: three/account and five/IP per hour; reset verification/submission: five/account and ten/IP per 15 minutes. An overall cap of 60 admin auth requests/IP/15 minutes also applies. Fixed windows return Retry-After; there is no permanent account lockout. Existing worker housekeeping removes expired counters and old challenges.

Admin password recovery requires configured email delivery, including in development; reset codes are never logged. Recovery changes the password only and never removes MFA. Security events include successes, failures, throttling, recovery and revocation, with hashed request identifiers and no credential values. Service status separates configuration readiness from live database connectivity, and never returns job payloads or raw provider errors.

## Lost authenticator and recovery codes

There is no public MFA-disable or email-only MFA-reset endpoint. An authorized infrastructure operator must verify account ownership out of band, review the incident and audit history, then run:

    bun scripts/reset-admin-mfa.ts <verified-admin-email> --ownership-verified

Use protected migration credentials. This command revokes sessions, pending challenges, reset codes and the authenticator; records OPERATOR_MFA_RESET; and preserves the account password. The owner must sign in with the password and enroll a new authenticator. If the password is also lost, use the normal admin email password recovery separately. Do not rerun bootstrap to create a second administrator or update MFA tables manually.

## Verification

Run the migration chain on a disposable local PostgreSQL database named travelos_security. Set SECURITY_TEST_DATABASE_URL explicitly to that local database; the suites reject hosted databases. Run bun run test:admin-security and bun run test:security-db separately, using the restricted runtime role for the tenant suite. Run bun run test:security-web, bun run test, bun run typecheck, bun run lint, bun run styles:check, and bun run build.

Admin pages and aliases are private/no-store with noindex metadata/headers; robots rules exclude both canonical and legacy namespaces. Sitemap and public discovery remain explicit allowlists. Robots directives are advisory; authorization is the actual protection.

## Verified on 2026-10-24

All 24 migrations applied locally and to the configured application database. The previously pending tenant constraints passed data checks before deployment. Fifteen admin-security integration tests, fourteen PostgreSQL tenant tests with restricted runtime credentials, seventeen frontend guard tests, and the existing 153 API/billing/route tests passed. Browser checks covered password sign-in, authenticator enrollment, recovery-code confirmation, dashboard entry, desktop sidebar collapse, 390px mobile settings/navigation, service status, logout and recovery-screen navigation. Type checks, lint, CSS coverage, route inventory, schema validation and the isolated production build passed. Operator MFA recovery was exercised only against the disposable local database.
