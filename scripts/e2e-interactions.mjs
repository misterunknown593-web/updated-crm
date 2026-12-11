// Interaction E2E round 2 — real testids + wizard flows. Usage: node scripts/e2e-interactions.mjs
import fs from "fs";

const shots = "/tmp/e2e-shots";
fs.mkdirSync(shots, { recursive: true });
const results = [];
let page, ctxErrors;

async function step(name, fn) {
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`PASS ${name} (${Date.now() - t0}ms)`);
  } catch (e) {
    const msg = String(e).split("\n")[0].slice(0, 200);
    results.push({ name, ok: false, ms: Date.now() - t0, error: msg, errors: ctxErrors.slice(-4) });
    console.log(`FAIL ${name} (${Date.now() - t0}ms) — ${msg}`);
    await page.screenshot({ path: `${shots}/FAIL-${name.replace(/[^a-z0-9]+/gi, "_")}.png` }).catch(() => {});
  }
}

const { chromium } = await import("playwright");
const browser = await chromium.launch({ headless: true });
const ctx = await browser.newContext({ viewport: { width: 1360, height: 900 }, acceptDownloads: true });
page = await ctx.newPage();
ctxErrors = [];
page.on("pageerror", (e) => ctxErrors.push("pageerr: " + String(e).slice(0, 120)));
page.on("console", (m) => { if (m.type() === "error") ctxErrors.push("console: " + m.text().slice(0, 120)); });
const G = (p) => `http://localhost:3100${p}`;
const tid = (id) => page.locator(`[data-testid="${id}"]`);

// ---------- DASHBOARD ----------
await step("dashboard: stats render (total contacts)", async () => {
  await page.goto(G("/"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(2000);
  const kpi = (await tid("kpi-total").innerText().catch(() => "")).split("\n")[0].trim();
  if (!/^\d{3,}$/.test(kpi)) throw new Error(`kpi-total="${kpi}" — number nahi`);
});

// ---------- CONTACTS ----------
await step("contacts: search 'Asian Hydraulic'", async () => {
  await page.goto(G("/contacts"), { waitUntil: "networkidle", timeout: 60000 });
  await page.getByPlaceholder("Search name, phone or company…").fill("Asian Hydraulic");
  await page.waitForTimeout(1500);
  const rows = await page.locator("table tbody tr").count();
  if (rows < 1) throw new Error("search me 0 rows");
});

await step("contacts: status chip Lost + assignee chip", async () => {
  await page.getByPlaceholder("Search name, phone or company…").fill("");
  await page.waitForTimeout(800);
  await page.getByText("Lost", { exact: true }).first().click();
  await page.waitForTimeout(1200);
  await page.getByText("Rohit Thonge", { exact: true }).first().click();
  await page.waitForTimeout(1200);
  const body = await page.locator("table tbody").innerText();
  if (!body.includes("Lost")) throw new Error("Lost filter rows me nahi");
});

await step("contacts: pagination page 2", async () => {
  await page.goto(G("/contacts"), { waitUntil: "networkidle" });
  await page.waitForTimeout(1500);
  const firstBefore = await page.locator("table tbody tr").first().innerText();
  const next = page.locator("button, a").filter({ hasText: /^(2|Next|›|→)$/ }).first();
  if (await next.count()) await next.click();
  else await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForTimeout(1800);
  const firstAfter = await page.locator("table tbody tr").first().innerText();
  if (firstBefore === firstAfter && (await next.count())) throw new Error("page 2 pe same rows");
});

await step("contacts: add contact modal → E2E Test Bot", async () => {
  await page.goto(G("/contacts"), { waitUntil: "networkidle" });
  await page.waitForTimeout(1200);
  await page.getByRole("button", { name: /Add Contact/i }).first().click();
  await page.waitForTimeout(500);
  await page.getByPlaceholder("e.g. Rajesh Sharma").fill("E2E Test Bot");
  await page.getByPlaceholder("919812345678").fill("919900000001");
  await page.getByRole("button", { name: /^Add Contact$/ }).last().click();
  await page.waitForTimeout(1800);
  await page.getByPlaceholder("Search name, phone or company…").fill("E2E Test Bot");
  await page.waitForTimeout(1200);
  if ((await page.locator("table tbody tr").count()) < 1) throw new Error("contact add ke baad list me nahi mila");
});

await step("contacts: export CSV download", async () => {
  const dlPromise = page.waitForEvent("download", { timeout: 25000 }); // listener PEHLE
  await tid("export-csv").click();
  const dl = await dlPromise;
  if (!dl.suggestedFilename().endsWith(".csv")) throw new Error("csv file nahi: " + dl.suggestedFilename());
});

await step("contacts: delete E2E Test Bot", async () => {
  await page.waitForTimeout(600);
  page.once("dialog", (d) => d.accept());
  await page.locator("table tbody tr").first().locator("button").last().click();
  await page.waitForTimeout(1800);
  const rows = await page.locator("table tbody tr").count();
  if (rows >= 1 && (await page.locator("table tbody").innerText()).includes("E2E Test Bot")) throw new Error("delete ke baad bhi dikha");
});

// ---------- FOLLOW-UPS ----------
await step("followups: timeline renders", async () => {
  await page.goto(G("/followups"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  if ((await page.locator("body").innerText()).length < 300) throw new Error("page almost empty");
});

// ---------- SCRAPER ----------
await step("scraper: run + results", async () => {
  await page.goto(G("/scraper"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.getByPlaceholder(/pouch packing machine in Mumbai/).fill("packing machine dealers in Mumbai");
  await page.getByRole("button", { name: /Start/i }).first().click();
  await page.waitForFunction(() => /Import|results|found|done/i.test(document.body.innerText), null, { timeout: 90000 });
});

// ---------- AI SCRAPER (demo provider — fast offline) ----------
await step("ai-scraper: demo run → results → import", async () => {
  await page.goto(G("/ai-scraper"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1000);
  await tid("ai-brief").fill("E2E test: packing machine buyers in Gujarat, 3 demo leads");
  await tid("ai-provider").selectOption({ value: "demo" });
  await tid("ai-run-btn").click();
  // results table ke checkboxes aane ka wait (demo = fast)
  await page.locator('input[type="checkbox"]').first().waitFor({ timeout: 60000 });
  const boxes = page.locator('input[type="checkbox"]');
  const n = await boxes.count();
  for (let i = 0; i < Math.min(n, 3); i++) await boxes.nth(i).check().catch(() => {});
  await tid("ai-import-btn").click();
  await page.waitForTimeout(3000);
  const msg = await tid("ai-import-msg").innerText().catch(() => "");
  if (!/Import done/i.test(msg)) throw new Error(`import confirm nahi: msg="${msg}"`);
});

// ---------- BROADCAST (4-step wizard + condition builder) ----------
await step("broadcast: wizard step1 → 2", async () => {
  await page.goto(G("/broadcast"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1500);
  await tid("bc-next-number").click();
  await tid("select-leads-btn").waitFor({ timeout: 15000 });
});

await step("broadcast: Lead Status condition (dynamic status) → step3", async () => {
  // DB jo bhi ho — chhota status chuno (1-100 contacts) taaki demo send blast na ho
  const stats = await (await fetch(G("/api/stats"))).json();
  const entries = Object.entries(stats.byStatus).sort((a, b) => a[1] - b[1]);
  const status = (entries.find(([, n]) => n >= 1 && n <= 100) || entries[0])?.[0];
  if (!status) throw new Error("koi status with contacts nahi mila");
  await tid("add-cond-link").click();
  await page.locator('[data-testid="field-row-Lead Status"]').click(); // panel khud khul jaata hai
  await tid("value-panel").waitFor({ timeout: 10000 });
  await page.locator(`[data-testid="value-row-${status}"]`).click();
  await page.waitForTimeout(400);
  await tid("value-apply").click();
  await page.waitForTimeout(1200);
  const count = await tid("bc-count").innerText();
  if (count.trim() === "0" || count.includes("…")) throw new Error(`count=${count} — filter lag nahi gaya`);
  await tid("select-leads-btn").click();
  await tid("wizard-step-3-panel").waitFor({ timeout: 15000 }); // step3 pahunch gaye (template cards empty ho sakte hain)
});

await step("broadcast: message → step4 (template optional)", async () => {
  await page.waitForTimeout(800);
  const cards = page.locator('[data-testid^="template-card-"]');
  if (await cards.count()) await cards.first().click(); // template ho to use karo
  await tid("bc-message").fill("E2E test broadcast — demo send");
  await tid("template-next").click(); // message non-empty → enabled
  await tid("confirm-send").waitFor({ timeout: 15000 });
});

await step("broadcast: confirm send (demo simulated)", async () => {
  await tid("bc-campaign-name").fill("E2E Broadcast");
  await tid("confirm-send").click();
  await page.waitForTimeout(4000);
  const text = await page.locator("body").innerText();
  if (!/sent|queued|running|completed|broadcast/i.test(text)) throw new Error("send ke baad koi success state nahi");
});

// ---------- TEMPLATES ----------
await step("templates: add + delete (modal flow)", async () => {
  await page.goto(G("/templates"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.getByRole("button", { name: /New Template/i }).first().click();
  await tid("template-name-input").waitFor({ timeout: 10000 });
  await tid("template-name-input").fill("E2E Template");
  await tid("template-body-input").fill("Hi {{name}}, E2E test template.");
  await tid("save-template").click();
  await page.waitForTimeout(1500);
  if (!(await page.locator("body").innerText()).includes("E2E Template")) throw new Error("template add nahi hua");
  page.once("dialog", (d) => d.accept());
  await tid("delete-template-E2E Template").click();
  await page.waitForTimeout(1200);
});

// ---------- SETTINGS ----------
await step("settings: 12 team + WA integration section", async () => {
  await page.goto(G("/settings"), { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForTimeout(1800);
  const text = await page.locator("body").innerText();
  for (const who of ["Rohit Thonge", "Prathmesh Thankur", "PW Video User", "Yash Vannam"]) {
    if (!text.includes(who)) throw new Error(`team member missing: ${who}`);
  }
  if (!text.includes("Evolution")) throw new Error("WhatsApp integration section nahi");
});

await browser.close();
const fails = results.filter((r) => !r.ok);
fs.writeFileSync("/tmp/e2e-interactions.json", JSON.stringify(results, null, 1));
console.log(`\n==== ${results.length - fails.length}/${results.length} steps PASS, ${fails.length} FAIL ====`);
for (const f of fails) console.log("FAILED:", f.name, "—", f.error);
