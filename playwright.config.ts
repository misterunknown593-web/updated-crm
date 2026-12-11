import { defineConfig } from "@playwright/test";
if (
  process.env.CRM_E2E !== "1" ||
  !process.env.DATABASE_URL?.includes("/.e2e/run-") ||
  !process.env.E2E_AUTH_STATE
)
  throw new Error(
    "Use npm run test:e2e; direct execution against an existing workspace is forbidden",
  );
const port = Number(process.env.E2E_PORT);
export default defineConfig({
  testDir: "./tests",
  testMatch: "*.spec.ts",
  timeout: 30000,
  expect: { timeout: 10000 },
  workers: 1,
  retries: 0,
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./tests/global-setup.ts",
  use: {
    baseURL: `http://localhost:${port}`,
    storageState: process.env.E2E_AUTH_STATE,
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? {
          executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
          args: ["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
        }
      : {},
  },
  webServer: {
    command: `npm run ${process.env.E2E_PRODUCTION === "1" ? "start" : "dev"} -- --hostname 0.0.0.0 --port ${port}`,
    url: `http://localhost:${port}/login`,
    reuseExistingServer: false,
    timeout: 180000,
  },
});
