import { test, expect } from "@playwright/test";

async function waitJobDone(request: import("@playwright/test").APIRequestContext, jobId: string, maxMs = 30000) {
  const deadline = Date.now() + maxMs;
  while (Date.now() < deadline) {
    const detail = await (await request.get(`/api/scrape/${jobId}`)).json();
    if (detail.job.status !== "running" && detail.job.status !== "syncing") return detail;
    await new Promise((r) => setTimeout(r, 400));
  }
  throw new Error(`job ${jobId} did not finish within ${maxMs}ms`);
}

test.describe("Google Maps scraper (admin)", () => {
  test("config endpoint reports the configured browser mode", async ({ request }) => {
    const cfg = await (await request.get("/api/scrape/config")).json();
    // tests/sandbox run without OBSCURA_CDP_URL/CHROME_PATH → deterministic demo mode
    expect(cfg.mode).toBe("demo");
    expect(cfg.obscuraConfigured).toBe(false);
  });

  test("POST /api/scrape spawns the worker and results sync into the DB", async ({ request }) => {
    const res = await request.post("/api/scrape", { data: { query: "ribbon blender in Nashik", max: 12 } });
    expect(res.status()).toBe(201);
    const job = await res.json();
    expect(job.status).toBe("running");

    const detail = await waitJobDone(request, job.id);
    expect(detail.job.status).toBe("done");
    expect(detail.job.mode).toBe("demo");
    expect(detail.job.resultCount).toBe(12);
    expect(detail.results.length).toBe(12);
    for (const r of detail.results) {
      expect(r.name).toBeTruthy();
      expect(r.phone).toMatch(/^\d{12}$/);
      expect(r.contactId).toBeNull();
    }

    // validation
    const bad = await request.post("/api/scrape", { data: { query: "" } });
    expect(bad.status()).toBe(400);
    const long = await request.post("/api/scrape", { data: { query: "x".repeat(201) } });
    expect(long.status()).toBe(400);
  });

  test("import results into contacts: source Google Maps, followup note, dedupe, then cleanup", async ({ request }) => {
    const res = await request.post("/api/scrape", { data: { query: "salon in Pune", max: 5 } });
    const job = await res.json();
    await waitJobDone(request, job.id);

    const impRes = await request.post(`/api/scrape/${job.id}/import`, { data: {} });
    const imp = await impRes.json();
    expect(imp.imported).toBe(5);
    expect(imp.contactIds.length).toBe(5);

    // results marked imported and linked to contacts
    const after = await (await request.get(`/api/scrape/${job.id}`)).json();
    expect(after.job.importedCount).toBe(5);
    expect(after.results.every((r: { imported: boolean; contactId: string | null }) => r.imported && r.contactId)).toBeTruthy();

    // contacts exist with source "Google Maps" (baseline has none)
    const list = await (await request.get(`/api/contacts?f=${encodeURIComponent(JSON.stringify({ sources: ["Google Maps"] }))}`)).json();
    expect(list.total).toBe(5);
    // re-import → all duplicates skipped
    const again = await request.post(`/api/scrape/${job.id}/import`, { data: {} });
    expect((await again.json()).error).toContain("Nothing left to import");

    // cleanup — remove imported contacts to restore the 60-contact baseline
    for (const cid of imp.contactIds) {
      await request.delete(`/api/contacts/${cid}`);
    }
    const restored = await (await request.get(`/api/contacts?f=${encodeURIComponent(JSON.stringify({ sources: ["Google Maps"] }))}`)).json();
    expect(restored.total).toBe(0);
  });

  test("scraper UI: admin + mode badges, start scrape, see results, import all", async ({ page, request }) => {
    await page.goto("/scraper");
    // badge koi bhi MANAGER dikhaye — real DB mein do managers (Rohit + PW Video)
    await expect(page.locator('[data-testid="scraper-admin-badge"]')).toContainText(/\(MANAGER\)/);
    await expect(page.locator('[data-testid="scraper-config-badge"]')).toContainText("Demo mode");
    await expect(page.locator('[data-testid="nav-scraper"]')).toBeVisible();
    // jobs table DB ke hisaab se — koi bhi existing job query dikhe
    const jobsBefore = await (await request.get("/api/scrape")).json();
    if (jobsBefore.length > 0) {
      await expect(page.locator('[data-testid="scraper-jobs-table"]')).toContainText(jobsBefore[0].query);
    }

    // empty query error
    await page.click('[data-testid="scraper-start"]');
    await expect(page.locator('[data-testid="scraper-import-msg"]')).toContainText("Search query likho");

    // real run — full suite load ke saath bhi worker sync ke liye generous timeouts
    await page.fill('[data-testid="scraper-query"]', "gym in Nashik");
    await page.selectOption('[data-testid="scraper-max"]', "5");
    await page.click('[data-testid="scraper-start"]');
    await expect(page.locator('[data-testid="scraper-results-panel"]')).toBeVisible({ timeout: 45000 });
    await expect(page.locator('[data-testid="scraper-result-row"]')).toHaveCount(5, { timeout: 60000 });

    // import all → msg + rows marked imported
    await page.click('[data-testid="scraper-import-all"]');
    await expect(page.locator('[data-testid="scraper-import-msg"]')).toContainText("contacts imported", { timeout: 30000 });
    await expect(page.locator('[data-testid="scraper-results-panel"]')).toContainText("in Contacts", { timeout: 30000 });

    // cleanup imported contacts (newest job = this UI run)
    const jobs = await (await request.get("/api/scrape")).json();
    const detail = await (await request.get(`/api/scrape/${jobs[0].id}`)).json();
    for (const r of detail.results) {
      if (r.contactId) await request.delete(`/api/contacts/${r.contactId}`);
    }
  });
});
