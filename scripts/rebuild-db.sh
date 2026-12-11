#!/usr/bin/env bash
# Sandbox recycle ke baad full environment rebuild (gitignored files wipe ho jaate hain).
# Ek shot: deps → DB → seed → demo wipe → TeleCRM 47 leads → credentials (12 logins)
#          → All Leads 15k import → AI keys + Evolution WhatsApp settings.
set -e
cd /home/z/my-project/download/arceus-crm

if [ ! -d node_modules ]; then
  echo "[1/9] npm install…"
  npm install --no-audit --no-fund --loglevel=error
  npx prisma generate
else
  echo "[1/9] node_modules present, skip install"
fi

if [ ! -f prisma/dev.db ]; then
  echo "[2/9] prisma db push…"
  npx prisma db push --skip-generate
  echo "[3/9] seed (empty DB pe demo baseline)…"
  node prisma/seed.mjs
  echo "[4/9] demo data wipe…"
  node scripts/telecrm-wipe.mjs
  echo "[5/9] TeleCRM live 47 leads import…"
  node scripts/telecrm-import.mjs
else
  echo "[2-5] dev.db present, skip base DB steps"
fi

# starter templates + WA labels — wipe ke BAAD (wipe ye tables saaf karta hai)
echo "[5b/9] starter templates + WhatsApp labels…"
node scripts/seed-templates.mjs

# Credentials + leads import idempotent hain (upsert) — har rebuild pe chalte hain
echo "[6/9] xlsx → csv/json convert (upload credentials + all-leads)…"
python3 scripts/xlsx-to-csv.py
echo "[7/9] CRM Logins → team members (12 accounts, scrypt hashes)…"
node scripts/import-team-logins.mjs
echo "[8/9] All Leads 15.5k → contacts upsert…"
node scripts/import-all-leads.mjs
echo "[9/9] AI keys + Evolution WhatsApp settings…"
node scripts/import-settings.mjs

echo "REBUILD DONE"
node --input-type=module -e "
import { PrismaClient } from '@prisma/client';
const p = new PrismaClient();
console.log('contacts:', await p.contact.count(), '| team:', await p.teamMember.count(), '| followups:', await p.followUp.count());
await p.\$disconnect();
"
