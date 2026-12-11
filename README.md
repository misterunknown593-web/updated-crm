# Arceus CRM

A single-workspace, administrator-only CRM using Next.js, React, Prisma's JavaScript SQLite driver adapter, and SQLite. Includes contacts, filters and CSV export, follow-up notes, labels/groups/templates, dashboard aggregates, a broadcast wizard and campaign history.

## Important scope and security notes

- The original checkout was incomplete. This implementation reconstructs the core CRM; it is **not** a recovery of the missing original source.
- Sign-in is a single server-configured administrator account. Settings can create/activate/deactivate team assignment identities. Team members are assignment identities, **not** separately authenticated users. Do not expose this as a multi-tenant or caller-restricted service.
- The scraper currently generates **synthetic demo fixtures only**, clearly labeled in the UI. A live Google Maps/browser worker and external AI lead-generation providers are **not implemented**. Unsupported capabilities are not presented as operational. Do not contact synthetic phone numbers.
- Real WhatsApp adapters are implemented for Evolution API and OpenWA but default to disabled. Gateway versions vary; verify against your own staging gateway before enabling real sends. Gateway acceptance is not delivery confirmation.
- There is deliberately **no HTTP database reset**, service worker, offline CRM cache, or claim of offline/PWA support. The retired `/api/admin/seed` always returns 410.
- Previously committed credentials must be treated as exposed. **Rotate them in any real systems where they were used.** Removing them from the current tree does not revoke them or erase Git history.

## Requirements

- Node.js 22 (`nvm use`); Node 20.9+ is supported by package metadata.
- npm, writable local storage, and a persistent disk for SQLite.
- `better-sqlite3` needs a matching native prebuild, or Python/C++ build tools and Node headers. Dependency/client generation may download Prisma tools; browser setup downloads Chromium. Restricted networks must supply these prerequisites separately.

## Clean-clone setup

```sh
npm ci
cp .env.example .env
# Edit .env: set a unique CRM_ADMIN_PASSWORD (16+ characters)
# and SESSION_SECRET (32+ characters). Generate either with:
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
npm run db:generate
npm run db:migrate
# Optional: synthetic demo data, on an empty workspace only
npm run db:seed
npm run dev -- --hostname 0.0.0.0
```

Open port 3000 and sign in with `CRM_ADMIN_PASSWORD`. `.env` is ignored by Git. Next.js and CLI scripts load it automatically. `npm run setup` combines generation, migrations, and optional-demo seeding (requires `DEMO_MODE=1`). For an empty real workspace, run only generation and migrations, not seeding.

`DATABASE_URL=file:./dev.db` resolves relative to **`prisma/`**, consistently for the app and CLI. Absolute URLs such as `file:/srv/crm/data/crm.db` are also supported. Memory databases and URL query parameters are not supported.

## Configuration

| Variable                               | Purpose                                                                                 |
| -------------------------------------- | --------------------------------------------------------------------------------------- |
| `DATABASE_URL`                         | SQLite `file:` URL; keep the database on persistent storage                             |
| `CRM_ADMIN_PASSWORD`                   | Required administrator secret, at least 16 characters                                   |
| `SESSION_SECRET`                       | Required signing secret, at least 32 characters; changing it invalidates sessions       |
| `APP_ORIGIN`                           | Exact public origin, e.g. `https://crm.example.com`; set behind a reverse proxy         |
| `DEMO_MODE`                            | `1` permits synthetic scraping and CLI demo seeding; does not bypass login              |
| `WA_GATEWAY_ORIGIN`                    | Exact server-approved gateway origin; browser input cannot fetch arbitrary destinations |
| `EVOLUTION_API_KEY` / `OPENWA_API_KEY` | Server-only gateway credentials; never returned by config APIs                          |
| `WA_SEND_ENABLED`                      | Must be `1` to allow real messages; default off                                         |
| `WHATSAPP_WEBHOOK_SECRET`              | At least 32 characters; required bearer secret for inbound webhooks                     |

Session cookies are HttpOnly, SameSite=Strict, expire after eight hours and are Secure in production. Serve production over HTTPS; HTTP production sign-in intentionally does not work in ordinary browsers. Mutations reject cross-site browser origins. Place a trusted TLS reverse proxy in front of the app and configure `APP_ORIGIN`. Do not trust arbitrary client-supplied forwarding headers. Apply request-body limits and distributed login rate limiting at the proxy; the built-in 20-attempt/minute limiter is process-local. Changing the login password does not revoke existing sessions: rotate `SESSION_SECRET` too.

### WhatsApp

In Settings, select the gateway mode and set its URL and instance/session. The URL origin must match `WA_GATEWAY_ORIGIN`; keys come only from server environment variables. Save before checking status or connecting. Configure QR pairing using the gateway's own admin UI. Automatic QR rendering is not included in this reconstruction.

Evolution uses `apikey`, `/instance/connectionState/:instance`, `/instance/connect/:instance`, and `/message/sendText/:instance`. OpenWA uses `X-API-Key`, `/getConnectionState`, `/getQrCode`, and `/sendText`. Requests have timeouts, reject redirects, and do not expose upstream response bodies in API errors. Synthetic contacts are blocked from real sending even when the gateway is enabled.

Inbound Evolution-style webhooks POST to `/api/whatsapp/webhook` with `Authorization: Bearer <WHATSAPP_WEBHOOK_SECRET>`. The webhook independently authenticates (no browser cookie required), ignores outbound/group/non-text events, and deduplicates by instance + message ID. An ingress gateway can add the bearer header if your provider cannot.

Campaigns are claimed atomically, so concurrent run requests cannot double-send. Sends are **not automatically retried** after errors or process crashes. A campaign left Running after restart requires manual investigation against gateway records before recovery; exactly-once delivery cannot be guaranteed across an external HTTP call and SQLite transaction. This synchronous sender is intended for small batches, not a durable high-throughput queue. Obtain recipient consent and observe provider rate limits before enabling production sending.

## Database operations

`npm run db:migrate` applies tracked SQL migrations, each in a transaction with a checksum ledger (`_crm_migrations`). This project uses its SQLite-specific migration runner, **not** Prisma Migrate's `_prisma_migrations` ledger. Do not mix the two against the same database. Never edit an applied migration: add a new timestamped directory with `migration.sql`, update `prisma/schema.prisma`, regenerate the client, and test on a restored backup first.

Existing unversioned databases are **not automatically baselined or wiped**. If tables already exist without the ledger, migration fails rather than guessing. Back up and inspect the schema, then migrate a copy or export/import into a fresh database.

### Backups and recovery

Stop the app before copying its SQLite file, or use SQLite's online backup API. Preserve file permissions; CRM exports and backups contain personal data and must be encrypted/access-controlled. Restore to a different path, point `DATABASE_URL` at the copy, run migrations and smoke checks, then switch over. The unit suite verifies that a copied, closed database is readable and migratable. Do not copy a live WAL database without its WAL/checkpoint or an online backup.

### Seeding and reset

Ordinary seeding skips if **any** business/configuration table is populated. The operation is transactional. Synthetic fixture accounts have no passwords, and fixture timestamps/counts are deterministic (the “recent chats” marker is relative to seed time).

A deliberately destructive reset is permitted only in a non-production demo environment, and clears scrape history too:

```sh
# BACK UP FIRST. This deletes contacts, notes, campaigns, team, labels, groups,
# templates and scrape history. Never point it at business data.
DEMO_MODE=1 node prisma/seed.mjs --reset-demo --confirm-delete-all-data
```

`--force` is not accepted. `node scripts/seed-templates.mjs` safely inserts missing starter labels/templates without overwriting edits. `bash scripts/rebuild-db.sh` installs dependencies, generates the client and migrates; it never imports private spreadsheets or credentials.

### CSV imports

```sh
node scripts/import-all-leads.mjs /path/to/leads.csv          # dry-run
node scripts/import-all-leads.mjs /path/to/leads.csv --apply  # write new contacts
```

Required unique headers: `name,phone`. Optional headers: `company,email,status_raw,assignee,requirement,product,spam,source_indiamart,source_campaign`. UTF-8 BOM, quoted commas/newlines and escaped quotes are supported; malformed rows, invalid phones and unknown statuses reject the input before writes. National phone numbers default to India; international numbers should include their country prefix. Phone matching uses canonical E.164.

**Merge policy: create-only.** Existing canonical phone numbers are counted and preserved, never overwritten. Each new contact and its requirement note commit together. If a later row fails during writing, prior rows remain committed; rerunning is safe. Dry-run reports prospective contact counts without writes. Test a representative sample and review status mappings before bulk import. CSV exports neutralize spreadsheet formula prefixes.

## Tests and developer checks

```sh
npm run lint
npm run typecheck
npm test                         # disposable SQLite unit/integration tests
npm run build
npx playwright install --with-deps chromium
npm run test:e2e                 # isolated development-server browser/API suite
npm run test:e2e:production      # rebuild + production-server suite, including stats freshness
```

The E2E wrapper creates a unique ignored `.e2e/run-*` directory, database, credentials, port, and cookie state. Every test gets fresh synthetic fixtures. It **never reuses** an existing server and disables real gateways regardless of your `.env`. Direct `npx playwright test` without the wrapper is rejected. Test teardown removes the temporary database/auth state; HTML reports and failure traces remain ignored and may contain fixture data. CI runs the production suite. If interrupted forcibly, inspect/remove only the stale `.e2e/run-*` directories when no tests are running.

For an existing system Chromium, set `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH=/absolute/path/to/chromium`. Otherwise use Playwright's pinned browser. The older `scripts/e2e-*.mjs` entrypoints now delegate to the same maintained isolated suite; they cannot attach to a live workspace or report failures with a successful exit status.

## Dependency maintenance

The lockfile pins transitive dependencies. Next.js and Playwright were upgraded from the incomplete baseline. Prisma uses its JavaScript SQLite adapter rather than a native query-engine download. Targeted overrides pin patched PostCSS, Effect, and DeepmergeTS releases while retaining the Prisma 6 schema/client interface; re-test generation, builds, and both test suites when removing or updating them. `npm audit` reported no known vulnerabilities when these changes were validated; this is a point-in-time check, not a security guarantee.

## Deployment

```sh
npm ci
npm run db:generate
npm run db:migrate
npm run build
npm start -- --hostname 0.0.0.0
```

Use one application instance per SQLite file. Supply secrets through the deployment platform, back up the volume, run migrations before serving traffic and configure TLS, rate limiting and `APP_ORIGIN`. There is no automatic secret rotation, per-caller authorization, external AI integration, live Maps worker or durable background sending queue; these require separate implementation and staging validation before being advertised.
