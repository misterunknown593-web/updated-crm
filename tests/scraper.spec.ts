import { test, expect } from "./fixtures";
test("demo jobs are explicit, imports honor assignee and normalized deduplication", async ({
  request,
}) => {
  expect((await (await request.get("/api/scrape/config")).json()).mode).toBe(
    "demo",
  );
  const team = await (await request.get("/api/team")).json();
  const assignee = team.find((m: { name: string }) => m.name === "Demo Caller");
  const job = await (
    await request.post("/api/scrape", {
      data: { query: "Synthetic machinery", max: 5 },
    })
  ).json();
  expect(job.mode).toBe("demo");
  const result = await (
    await request.post(`/api/scrape/${job.id}/import`, {
      data: { assigneeId: assignee.id },
    })
  ).json();
  expect(result.imported).toBe(5);
  const contact = await (
    await request.get(`/api/contacts/${result.contactIds[0]}`)
  ).json();
  expect(contact.assigneeId).toBe(assignee.id);
  expect(contact.source).toBe("Demo scraper");
  expect(contact.followUps).toHaveLength(1);
  expect(
    (await request.post(`/api/scrape/${job.id}/import`, { data: {} })).status(),
  ).toBe(409);
  const again = await (
    await request.post("/api/scrape", {
      data: { query: "Same demo phones", max: 5 },
    })
  ).json();
  const duplicate = await (
    await request.post(`/api/scrape/${again.id}/import`, { data: {} })
  ).json();
  expect(duplicate.imported).toBe(0);
  expect(duplicate.skippedDuplicates).toBe(5);
});
test("rejects out-of-job selected IDs and invalid queries", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/scrape", { data: { query: "", max: 5 } })
    ).status(),
  ).toBe(400);
  expect(
    (
      await request.post("/api/scrape", { data: { query: "x", max: 9999 } })
    ).status(),
  ).toBe(400);
  const job = await (
    await request.post("/api/scrape", { data: { query: "One", max: 5 } })
  ).json();
  expect(
    (
      await request.post(`/api/scrape/${job.id}/import`, {
        data: { resultIds: ["foreign-id"] },
      })
    ).status(),
  ).toBe(400);
});
test("scraper UI submits chosen assignee and clears selections after import", async ({
  page,
}) => {
  await page.goto("/scraper");
  await page.getByTestId("scraper-query").fill("Synthetic demo");
  await page.getByTestId("scraper-max").selectOption("5");
  await page.getByTestId("scraper-start").click();
  await expect(page.getByTestId("scraper-result-row")).toHaveCount(5);
  await page
    .getByTestId("scraper-assignee")
    .selectOption({ label: "Demo Caller (CALLER)" });
  await page.locator("input[type=checkbox]").first().check();
  const submitted = page.waitForRequest(
    (r) => r.url().endsWith("/import") && r.method() === "POST",
  );
  await page.getByTestId("scraper-import-selected").click();
  expect((await submitted).postDataJSON().assigneeId).toBeTruthy();
  await expect(page.getByTestId("scraper-import-msg")).toContainText(
    "1 contacts imported",
  );
  await expect(page.getByTestId("scraper-results-panel")).toHaveCount(0);
});
test("start network errors do not leave the start button disabled", async ({
  page,
}) => {
  await page.goto("/scraper");
  await page.route("**/api/scrape", (route) =>
    route.request().method() === "POST"
      ? route.fulfill({
          status: 502,
          contentType: "text/html",
          body: "Bad gateway",
        })
      : route.continue(),
  );
  await page.getByTestId("scraper-query").fill("Fail safely");
  await page.getByTestId("scraper-start").click();
  await expect(page.getByTestId("scraper-import-msg")).toContainText("502");
  await expect(page.getByTestId("scraper-start")).toBeEnabled();
});
test("switching jobs discards late detail responses and checked IDs", async ({
  page,
  request,
}) => {
  const first = await (
    await request.post("/api/scrape", {
      data: { query: "First delayed job", max: 5 },
    })
  ).json();
  const second = await (
    await request.post("/api/scrape", {
      data: { query: "Second current job", max: 5 },
    })
  ).json();
  let release: () => void = () => {};
  const delayed = new Promise<void>((resolve) => {
    release = resolve;
  });
  let captured: () => void = () => {};
  const started = new Promise<void>((resolve) => {
    captured = resolve;
  });
  await page.route(`**/api/scrape/${first.id}`, async (route) => {
    captured();
    await delayed;
    await route.continue().catch(() => {});
  });
  await page.goto("/scraper");
  await page.getByTestId(`scraper-open-results-${first.id}`).click();
  await started;
  await page.getByTestId(`scraper-open-results-${second.id}`).click();
  await expect(page.getByTestId("scraper-results-panel")).toContainText(
    "Second current job",
  );
  await expect(page.getByTestId("scraper-result-row")).toHaveCount(5);
  release();
  await expect(page.getByTestId("scraper-results-panel")).not.toContainText(
    "Synthetic business 1 — First delayed job",
  );
  await page.locator("input[type=checkbox]").first().check();
  await page.getByTestId(`scraper-open-results-${first.id}`).click();
  await expect(page.getByTestId("scraper-import-selected")).toHaveCount(0);
});
