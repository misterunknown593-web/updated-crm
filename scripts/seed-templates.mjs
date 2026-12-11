import "dotenv/config";
import { createPrisma } from "../lib/db.mjs";
import { seedConfig } from "../lib/seed.mjs";
const prisma = createPrisma();
try {
  await prisma.$transaction(seedConfig);
  console.log("Starter configuration inserted; existing values preserved.");
} finally {
  await prisma.$disconnect();
}
