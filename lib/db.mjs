import { PrismaClient } from "@prisma/client";
import { PrismaBetterSQLite3 } from "@prisma/adapter-better-sqlite3";
import path from "node:path";
export function databaseFile(url = process.env.DATABASE_URL) {
  if (!url?.startsWith("file:"))
    throw new Error("DATABASE_URL must be a file: SQLite URL");
  const file = url.slice(5);
  if (!file || file.includes("?") || file === ":memory:")
    throw new Error("Use a file-backed SQLite database");
  return path.isAbsolute(file)
    ? file
    : path.resolve(process.cwd(), "prisma", file);
}
export function createPrisma(url = process.env.DATABASE_URL) {
  return new PrismaClient({
    adapter: new PrismaBetterSQLite3({ url: `file:${databaseFile(url)}` }),
  });
}
