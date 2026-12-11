import "dotenv/config";
import { createPrisma } from "../lib/db.mjs";
import { seedDatabase } from "../lib/seed.mjs";

const args = process.argv.slice(2);
const reset = args.includes("--reset-demo");
if (
  args.some(
    (arg) => !["--reset-demo", "--confirm-delete-all-data"].includes(arg),
  )
)
  throw new Error(
    "Unknown option. Use --reset-demo --confirm-delete-all-data for a disposable demo reset.",
  );
if (
  process.env.DEMO_MODE !== "1" ||
  (reset &&
    (process.env.NODE_ENV === "production" ||
      !args.includes("--confirm-delete-all-data")))
) {
  throw new Error(
    "Seeding requires DEMO_MODE=1. Reset is forbidden in production and requires --confirm-delete-all-data.",
  );
}
const prisma = createPrisma();
try {
  console.log(await seedDatabase(prisma, { reset }));
} finally {
  await prisma.$disconnect();
}
