import { test, expect } from "@playwright/test";

type Stats = {
  total: number;
  saved: number;
  newLeads: number;
  customers: number;
  messagesSent: number;
  byStatus: Record<string, number>;
  recentCampaigns: { id: string; name: string }[];
};

async function getStats(request: import("@playwright/test").APIRequestContext): Promise<Stats> {
  return (await (await request.get("/api/stats")).json()) as Stats;
}

test.describe("Dashboard", () => {
  test("KPI cards show live numbers", async ({ page, request }) => {
    const stats = await getStats(request);
    await page.goto("/");
    await expect(page.locator('[data-testid="kpi-total"] .kpi-num')).toHaveText(String(stats.total));
    await expect(page.locator('[data-testid="kpi-leads"] .kpi-num')).toHaveText(String(stats.newLeads));
    await expect(page.locator('[data-testid="kpi-customers"] .kpi-num')).toHaveText(String(stats.customers));
    await expect(page.locator('[data-testid="kpi-messages"] .kpi-num')).toHaveText(String(stats.messagesSent));
  });

  test("source bars render for every source", async ({ page }) => {
    await page.goto("/");
    for (const source of ["Website", "WhatsApp", "Facebook", "Referral", "Google Ads", "Walk-in"]) {
      await expect(page.locator(".bar-label", { hasText: source })).toBeVisible();
    }
  });

  test("sidebar navigation works", async ({ page }) => {
    await page.goto("/");
    await page.click('[data-testid="nav-contacts"]');
    await expect(page).toHaveURL(/\/contacts/);
    await expect(page.locator("h1")).toHaveText("Contacts");
    await page.click('[data-testid="nav-broadcast"]');
    await expect(page).toHaveURL(/\/broadcast/);
    await expect(page.locator('[data-testid="wizard-step-1-panel"]')).toBeVisible();
    await page.click('[data-testid="nav-dashboard"]');
    await expect(page).toHaveURL(/\/$/);
  });

  test("recent campaigns list matches the API", async ({ page, request }) => {
    const stats = await getStats(request);
    await page.goto("/");
    if (stats.recentCampaigns.length > 0) {
      await expect(page.locator("text=" + stats.recentCampaigns[0].name).first()).toBeVisible();
    }
  });
});
