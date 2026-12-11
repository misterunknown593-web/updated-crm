import { createPrisma } from "@/lib/db.mjs";
type Client = ReturnType<typeof createPrisma>;
const globalForPrisma = globalThis as unknown as { prisma?: Client };
let client = globalForPrisma.prisma;
function getClient(): Client {
  if (!client) {
    client = createPrisma();
    if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = client;
  }
  return client;
}
// Do not open a database (or require production secrets) while Next imports routes at build time.
export const prisma: Client = new Proxy({} as Client, {
  get(_target, key) {
    const instance = getClient();
    const value = Reflect.get(instance, key, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
