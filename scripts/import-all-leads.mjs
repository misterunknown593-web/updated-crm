import "dotenv/config";
import { readFileSync } from "node:fs";
import { createPrisma } from "../lib/db.mjs";
import { importLeads, parseCsv } from "../lib/import-leads.mjs";
const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith("--"));
if (
  !file ||
  args.filter((arg) => !arg.startsWith("--")).length !== 1 ||
  args.some((arg) => arg.startsWith("--") && arg !== "--apply")
)
  throw new Error(
    "Usage: node scripts/import-all-leads.mjs <file.csv> [--apply] (dry-run by default; existing contacts are preserved)",
  );
const rows = parseCsv(readFileSync(file, "utf8"));
const prisma = createPrisma();
try {
  console.log({
    dryRun: !args.includes("--apply"),
    ...(await importLeads(prisma, rows, { dryRun: !args.includes("--apply") })),
  });
} finally {
  await prisma.$disconnect();
}
