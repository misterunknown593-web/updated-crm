import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, copyFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { createPrisma } from "../../lib/db.mjs";
import { migrate } from "../../scripts/migrate.mjs";
import { seedDatabase, seedConfig } from "../../lib/seed.mjs";
import { parseCsv, importLeads } from "../../lib/import-leads.mjs";
import { normalizePhone } from "../../lib/phone.mjs";
async function workspace(fn) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crm-unit-"));
  const url = `file:${path.join(dir, "test.db")}`;
  migrate(url);
  const db = createPrisma(url);
  try {
    await fn(db, url);
  } finally {
    await db.$disconnect();
    rmSync(dir, { recursive: true, force: true });
  }
}

test("phone canonicalization deduplicates formatting and rejects invalid numbers", () => {
  for (const value of [
    "+91 98123 45678",
    "919812345678",
    "09812345678",
    "00919812345678",
  ])
    assert.equal(normalizePhone(value), "+919812345678");
  assert.equal(normalizePhone("+1 (202) 555-0123"), "+12025550123");
  for (const value of [
    "abc",
    "123",
    "+91 98123 45678 ext 9",
    "999999999999999999999",
  ])
    assert.throws(() => normalizePhone(value));
});
test("CSV supports BOM, multiline CRLF, commas and escaped quotes", () => {
  const rows = parseCsv(
    '\uFEFFname,phone,requirement\r\n"Example, Ltd",919812345678,"first\nsecond ""quoted"""\r\n',
  );
  assert.deepEqual(rows, [
    {
      name: "Example, Ltd",
      phone: "919812345678",
      requirement: 'first\nsecond "quoted"',
    },
  ]);
});
test("malformed CSV cannot silently truncate or misalign columns", () => {
  for (const csv of [
    "",
    "name,name,phone\na,b,c",
    'name,phone\n"unclosed,9198',
    'name,phone\n"closed"junk,9198',
    "name,phone\na,b,c",
  ])
    assert.throws(() => parseCsv(csv));
});
test("migrations are repeatable and enforce relations and uniqueness", () =>
  workspace(async (db, url) => {
    migrate(url);
    assert.equal(await db.contact.count(), 0);
    const c = await db.contact.create({
      data: { name: "A", phone: "+919812345678" },
    });
    await assert.rejects(
      db.contact.create({ data: { name: "B", phone: c.phone } }),
    );
    await db.followUp.create({ data: { contactId: c.id, note: "Note" } });
    await db.contact.delete({ where: { id: c.id } });
    assert.equal(await db.followUp.count(), 0);
  }));
test("seeding protects partially populated workspaces, not just contacts", () =>
  workspace(async (db) => {
    await db.teamMember.create({
      data: { name: "Existing", email: "existing@example.invalid" },
    });
    assert.deepEqual(await seedDatabase(db), { skipped: true });
    assert.equal(await db.teamMember.count(), 1);
    assert.equal(await db.contact.count(), 0);
  }));
test("seed rollback restores the entire workspace on failure", () =>
  workspace(async (db) => {
    await seedDatabase(db);
    const before = await db.contact.count();
    await assert.rejects(
      seedDatabase(db, { reset: true, failAfterDelete: true }),
    );
    assert.equal(await db.contact.count(), before);
    assert.equal(await db.followUp.count(), 60);
  }));
test("synthetic fixtures have no passwords and deterministic cardinalities", () =>
  workspace(async (db) => {
    await seedDatabase(db);
    assert.equal(await db.contact.count(), 60);
    assert.equal(await db.teamMember.count(), 3);
    assert.equal(
      await db.teamMember.count({ where: { passwordHash: { not: null } } }),
      0,
    );
    assert.deepEqual(await seedDatabase(db), { skipped: true });
  }));
test("configuration fixtures are idempotent and never replace edits", () =>
  workspace(async (db) => {
    await db.$transaction(seedConfig);
    const t = await db.template.findFirst();
    await db.template.update({
      where: { id: t.id },
      data: { body: "Customized" },
    });
    await db.$transaction(seedConfig);
    assert.equal(
      (await db.template.findUnique({ where: { id: t.id } })).body,
      "Customized",
    );
    assert.equal(await db.template.count(), 4);
  }));
test("import dry-run does not write and apply creates contact + note atomically", () =>
  workspace(async (db) => {
    const rows = [
      {
        name: "Imported",
        phone: "91 98123 45678",
        requirement: "Catalogue",
        status_raw: "Fresh",
      },
    ];
    assert.deepEqual(await importLeads(db, rows), {
      created: 1,
      existing: 0,
      skipped: 0,
    });
    assert.equal(await db.contact.count(), 0);
    await importLeads(db, rows, { dryRun: false });
    assert.equal(await db.contact.count(), 1);
    assert.equal(await db.followUp.count(), 1);
    assert.deepEqual(await importLeads(db, rows, { dryRun: false }), {
      created: 0,
      existing: 1,
      skipped: 0,
    });
  }));
test("reimport preserves CRM-managed state, owners, timestamps and notes", () =>
  workspace(async (db) => {
    const owner = await db.teamMember.create({
      data: { name: "Owner", email: "owner@example.invalid" },
    });
    const c = await db.contact.create({
      data: {
        name: "Edited in CRM",
        phone: "+919812345678",
        status: "Order placed",
        saved: true,
        assigneeId: owner.id,
      },
    });
    await importLeads(
      db,
      [
        {
          name: "Old sheet",
          phone: "91 98123 45678",
          status_raw: "Lost",
          requirement: "Do not duplicate",
        },
      ],
      { dryRun: false },
    );
    assert.deepEqual(await db.contact.findUnique({ where: { id: c.id } }), c);
    assert.equal(await db.followUp.count(), 0);
  }));
test("interrupted import rolls contact and note back, retry repairs cleanly", () =>
  workspace(async (db) => {
    const rows = [
      { name: "Atomic", phone: "+919812345678", requirement: "Important" },
    ];
    await assert.rejects(
      importLeads(db, rows, { dryRun: false, failAfterContact: true }),
    );
    assert.equal(await db.contact.count(), 0);
    await importLeads(db, rows, { dryRun: false });
    assert.equal(await db.followUp.count(), 1);
  }));
test("whole-file validation happens before writes; formatting duplicates collapse", () =>
  workspace(async (db) => {
    await assert.rejects(
      importLeads(
        db,
        [
          { name: "Valid", phone: "+919812345678" },
          { name: "Invalid", phone: "no" },
        ],
        { dryRun: false },
      ),
    );
    assert.equal(await db.contact.count(), 0);
    await assert.rejects(
      importLeads(
        db,
        [{ name: "Unknown", phone: "+919812345678", status_raw: "Mystery" }],
        { dryRun: false },
      ),
    );
    assert.deepEqual(
      await importLeads(
        db,
        [
          { name: "One", phone: "+919812345678" },
          { name: "Same", phone: "919812345678" },
        ],
        { dryRun: false },
      ),
      { created: 1, existing: 1, skipped: 0 },
    );
  }));
test("migration ledger rejects tampering", () =>
  workspace(async (db, url) => {
    await db.$disconnect();
    const native = new Database(url.slice(5));
    native.prepare("UPDATE _crm_migrations SET checksum=?").run("tampered");
    native.close();
    assert.throws(() => migrate(url), /Applied migration changed/);
  }));
test("HTTP reset implementation has no child process execution", () => {
  const source = readFileSync(
    new URL("../../app/api/admin/seed/route.ts", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(source, /execSync|child_process|spawn/);
  assert.match(source, /410/);
});
test("SQLite backup can be opened and migrated independently", () =>
  workspace(async (db, url) => {
    await seedDatabase(db);
    await db.$disconnect();
    const backup = url.slice(5) + ".backup";
    copyFileSync(url.slice(5), backup);
    migrate(`file:${backup}`);
    const restored = createPrisma(`file:${backup}`);
    try {
      assert.equal(await restored.contact.count(), 60);
    } finally {
      await restored.$disconnect();
    }
  }));
