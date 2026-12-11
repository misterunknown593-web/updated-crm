import "dotenv/config";
import Database from "better-sqlite3";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { databaseFile } from "../lib/db.mjs";

// SQLite-only, checksummed migrations. Each migration and its ledger entry commit atomically.
export function migrate(url = process.env.DATABASE_URL) {
  const file = databaseFile(url);
  mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  try {
    db.pragma("foreign_keys = ON");
    db.exec(
      'CREATE TABLE IF NOT EXISTS "_crm_migrations" (name TEXT PRIMARY KEY, checksum TEXT NOT NULL, appliedAt TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)',
    );
    const dir = fileURLToPath(
      new URL("../prisma/migrations/", import.meta.url),
    );
    for (const name of readdirSync(dir)
      .filter((n) => /^\d+_/.test(n))
      .sort()) {
      const sql = readFileSync(path.join(dir, name, "migration.sql"), "utf8");
      const checksum = createHash("sha256").update(sql).digest("hex");
      const applied = db
        .prepare("SELECT checksum FROM _crm_migrations WHERE name = ?")
        .get(name);
      if (applied) {
        if (applied.checksum !== checksum)
          throw new Error(`Applied migration changed: ${name}`);
        continue;
      }
      db.transaction(() => {
        db.exec(sql);
        db.prepare(
          "INSERT INTO _crm_migrations(name,checksum) VALUES (?,?)",
        ).run(name, checksum);
      })();
      console.log(`Applied ${name}`);
    }
  } finally {
    db.close();
  }
}
if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  migrate();
