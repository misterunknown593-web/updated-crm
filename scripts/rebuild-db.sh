#!/usr/bin/env bash
# Non-destructive setup. Never imports private spreadsheets, credentials, or keys.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
if [[ ! -f .env && -z "${DATABASE_URL:-}" ]]; then
  echo 'Copy .env.example to .env and configure it first.' >&2
  exit 1
fi
npm ci
npm run db:generate
npm run db:migrate
printf '\nDatabase ready. Optional synthetic fixtures: DEMO_MODE=1 npm run db:seed\n'
