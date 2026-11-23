# Hostinger PM2 release runbook

Traos uses one public origin, `https://traos.digoltech.com`. Nginx sends `/api/` and `/bus-assets/` to Bun on `127.0.0.1:4105`; `/api/india-cities` and other paths go to Next.js on `127.0.0.1:3105`. PM2 process names remain `travos-api` and `travos-web` for compatibility with existing hosts. Use `deploy/hostinger/traos.nginx.conf.example` as the Nginx starting point and obtain a valid certificate before enabling the HTTPS server block.

## Host layout

Install Bun 1.3.6, Node.js 24, PM2, Git, Nginx, and PostgreSQL client tools. Run the app under a dedicated unprivileged deployment account. Keep only ports 80 and 443 public; bind the app processes to loopback. Use this layout:

```text
/var/www/traos/source           Git checkout containing the reviewed commit
/var/www/traos/releases         Immutable release directories
/var/www/traos/current          Symlink to the active release
/var/www/traos/shared/api.env   Runtime API environment, no migration credential
/var/www/traos/shared/web.env   Web build and runtime environment
/var/www/traos/shared/migration.url  Operator-only direct database URL
/var/www/traos/shared/bus-assets     Persistent uploaded bus images
```

Protect the three shared configuration files (`chmod 600`). The deployment account needs read access; PM2 services should not receive `migration.url`. Set `BUS_UPLOAD_DIR=/var/www/traos/shared/bus-assets` in `api.env`. Avoid running the development seed on production.

In `api.env`, set `NODE_ENV=production`, `PORT=4105`, `WEB_URL` and `CORS_ORIGIN` to `https://traos.digoltech.com`, `DATABASE_URL` to the restricted runtime role with `sslmode=verify-full` and a CA path, `JWT_SECRET`, `ADMIN_MFA_ENCRYPTION_KEY`, the verified ReLoop sender settings, and `CONTACT_EMAIL`. Leave `COOKIE_DOMAIN` unset for the single origin. Add live Razorpay keys and webhook secret only after test-mode acceptance. In `web.env`, set `NEXT_PUBLIC_API_URL=` (empty), `NEXT_PUBLIC_SITE_URL=https://traos.digoltech.com`, `SEO_INDEXABLE=false` until launch sign-off, and `API_INTERNAL_URL=http://127.0.0.1:4105`. Set `NEXT_PUBLIC_PLAUSIBLE_DOMAIN=traos.digoltech.com` after the site and goals are configured. Rebuild after changing any `NEXT_PUBLIC_*` setting.

## Before each release

1. Record the reviewed commit SHA and a verified, restorable external database backup reference. Restore a production-shaped backup into isolated staging and rehearse all pending migrations, checks, core journeys, and rollback there. Migration rollback is not automatic; every production migration must remain compatible with the previous app release.
2. Run CI, including the disposable PostgreSQL tenant tests. Review `docs/security-release-evidence.json`; `bun run security:release-gate` must pass before public paid signup is enabled. Use the runtime role template on the target database and audit that role with `bun run security:supabase-audit --strict`.
3. Check free disk space for a second release and confirm `api.env`, `web.env`, and `migration.url` are current. Keep migration credentials out of `api.env`.

## Deploy and verify

Fetch the reviewed commit into `/var/www/traos/source`. From that checkout run:

```bash
BACKUP_REFERENCE='<backup identifier>' bash deploy.sh '<40-character commit SHA>'
```

The script archives the commit to a new release, links shared configuration, installs locked dependencies, generates Prisma Client, typechecks and builds, deploys migrations, switches `current`, reloads PM2, checks both local services, and reverts the application symlink if its health checks fail. It does not reverse a database migration. Check the public origin after release: homepage, pricing, `/api/health`, signup and login, contact, cookies, and a representative authenticated workflow. Verify Nginx routes `/api/india-cities` to Next.js. Verify process, 5xx, 429, disk, TLS expiry, database connectivity, failed jobs, and backup alerts reach the on-call destination.

To manually revert the application to an earlier compatible release:

```bash
bash deploy/hostinger/rollback.sh /var/www/traos/releases/<previous-release-directory>
```

If the active PM2 process names are still `travos-*`, the new configuration reuses them. Preserve the previous release until the new one has passed a monitored observation period.

Before rollback, review pending `CONTACT_INQUIRY` jobs in the service-status view. An older worker that does not recognize this new kind can consume those jobs without delivering the lead email. Keep the new worker running until those jobs complete, or reconcile the saved inquiries manually after rollback.

## First platform setup

After migrations, create the first owner with `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_PASSWORD`, `SUPER_ADMIN_FIRST_NAME`, and `SUPER_ADMIN_LAST_NAME`, using the operator-only direct URL:

```bash
DIRECT_URL="$(cat /var/www/traos/shared/migration.url)" bun run platform:bootstrap
```

Remove the password from the shell environment afterward. The command refuses a second platform owner. Set and publish the approved live Plus and Pro prices from the platform console, and confirm the Razorpay webhook at `https://traos.digoltech.com/api/webhooks/razorpay` before opening paid registration.
