#!/usr/bin/env bash
set -euo pipefail

# Run from the VPS as the deployment account: BACKUP_REFERENCE=... ./deploy.sh <commit-sha>
root="${TRAOS_ROOT:-/var/www/traos}"
source_repo="$root/source"
releases="$root/releases"
shared="$root/shared"
ref="${1:-}"
if [[ ! "$ref" =~ ^[0-9a-f]{40}$ ]]; then
  echo "Pass a reviewed 40-character commit SHA." >&2; exit 2
fi
if [[ -z "${BACKUP_REFERENCE:-}" ]]; then
  echo "Record a verified external database backup in BACKUP_REFERENCE before deploying." >&2; exit 2
fi
for file in "$shared/api.env" "$shared/web.env" "$shared/migration.url"; do
  if [[ ! -r "$file" ]]; then echo "Missing $file" >&2; exit 2; fi
done
migration_url="$(< "$shared/migration.url")"
if [[ "$migration_url" != postgresql://* && "$migration_url" != postgres://* ]]; then
  echo "migration.url must contain only a PostgreSQL connection URL." >&2; exit 2
fi
git -C "$source_repo" cat-file -e "$ref^{commit}"
mkdir -p "$releases"
release="$releases/$(date -u +%Y%m%dT%H%M%SZ)-${ref:0:12}"
mkdir "$release"
git -C "$source_repo" archive "$ref" | tar -x -C "$release"
ln -s "$shared/api.env" "$release/apps/api/.env"
ln -s "$shared/web.env" "$release/apps/web/.env"
cd "$release"
bun install --frozen-lockfile
DIRECT_URL="$migration_url" bun run prisma:generate
bun run typecheck
bun run build

# Migrations must have been rehearsed on staging and remain compatible with the old release.
DIRECT_URL="$migration_url" bunx --bun prisma migrate deploy --config prisma.config.ts

previous="$(readlink -f "$root/current" 2>/dev/null || true)"
ln -s "$release" "$root/current.next"
mv -Tf "$root/current.next" "$root/current"
rollback() {
  if [[ -n "$previous" && -d "$previous" ]]; then
    ln -s "$previous" "$root/current.next"
    mv -Tf "$root/current.next" "$root/current"
    (cd "$root/current" && pm2 startOrReload ecosystem.config.js --update-env)
    echo "Application reverted to $previous. Database migrations were not reversed." >&2
  fi
}
trap rollback ERR
cd "$root/current"
pm2 startOrReload ecosystem.config.js --update-env
for attempt in 1 2 3 4 5; do
  if curl --fail --silent http://127.0.0.1:4105/api/health >/dev/null &&
     curl --fail --silent http://127.0.0.1:3105/ >/dev/null; then
    pm2 save
    trap - ERR
    echo "Released $ref; backup: $BACKUP_REFERENCE"
    exit 0
  fi
  sleep 3
done
echo "Health checks failed after deployment." >&2
false
