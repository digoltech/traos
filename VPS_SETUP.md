# Traos: Hostinger VPS setup

Deploy to **https://traos.digoltech.com**, with the API at **https://traos.digoltech.com/api**. This guide targets a clean **Ubuntu 24.04 LTS VPS without a hosting panel**, using Nginx, systemd, Node.js 24 for Next.js, Bun 1.3.6 for the API/tooling, and the existing Supabase database and storage. No Docker or PM2 is needed.

Run Linux commands in Bash over SSH as a non-root administrator with `sudo`. Replace every `REPLACE_*` value before use. You need the VPS IP, repository URL and tested release commit, certificate contact email, Supabase administrator access/CA certificate, and verified Reloop sender credentials. Do not copy development `.env` files to production.

## 1. DNS and access

In the DNS zone for `digoltech.com`, create an **A record named `traos` pointing to the VPS IPv4 address**. Remove any conflicting A/AAAA records. The API uses the same record; do not create an API subdomain. Leave AAAA absent unless IPv6 is configured on the VPS and Nginx also has IPv6 listeners.

Check DNS from your computer:

```bash
nslookup traos.digoltech.com
```

In Hostinger's VPS firewall, allow TCP **80 and 443**, and your actual SSH port from your administrator IP. Do not expose ports 3000, 4000, or 5432. Keep a working SSH session open while configuring Ubuntu's firewall; allow the SSH port before enabling it:

```bash
sudo apt-get update
sudo apt-get install -y ufw
sudo ufw allow OpenSSH # replace with your actual SSH port if changed
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw enable
sudo ufw status verbose
```

Use SSH keys. Confirm a second key-authenticated session works before disabling password/root SSH access. Inspect existing services with `sudo ss -lntp`; this guide assumes ports 80/443 are available for Nginx. Do not overwrite another application's virtual host.

## 2. Install runtimes and create directories

```bash
sudo apt-get update
sudo apt-get upgrade -y
sudo apt-get install -y ca-certificates curl gnupg git unzip openssl nginx certbot postgresql-client build-essential unattended-upgrades

# NodeSource's Node.js 24 repository; Next.js runs on Node at runtime.
curl -fsSL https://deb.nodesource.com/setup_24.x -o /tmp/traos-node-setup.sh
sudo bash /tmp/traos-node-setup.sh
sudo apt-get install -y nodejs

# Install the repository's pinned Bun version, then copy it outside /home.
curl -fsSL https://bun.sh/install -o /tmp/traos-bun-install.sh
bash /tmp/traos-bun-install.sh bun-v1.3.6
sudo install -o root -g root -m 755 "$HOME/.bun/bin/bun" /usr/local/bin/bun
sudo ln -sfn /usr/local/bin/bun /usr/local/bin/bunx
/usr/bin/node --version # v24.x
/usr/local/bin/bun --version # 1.3.6

id traos >/dev/null 2>&1 || sudo useradd --system --user-group --home-dir /nonexistent --shell /usr/sbin/nologin traos
sudo install -d -o "$USER" -g traos -m 2750 /srv/traos
sudo install -d -o root -g root -m 755 /etc/traos /var/www/letsencrypt
sudo install -d -o root -g root -m 700 /var/backups/traos
sudo dpkg-reconfigure -plow unattended-upgrades
```

The SSH administrator owns the source tree; the `traos` service account only reads it. Only Next.js's generated `.next` directory will be writable by that service. `/etc/traos/web.env` contains public configuration and is readable for builds; secret files are root-only and systemd reads them before dropping privileges.

## 3. Transfer the tested source

Commit the desired application changes to your repository first, including currently uncommitted work you want deployed. Use a read-only repository deploy key or your administrator's Git access; never embed an access token in the clone URL.

```bash
git clone REPLACE_REPOSITORY_URL /srv/traos
cd /srv/traos
git checkout --detach REPLACE_TESTED_RELEASE_COMMIT
sudo chgrp -R traos /srv/traos
sudo chmod -R g+rX,g-w,o-rwx /srv/traos
bun install --frozen-lockfile
```

Alternatively, upload your reviewed source using SFTP/rsync, excluding **all** `node_modules`, `.next`, `dist`, `.env`/`.env.*` (except `.env.example`), `*.log`, `*.tsbuildinfo`, `.playwright-cli`, and `dogfood-output` directories/files at every depth. Keep `bun.lock`, all workspace packages, Prisma schema/migrations, and scripts. Build on Linux; Windows dependencies/builds cannot be reused. Never run `bun install --production` before building because the compiler and Prisma CLI are development dependencies.

## 4. Configure production environments

```bash
cd /srv/traos
sudo install -o root -g root -m 600 deploy/hostinger/api.env.example /etc/traos/api.env
sudo install -o root -g root -m 600 deploy/hostinger/migrate.env.example /etc/traos/migrate.env
sudo install -o root -g root -m 644 deploy/hostinger/web.env.example /etc/traos/web.env
sudoedit /etc/traos/api.env /etc/traos/migrate.env /etc/traos/web.env
```

Keep assignments compatible with Bash, Bun dotenv, and systemd: `KEY="value"`, no `export`, no spaces around `=`, and no trailing inline comments. For generated secrets, use hex strings so shell quoting is straightforward. Generate **two separate values** with `openssl rand -hex 32`, placing one in `JWT_SECRET` and one in `ADMIN_MFA_ENCRYPTION_KEY`. Keep the MFA key stable and backed up: changing it prevents decryption of existing admin MFA secrets.

- **API:** `NODE_ENV=production`, `WEB_URL=https://traos.digoltech.com`, port 4000, restricted `DATABASE_URL`, JWT and MFA keys, a real `RELOOP_API_KEY`, verified `MAIL_FROM` and `AUTH_MAIL_FROM`, and a monitored `CONTACT_EMAIL`. Sender defaults use `mail.digoltech.com`; verify that domain with Reloop or replace both senders. Do not use example SMS/WhatsApp endpoints without matching tokens.
- **Web:** `NEXT_PUBLIC_SITE_URL=https://traos.digoltech.com`, **`NEXT_PUBLIC_API_URL=""`**, `API_INTERNAL_URL=http://127.0.0.1:4000`. Browser requests already include `/api`; setting the public variable to an origin ending in `/api` produces incorrect `/api/api/...` URLs. Keep secrets out of this file. Leave `API_SERVICE_URL` and `NEXT_DIST_DIR` unset.
- **Migrations:** only the privileged `DIRECT_URL`. Do not include this file or credential in either service. Prisma configuration reads `DIRECT_URL`, whereas the running API reads `DATABASE_URL`.

Download the **project's CA certificate** from Supabase Database settings, upload it to the VPS administrator's home directory as `supabase-ca.crt`, and install it:

```bash
sudo install -o root -g root -m 644 "$HOME/supabase-ca.crt" /etc/traos/supabase-ca.crt
```

Both database URLs must use `sslmode=verify-full&sslrootcert=/etc/traos/supabase-ca.crt`. Do not disable verification. Percent-encode special characters in URL passwords. For `DATABASE_URL`, choose Supabase's **Session pooler on port 5432**, with the custom runtime-role username in the provider's required format (commonly `traos_runtime.PROJECT_REF`). For migrations use an administrator's direct URL where reachable, or the Session pooler if the direct hostname requires unavailable IPv6. Do not use transaction pooling for migrations.

For agency logo/signature uploads, uncomment all Supabase storage settings in **api.env**, configure the intended public bucket, and keep the service-role key server-only. User documents themselves are stored in PostgreSQL. See [notification setup](docs/notifications.md) for optional VAPID keys and [billing setup](docs/razorpay-billing.md) for Razorpay.

The privacy notice remains unavailable until the existing legal approval requirements and all privacy fields are completed. Rebuild after changing public/SEO/privacy settings. Use `SEO_INDEXABLE=false` on staging.

## 5. Back up, rehearse, migrate, and provision the database login

Take a Supabase backup and **restore/test it in an isolated staging project first**. Review pending migrations there, including data validation and Supabase privilege changes. Never point fixture/demo/seed tests at production. Keep existing production data; do not run `migrate dev`, `migrate reset`, `db push`, `prisma:seed`, or `prisma:seed:demo` during deployment.

Run the same release checks against staging before production. The existing [security runbook](docs/security-deployment.md) and `bun run security:release-gate` still apply; do not mark missing staging, legal, external-test, or restore evidence as passed just because the build succeeds.

The following commands run from the reviewed source as an operator. `sudo bash` loads the root-only migration environment in a separate process; these credentials are never installed in the API service. Database tools must be at least as new as the server for logical dumps; use Supabase's backup tooling if Ubuntu's installed `pg_dump` is older.

```bash
cd /srv/traos
# Generation/validation only need a syntactically valid URL, not credentials.
# Run as the source owner so generated dependencies remain maintainable.
DIRECT_URL=postgresql://unused:unused@127.0.0.1:5432/unused bun run prisma:generate
DIRECT_URL=postgresql://unused:unused@127.0.0.1:5432/unused bun run prisma:validate

# Review status: pending migrations may intentionally return a nonzero status.
sudo bash -eu -c 'set -a; . /etc/traos/migrate.env; set +a; cd /srv/traos; /usr/local/bin/bunx --bun prisma migrate status --config prisma.config.ts'

# Apply only after backup and staging validation.
sudo bash -eu -c 'set -a; . /etc/traos/migrate.env; set +a; cd /srv/traos; /usr/local/bin/bunx --bun prisma migrate deploy --config prisma.config.ts; psql "$DIRECT_URL" -v ON_ERROR_STOP=1 -f deploy/hostinger/runtime-role.sql.example'

# Open psql with migration credentials; set the new role's password interactively.
sudo bash -eu -c 'set -a; . /etc/traos/migrate.env; set +a; exec psql "$DIRECT_URL" -v ON_ERROR_STOP=1'
```

Inside psql, on initial setup only:

```text
ALTER ROLE traos_runtime LOGIN;
\password traos_runtime
\q
```

Use the same password, URL-encoded, in `/etc/traos/api.env`. Do not grant this role `BYPASSRLS`, schema ownership, privileged memberships, or access to `_prisma_migrations`. The role script can be rerun after later migrations to grant access to new application tables/sequences without changing its password. Existing differently named roles are not automatically renamed or removed.

```bash
# Read-only audit using actual restricted runtime credentials.
sudo bash -eu -c 'set -a; . /etc/traos/api.env; set +a; cd /srv/traos; /usr/local/bin/bun run security:supabase-audit --strict'
```

Investigate audit failures before release. Review default privileges with `deploy/hostinger/supabase-default-privileges.sql.example`; do not blindly apply provider-role changes. Disable Supabase Data API only if no other consumer needs it; Supabase Storage is configured separately. Limit database network access to approved VPS/operator addresses where supported.

## 6. Build and create the platform owner

```bash
cd /srv/traos
# Full quality checks should already pass on the tested release/CI.
bun run typecheck
bun run lint
bun run test:security-web

# Load web.env in this subshell for build-time NEXT_PUBLIC_* substitution.
(
  set -a
  . /etc/traos/web.env
  set +a
  bun run build
)

# Preserve read access for services, allow only generated web output to be written.
sudo chgrp -R traos /srv/traos
sudo chmod -R g+rX,g-w,o-rwx /srv/traos
sudo chown -R traos:traos /srv/traos/apps/web/.next
```

Create the first owner once, using the existing bootstrap script. This prompts for the password instead of putting it in shell history. Use at least 12 characters with upper/lowercase letters, a number, and a symbol. The script preserves an existing matching owner and refuses to create a second owner.

```bash
sudo bash -eu <<'BOOTSTRAP'
set -a
. /etc/traos/api.env
set +a
read -r -p 'Platform owner email: ' SUPER_ADMIN_EMAIL < /dev/tty
read -r -s -p 'Platform owner password: ' SUPER_ADMIN_PASSWORD < /dev/tty
printf '\n' > /dev/tty
export SUPER_ADMIN_EMAIL SUPER_ADMIN_PASSWORD
export SUPER_ADMIN_FIRST_NAME=Platform SUPER_ADMIN_LAST_NAME=Owner
cd /srv/traos
/usr/local/bin/bun run platform:bootstrap
BOOTSTRAP
```

## 7. Install services and enable HTTPS

```bash
cd /srv/traos
sudo install -m 644 deploy/hostinger/traos-api.service.example /etc/systemd/system/traos-api.service
sudo install -m 644 deploy/hostinger/traos-web.service.example /etc/systemd/system/traos-web.service
sudo systemd-analyze verify /etc/systemd/system/traos-api.service /etc/systemd/system/traos-web.service
sudo systemctl daemon-reload
sudo systemctl enable --now traos-api traos-web nginx
sudo systemctl status traos-api traos-web --no-pager
curl --fail http://127.0.0.1:4000/api/health
curl --fail http://127.0.0.1:3000/ -o /dev/null
sudo ss -lntp # 3000 and 4000 must show 127.0.0.1, not 0.0.0.0 or [::]

# First enable an HTTP-only site, before certificates exist.
sudo install -m 644 deploy/hostinger/nginx-http.conf.example /etc/nginx/sites-available/traos
sudo ln -sfn /etc/nginx/sites-available/traos /etc/nginx/sites-enabled/traos
sudo nginx -t
sudo systemctl reload nginx

# DNS and inbound port 80 must already work. Substitute a real contact email.
sudo certbot certonly --webroot -w /var/www/letsencrypt --cert-name traos.digoltech.com -d traos.digoltech.com --email REPLACE_CERTIFICATE_EMAIL --agree-tos --non-interactive

# Now enable the final HTTPS site, including HTTP challenge access for renewal.
sudo install -m 644 deploy/hostinger/nginx.conf.example /etc/nginx/sites-available/traos
sudo nginx -t
sudo systemctl reload nginx

# Reload Nginx after successful renewal so it reads the new certificate.
printf '#!/bin/sh\n/usr/sbin/nginx -t && /usr/bin/systemctl reload nginx\n' | sudo tee /etc/letsencrypt/renewal-hooks/deploy/traos-nginx >/dev/null
sudo chmod 755 /etc/letsencrypt/renewal-hooks/deploy/traos-nginx
sudo systemctl enable --now certbot.timer
sudo certbot renew --dry-run --run-deploy-hooks
sudo systemctl list-timers certbot.timer
```

The default Nginx site can remain unless it conflicts with another configuration; domain matching selects the Traos site. Install the final config only once: its rate-limit zones belong to the Nginx `http` context, not inside another `server` block. If adding AAAA later, add `listen [::]:80;` / `listen [::]:443 ssl http2;` alongside the existing listeners in the appropriate blocks and verify IPv6 reachability before publishing DNS.

## 8. Verify the live service

From a machine outside the VPS:

```bash
curl -I http://traos.digoltech.com/ # redirect to HTTPS
curl -I https://traos.digoltech.com/ # valid certificate and security headers
curl --fail https://traos.digoltech.com/api/health # database readiness
curl --fail https://traos.digoltech.com/api/health/live # process liveness
curl --fail 'https://traos.digoltech.com/api/india-cities?q=Mumbai'
curl --fail https://traos.digoltech.com/robots.txt
curl --fail https://traos.digoltech.com/sitemap.xml
```

- Ports `VPS_IP:3000` and `VPS_IP:4000` must be unreachable externally. Do not treat localhost tests as firewall evidence.
- Verify registration, email verification links, contact email delivery, login/logout, and one authenticated dashboard page that fetches server-side data. Browser requests should target `https://traos.digoltech.com/api/...` without duplicate `/api` segments, localhost URLs, mixed content, or CORS errors.
- Sign in as the platform owner at `/super-admin/auth/login`, enroll MFA, save recovery codes securely, and verify the `/super-admin/dashboard` console. Existing tenant logins use `/auth/login`.
- In browser developer tools, verify ordinary session cookies use `Secure`, `HttpOnly`, and `SameSite=Lax`; admin cookies use `SameSite=Strict`. Cookie names remain unchanged. Check cross-origin write rejection and controlled rate-limit recovery in staging.
- Upload a logo/signature when Supabase Storage is enabled; test an authorized user-document upload/download and tenant data isolation.
- For paid self-service onboarding, configure and test Razorpay, then set its webhook to **https://traos.digoltech.com/api/webhooks/razorpay**. Publish plans/prices using the owner console. Without billing configuration, new paid subscription onboarding cannot complete.
- Test actual email and optional browser push delivery. The API includes notification/billing workers and seat-hold cleanup; keep exactly one API instance continuously running. No separate worker service is needed.
- Review `/privacy-policy` and its footer link only after legal approval/configuration. A 404 while unapproved is expected.
- Monitor both health URLs, 5xx/429 responses, TLS expiry, process restart counts, disk, database availability, and failed notification deliveries. Nginx access logs are disabled for this site to avoid storing sensitive URLs; use sanitized application logs and external checks. Restrict access to Nginx error logs.

Check reboot persistence during a maintenance window:

```bash
sudo systemctl is-enabled traos-api traos-web nginx certbot.timer
sudo reboot
# Reconnect and repeat health checks.
sudo systemctl is-active traos-api traos-web nginx
```

## 9. Updates, backup, and rollback

Use a tested, committed release. A simple single-VPS update has a maintenance window: stop both services before rebuilding the shared directory. Do not rebuild `.next` under a running web process. Notify users before stopping services; no zero-downtime guarantee is made.

1. Verify staging and `security:release-gate` evidence. Take a fresh Supabase backup (including a restore test); back up Supabase Storage objects separately. Back up `/etc/traos` securely and retain the stable MFA key. A VPS snapshot alone does not back up hosted Supabase data.
2. Stop services and keep the previous source/build for application rollback:

   ```bash
   sudo systemctl stop traos-web traos-api
   sudo tar --exclude=node_modules --exclude=.next/cache -C /srv -czf /var/backups/traos/app-$(date -u +%Y%m%dT%H%M%SZ).tar.gz traos
   cd /srv/traos
   git status --short # investigate unexpected source changes before checkout
   # next build regenerates this tracked declaration file. Review its diff;
   # restore only this generated file once confirmed to contain build changes.
   git diff -- apps/web/next-env.d.ts
   git restore -- apps/web/next-env.d.ts
   git fetch --prune
   git checkout --detach REPLACE_NEW_TESTED_RELEASE_COMMIT
   bun install --frozen-lockfile
   # Return the previous build to the source owner before rebuilding it.
   sudo chown -R "$USER":traos /srv/traos/apps/web/.next
   ```

3. Repeat the generation, migration, runtime-grant, and strict-audit steps in section 5. Review template differences; **do not overwrite live environment files with examples**. Repeat section 6's build and ownership commands. If services/Nginx changed, reinstall their templates, run `systemd-analyze verify` / `nginx -t`, and reload systemd/Nginx.
4. Start `traos-api` and `traos-web`, repeat health checks and browser smoke tests, and record the deployed commit. Retain the previous backup until the release is verified.

For an application rollback, stop both services, move the failed `/srv/traos` directory aside, restore the selected application archive under `/srv`, reinstall the locked dependencies, regenerate Prisma Client, restore the previous service/Nginx templates if changed, reapply source/build permissions, and restart. Restore the matching environment configuration from the protected backup if it changed. **Application rollback does not reverse database migrations.** Use the previous application only if compatible with the migrated schema; otherwise apply a tested forward fix or perform the rehearsed database restore, accounting for writes since the backup. Never use `migrate reset` as rollback.

Protect backups with root-only permissions, encrypt offsite copies, and set a retention policy. Restore-test database, storage, source, and configuration backups regularly. Never commit filled environment files, private keys, certificates' private keys, backups, or owner credentials.

## 10. Troubleshooting

```bash
sudo journalctl -u traos-api -u traos-web -n 100 --no-pager
sudo systemctl show traos-api traos-web -p NRestarts
sudo nginx -t
sudo tail -n 50 /var/log/nginx/error.log
sudo ss -lntp
df -h
free -h
```

- **502:** check both services, loopback listeners, root-only environment files read by systemd, correct executable paths, and the API startup database check.
- **API startup failure:** replace all secret placeholders, install the matching CA, check exact pooler username/password encoding, migration completion, runtime grants, verified mail settings, and the stable 64-hex MFA key. Do not bypass TLS validation.
- **Dashboard login loop/server-side failures:** verify `API_INTERNAL_URL`, matching production environment settings, HTTPS forwarding, and valid cookies; ensure `API_SERVICE_URL` is unset.
- **404 on cities or API paths:** retain the exact `/api/india-cities` exception and do not add a trailing slash to the API `proxy_pass` target.
- **Read-only filesystem/cache errors:** rebuild first, then restore `traos:traos` ownership of `.next`; its directory must exist before systemd starts. Do not make the source tree writable by the service.
- **Build killed:** check memory/disk and VPS resources; allow sufficient RAM for the production Next.js build, or build on a matching Linux environment. Do not upload a Windows `.next` directory.
- **Certificate issuance fails:** verify A/AAAA, port 80 at both firewall layers, HTTP challenge location, and DNS propagation. Do not install the HTTPS config before the certificate exists.
- **Changed public URL still appears:** rebuild with `/etc/traos/web.env`, then restart web. Public variables are compiled into browser assets.

Local checks cannot establish production readiness on their own. The operator must complete the VPS, Supabase, email/billing, browser, backup/restore, and existing release-evidence checks above.
