# Super-admin access

## Current sign-in

Use `/super-admin/auth/login`. A verified, active super-admin signs in with email and password. The API issues a separate admin session cookie; customer sessions cannot grant super-admin access. Existing stored authenticator credentials are not read during sign-in. The MFA verification, enrollment, replacement, and recovery-code endpoints are unavailable while password-only sign-in is in effect.

Admin sessions use a separate HttpOnly, SameSite=Strict cookie, a signed admin audience and realm, a 15-minute idle expiry, and a four-hour absolute expiry. Session validation checks the current account status and role. For split web and API subdomains, configure `COOKIE_DOMAIN=.digoltech.com` on the API so the web host receives the admin cookie.

The Security settings page requires a fresh password confirmation before changing the password or revoking sessions. Confirmation rotates the current session and is valid for five minutes. Changing the password revokes all sessions. Password recovery uses an emailed reset code and preserves any stored, inactive MFA credential.

## Rate limits

Limits are stored atomically in PostgreSQL and shared across API instances. Password login allows five attempts per account and ten per IP per 15 minutes. Password reauthentication allows ten per account and twenty per IP per 15 minutes. Reset requests allow three per account and five per IP per hour; reset verification and submission allow five per account and ten per IP per 15 minutes. The overall cap is 120 admin authentication requests per IP per 15 minutes. Fixed windows return `Retry-After`.

## Deployment and verification

Deploy the API and web changes together. Super-admin sign-in no longer decrypts `ADMIN_MFA_ENCRYPTION_KEY`; the API still requires this setting in production because customer account security also uses it. Do not delete or rotate stored MFA credentials merely to enable password-only sign-in.

Run `bun run typecheck`, `bun run test:security-web`, and the API tests. The admin database integration suite requires a migrated, disposable local PostgreSQL database named `Traos_security`, supplied through `SECURITY_TEST_DATABASE_URL`. Verify password sign-in, dashboard entry, password confirmation, password change, logout, and session expiry after deployment.
