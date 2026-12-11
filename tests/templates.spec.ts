import { test, expect } from "./fixtures";

test.describe("Templates", () => {
  test("seeded templates render with WhatsApp-style variables", async ({
    page,
  }) => {
    await page.goto("/templates");
    // pehla card visible ka wait (auto-wait) — uske baad count (warna data load se pehle count=0)
    await expect(
      page.locator('[data-testid="template-card"]').first(),
    ).toBeVisible({ timeout: 20000 });
    const count = await page.locator('[data-testid="template-card"]').count();
    expect(count).toBeGreaterThanOrEqual(4); // seed-templates.mjs se 5 starter templates
    await expect(page.locator("text=Price Follow-up")).toBeVisible();
    await expect(page.locator("text=Order Confirmation")).toBeVisible();
  });

  test("create template with variable chip → edit → delete", async ({
    page,
  }) => {
    await page.goto("/templates");
    await page.click('[data-testid="add-template-btn"]');
    await page.fill('[data-testid="template-name-input"]', "PW Follow-up");
    await page.selectOption('[data-testid="template-category"]', "Sales");
    await page.fill('[data-testid="template-body-input"]', "Hi ");
    await page.click('[data-testid="template-var-name"]');
    await page.fill(
      '[data-testid="template-body-input"]',
      "Hi {{name}}, shall we proceed with the order?",
    );
    await page.click('[data-testid="save-template"]');
    await expect(page.locator(".modal")).toHaveCount(0);

    const card = page.locator('[data-testid="template-card"]', {
      hasText: "PW Follow-up",
    });
    await expect(card).toBeVisible();
    await expect(card).toContainText("Hi {{name}}, shall we proceed");

    // edit
    await card.locator('[data-testid="edit-template-PW Follow-up"]').click();
    await page.fill('[data-testid="template-name-input"]', "PW Follow-up v2");
    await page.click('[data-testid="save-template"]');
    await expect(page.locator(".modal")).toHaveCount(0);
    await expect(
      page.locator('[data-testid="template-card"]', {
        hasText: "PW Follow-up v2",
      }),
    ).toBeVisible();

    // delete
    await page
      .locator('[data-testid="delete-template-PW Follow-up v2"]')
      .click();
    await expect(
      page.locator('[data-testid="template-card"]', {
        hasText: "PW Follow-up",
      }),
    ).toHaveCount(0);
  });
});
