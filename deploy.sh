#!/usr/bin/env bash
set -euo pipefail
exec bash "$(dirname "$0")/deploy/hostinger/deploy-release.sh" "$@"
