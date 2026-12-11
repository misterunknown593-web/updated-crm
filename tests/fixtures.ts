import { test as base, expect } from "@playwright/test";
import { createPrisma } from "../lib/db.mjs";
import { seedDatabase } from "../lib/seed.mjs";
import path from "node:path";
export const test = base.extend<{ isolatedWorkspace: void }>({
  isolatedWorkspace: [
    async ({}, use) => {
      const url = process.env.DATABASE_URL || "";
      const root = path.resolve(process.cwd(), ".e2e") + path.sep;
      if (process.env.CRM_E2E !== "1" || !url.startsWith(`file:${root}run-`))
        throw new Error("Refusing to reset a non-test database");
      const db = createPrisma(url);
      try {
        await seedDatabase(db, { reset: true });
        await db.appSetting.deleteMany();
        await use();
      } finally {
        await db.$disconnect();
      }
    },
    { auto: true },
  ],
});
export { expect };
