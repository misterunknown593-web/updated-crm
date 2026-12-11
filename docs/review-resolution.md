# Review resolution

The original 14 findings are addressed as follows. The incomplete repository could not supply its missing original source; reconstructed functionality and intentional limitations are distinguished below.

| Finding                      | Resolution                                                                                              | Regression coverage                                               |
| ---------------------------- | ------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| 1. Unauthenticated reset     | Retired HTTP endpoint returns 410; CLI-only guarded reset                                               | API/security tests, seed unit tests                               |
| 2. Missing source/schema     | Schema, checksummed SQL migrations, authenticated core CRM pages and APIs reconstructed                 | Production build + complete isolated browser/API suite            |
| 3. Broken Prisma import      | Shared typed Prisma singleton backed by JS SQLite adapter                                               | Type-check, API tests                                             |
| 4. Credentials/hash exposure | No seeded passwords or live workspace identities; safe team projection; environment-based admin sign-in | Credential projection, session and unauthorized-access tests      |
| 5. Unsafe E2E environment    | Unique disposable database/server/credentials, reset per test, mock-only messaging                      | Harness guards; no real server reuse                              |
| 6. Destructive imports       | Dry-run default; create-only merge; per-contact/note transactions; resumable reruns                     | Preservation, failure-injection and retry tests                   |
| 7. Phone deduplication       | E.164 canonicalization for UI, APIs and imports                                                         | Formatting and duplicate tests                                    |
| 8. Scraper assignment/races  | Assignee submitted and validated; serial polling; abort stale detail requests; reset selections         | Delayed-response and assignment browser tests                     |
| 9. Request errors            | Shared JSON/error handling, streaming limits, busy states reset in finally                              | Network/non-JSON failures, malformed payload tests                |
| 10. Stats freshness/scaling  | Dynamic, private/no-store route, DB groupBy and consistent transaction                                  | Production mutation/freshness and aggregate tests                 |
| 11. Unsafe seeding           | Protect all populated business/config tables; transactionally reset and reseed                          | Partial workspace and rollback tests                              |
| 12. Non-portable scripts     | Repository-relative paths, explicit CSV arguments, no private spreadsheet/key scripts                   | Import/migration tests and documented commands                    |
| 13. Reproducibility/checks   | Lockfile, Node version, lint/format/type-check scripts, isolated CI                                     | CI workflow and local checks                                      |
| 14. False-green scripts/docs | Legacy scripts delegate to failing-safe isolated harness; setup/config/test/backup/deploy docs supplied | Harness propagates process failures; README + environment example |

## Explicit limitations, not silent substitutes

- No original live Google Maps worker or external AI-provider source was available. The demo scraper is labeled synthetic; the AI page explicitly reports that it is unconfigured. There is no fake claim of live scraping or AI verification.
- WhatsApp adapters are exercised against local mock HTTP gateways, not the user's real infrastructure. Real sending requires explicit opt-in and staging verification. Synthetic contacts cannot be sent real messages.
- The application provides administrator-only access, not independent caller logins or tenant isolation. Team roles describe assignment identities, not a per-user permission model.
- Campaign claims prevent concurrent duplicate runs. They are not a distributed durable queue or a guarantee of exactly-once external delivery. Interrupted campaigns require manual investigation.
- Old hard-coded credentials must be rotated by the system owner if they were ever used. They remain in historical Git commits unless the owner separately coordinates a history rewrite; no history was rewritten here.
- There is no offline caching of CRM data and no PWA claim. Configuration/download prerequisites for constrained networks are documented in README.
