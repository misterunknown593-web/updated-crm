// Full E2E crawl — saare pages + interactions, har page ke console/page errors,
// failed requests (4xx/5xx) capture karke report deta hai.
// Usage: node scripts/e2e-test.mjs [only-page]
import fs from "fs";

const PAGES = [
  { id: "dashboard", path: "/", wait: 2500 },
  { id: "contacts", path: "/contacts", wait: 2500 },
  { id: "followups", path: "/followups", wait: 2500 },
  { id: "scraper", path: "/scraper", wait: 2000 },
  { id: "ai-scraper", path: "/ai-scraper", wait: 2000 },
  { id: "broadcast", path: "/broadcast", wait: 2500 },
  { id: "campaigns", path: "/campaigns", wait: 2000 },
  { id: "templates", path: "/templates", wait: 2000 },
  { id: "settings", path: "/settings", wait: 2500 },
];

const only = process.argv[2];
const list = only ? PAGES.filter((p) => p.id === only) : PAGES;
const report = [];
const shotsDir = "/tmp/e2e-shots";
fs.mkdirSync(shotsDir, { recursive: true });

const { chromium } = await import("playwright");
const PORT = Number(process.env.E2E_PORT || 3100); // playwright.config.ts jaisa default
const BASE = `http://localhost:${PORT}`;

const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 } });

for (const p of list) {
  const page = await ctx.newPage();
  const errs = { console: [], pageErrors: [], badResponses: [], failed: [] };
  page.on("console", (m) => {
    if (m.type() === "error") errs.console.push(m.text().slice(0, 220));
  });
  page.on("pageerror", (e) => errs.pageErrors.push(String(e).slice(0, 220)));
  page.on("response", (r) => {
    if (r.url().includes(`${BASE}/api`) && r.status() >= 400)
      errs.badResponses.push(`${r.status()} ${r.url().replace(BASE, "")}`);
  });
  page.on("requestfailed", (r) => {
    if (r.url().includes(BASE)) errs.failed.push(`${r.failure()?.errorText} ${r.url().replace(BASE, "")}`);
  });
  const t0 = Date.now();
  let loaded = true;
  try {
    await page.goto(`${BASE}${p.path}`, { waitUntil: "networkidle", timeout: 60000 });
    await page.waitForTimeout(p.wait);
    await page.screenshot({ path: `${shotsDir}/${p.id}.png` });
  } catch (e) {
    loaded = false;
    errs.pageErrors.push("GOTO FAIL: " + String(e).slice(0, 150));
  }
  const ms = Date.now() - t0;
  report.push({ id: p.id, path: p.path, loaded, ms, ...errs });
  await page.close();
}
await browser.close();
fs.writeFileSync("/tmp/e2e-report.json", JSON.stringify(report, null, 1));
for (const r of report) {
  const n = r.console.length + r.pageErrors.length + r.badResponses.length + r.failed.length;
  console.log(`${r.id.padEnd(12)} ${r.loaded ? "OK " : "FAIL"} ${String(r.ms).padStart(6)}ms  issues:${n}`);
  for (const c of r.console.slice(0, 5)) console.log("   [console]", c);
  for (const c of r.pageErrors.slice(0, 5)) console.log("   [pageerr]", c);
  for (const c of r.badResponses.slice(0, 8)) console.log("   [api]", c);
  for (const c of r.failed.slice(0, 5)) console.log("   [reqfail]", c);
}
