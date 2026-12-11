import { test, expect } from "./fixtures";
test("dashboard displays live aggregates and working navigation", async ({
  page,
  request,
}) => {
  const stats = await (await request.get("/api/stats")).json();
  await page.goto("/");
  await expect(page.locator('[data-testid="kpi-total"] .kpi-num')).toHaveText(
    String(stats.total),
  );
  await expect(page.locator('[data-testid="kpi-leads"] .kpi-num')).toHaveText(
    String(stats.newLeads),
  );
  for (const name of Object.keys(stats.bySource))
    await expect(page.locator(".bar-label", { hasText: name })).toBeVisible();
  for (const [id, heading] of [
    ["contacts", "Contacts"],
    ["templates", "Templates"],
    ["settings", "Settings"],
  ]) {
    await page.getByTestId(`nav-${id}`).click();
    await expect(page.locator("h1")).toHaveText(heading);
  }
});
