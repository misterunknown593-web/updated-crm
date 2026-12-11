import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import path from "node:path";
import os from "node:os";
import { migrate } from "../../scripts/migrate.mjs";
test("route imports do not require a database until the first query", async () => {
  const original = process.env.DATABASE_URL;
  const dir = mkdtempSync(path.join(os.tmpdir(), "crm-lazy-"));
  let db;
  try {
    delete process.env.DATABASE_URL;
    db = (await import("../../lib/prisma.ts")).prisma;
    process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
    migrate();
    assert.equal(await db.contact.count(), 0);
  } finally {
    if (db) await db.$disconnect();
    if (original === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = original;
    rmSync(dir, { recursive: true, force: true });
  }
});
