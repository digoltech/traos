#!/bin/bash
set -e

cd /var/www/traos
git pull
bun install
bun run prisma:generate
cd apps/api

pm2 restart travos-api --update-env

cd ../web
bun run build
pm2 restart travos-web

pm2 status
