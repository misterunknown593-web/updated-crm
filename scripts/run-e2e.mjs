import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url));
mkdirSync(path.join(root, ".e2e"), { recursive: true });
const run = mkdtempSync(path.join(root, ".e2e", "run-"));
const socket = createServer();
await new Promise((resolve) => socket.listen(0, "127.0.0.1", resolve));
const port = socket.address().port;
await new Promise((resolve) => socket.close(resolve));
const env = {
  ...process.env,
  DATABASE_URL: `file:${path.join(run, "test.db")}`,
  CRM_E2E: "1",
  DEMO_MODE: "1",
  CRM_ADMIN_PASSWORD: randomBytes(24).toString("hex"),
  SESSION_SECRET: randomBytes(32).toString("hex"),
  WHATSAPP_WEBHOOK_SECRET: randomBytes(32).toString("hex"),
  WA_SEND_ENABLED: "0",
  WA_GATEWAY_ORIGIN: "",
  EVOLUTION_API_KEY: "",
  OPENWA_API_KEY: "",
  APP_ORIGIN: `http://localhost:${port}`,
  E2E_PORT: String(port),
  E2E_AUTH_STATE: path.join(run, "auth.json"),
  E2E_PRODUCTION: process.argv.includes("--production") ? "1" : "0",
  NEXT_TELEMETRY_DISABLED: "1",
};
function command(cmd, args) {
  const result = spawnSync(cmd, args, { cwd: root, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0)
    throw new Error(`${cmd} ${args.join(" ")} exited ${result.status}`);
}
try {
  command("node", ["scripts/migrate.mjs"]);
  if (env.E2E_PRODUCTION === "1") command("npm", ["run", "build"]);
  command("npx", [
    "playwright",
    "test",
    ...process.argv.slice(2).filter((arg) => arg !== "--production"),
  ]);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  rmSync(run, { recursive: true, force: true });
}
