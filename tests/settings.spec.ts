import { test, expect } from "@playwright/test";

test.describe("Settings", () => {
  test("WhatsApp Business default labels are listed", async ({ page }) => {
    await page.goto("/settings");
    for (const name of ["New customer", "New order", "Pending payment", "Paid", "Order complete", "Fulfilled", "Returned"]) {
      await expect(page.locator('[data-testid="settings-labels"]')).toContainText(name);
    }
  });

  test("groups can be added and removed", async ({ page }) => {
    await page.goto("/settings");
    await page.fill('[data-testid="new-group-input"]', "PW Test Group");
    await page.click('[data-testid="add-group-btn"]');
    const chip = page.locator('[data-testid="settings-groups"]', { hasText: "PW Test Group" });
    await expect(chip).toBeVisible();

    await page.click('[aria-label="delete-group-PW Test Group"]');
    await expect(page.locator('[data-testid="settings-groups"]')).not.toContainText("PW Test Group");
  });

  test("duplicate group name shows an error", async ({ page }) => {
    await page.goto("/settings");
    // pehli baar add — group exist kare ya na kare, dono OK (pehle se tha to already-exists aayega)
    await page.fill('[data-testid="new-group-input"]', "Dealer Network");
    await page.click('[data-testid="add-group-btn"]');
    await page.waitForTimeout(800);
    // dobara same naam → duplicate error
    await page.fill('[data-testid="new-group-input"]', "Dealer Network");
    await page.click('[data-testid="add-group-btn"]');
    await expect(page.locator('[data-testid="settings-msg"]')).toContainText("already exists");
    // cleanup — group hatao (real DB pe leftover na rahe)
    const del = page.locator('[aria-label="delete-group-Dealer Network"]');
    if (await del.count()) {
      await del.click();
      await page.waitForTimeout(500);
    }
  });

  test("team table shows the Arceus India workspace members", async ({ page }) => {
    await page.goto("/settings");
    await expect(page.locator('[data-testid="settings-team"]')).toBeVisible();
    const rohit = page.locator('[data-testid="team-row-Rohit Thonge"]');
    await expect(rohit).toContainText("MANAGER");
    await expect(rohit).toContainText("Active");
    await expect(page.locator('[data-testid="team-row-Prathmesh Thankur"]')).toContainText("Inactive");
    const rows = await page.locator('[data-testid="team-table"] tbody tr').count();
    expect(rows).toBeGreaterThanOrEqual(11); // real workspace team (12) ya demo (11)
  });

  test("reset demo data button protects real data (skip message)", async ({ page, request }) => {
    const before = await (await request.get("/api/stats")).json();
    await page.goto("/settings");
    await page.click('[data-testid="reseed-btn"]');
    await expect(page.locator('[data-testid="settings-msg"]')).toContainText("Seed skipped", { timeout: 60000 });
    const stats = await (await request.get("/api/stats")).json();
    expect(stats.total).toBe(before.total); // data protected — wipe nahi hua
  });
});
