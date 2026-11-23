#!/usr/bin/env bash
set -euo pipefail
root="${TRAOS_ROOT:-/var/www/traos}"
target="${1:-}"
case "$target" in
  "$root"/releases/*) ;;
  *) echo "Pass an absolute release directory under $root/releases." >&2; exit 2 ;;
esac
target="$(readlink -f "$target")"
[[ -d "$target" && "$target" == "$root"/releases/* ]] || exit 2
ln -s "$target" "$root/current.next"
mv -Tf "$root/current.next" "$root/current"
cd "$root/current"
pm2 startOrReload ecosystem.config.js --update-env
curl --fail http://127.0.0.1:4105/api/health
curl --fail http://127.0.0.1:3105/
pm2 save
echo "Application rolled back to $target. Database migrations were not reversed."
