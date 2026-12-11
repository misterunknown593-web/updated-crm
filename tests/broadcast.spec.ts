import { test, expect } from "@playwright/test";
import { STATUSES } from "../lib/constants";

const NS = STATUSES.length; // 15 statuses — aage status add/remove ho to test khud adjust

async function apiList(request: import("@playwright/test").APIRequestContext, filter: object) {
  const res = await request.get(`/api/contacts?f=${encodeURIComponent(JSON.stringify(filter))}&pageSize=200`);
  return res.json();
}

async function gotoStep2(page: import("@playwright/test").Page) {
  await page.goto("/broadcast");
  await expect(page.locator('[data-testid="wizard-step-1-panel"]')).toBeVisible();
  await page.click('[data-testid="bc-next-number"]');
  await expect(page.locator('[data-testid="wizard-step-2-panel"]')).toBeVisible();
}

test.describe("Create Broadcast wizard — TeleCRM-style", () => {
  test("wizard shows all 4 steps and the WhatsApp sender number", async ({ page }) => {
    await page.goto("/broadcast");
    for (const n of [1, 2, 3, 4]) {
      await expect(page.locator(`[data-testid="wizard-step-${n}"]`)).toBeVisible();
    }
    await expect(page.locator('[data-testid="number-card"]')).toContainText("Arceus India : 917620731156");
  });

  test("step 2: condition builder with New Filter box and field picker", async ({ page }) => {
    await gotoStep2(page);
    await expect(page.locator('[data-testid="cond-tab"]')).toHaveText("New Filter 1");
    await page.click('[data-testid="add-cond-link"]');
    await expect(page.locator('[data-testid="cond-picker"]')).toBeVisible();
    // fields list shows TeleCRM-style fields
    await expect(page.locator('[data-testid="field-row-Lead Status"]')).toBeVisible();
    await expect(page.locator('[data-testid="field-row-Assignee"]')).toBeVisible();
    await expect(page.locator('[data-testid="field-row-Labels"]')).toBeVisible();
    await expect(page.locator('[data-testid="field-row-Groups"]')).toBeVisible();
    // search filters the field list
    await page.fill('[data-testid="cond-search"]', "lead");
    await expect(page.locator('[data-testid="field-row-Lead Status"]')).toBeVisible();
    await expect(page.locator('[data-testid="field-row-Labels"]')).toHaveCount(0);
  });

  test("Lead Status condition: pick values in side panel and apply", async ({ page, request }) => {
    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="field-row-Lead Status"]');
    // side value panel opens
    await expect(page.locator('[data-testid="value-panel-title"]')).toHaveText("Lead Status filter");
    await expect(page.locator('[data-testid="value-count"]')).toHaveText(`Values (0/${NS})`);
    await page.fill('[data-testid="value-search"]', "order");
    await expect(page.locator('[data-testid="value-row-Order placed"]')).toBeVisible();
    await page.click('[data-testid="value-row-Order placed"]');
    await expect(page.locator('[data-testid="value-count"]')).toHaveText(`Values (1/${NS})`);
    await page.click('[data-testid="value-apply"]');
    await expect(page.locator('[data-testid="value-panel"]')).toHaveCount(0);
    // chip shows the selected value with colored dot
    const chip = page.locator('[data-testid="cond-chip-Lead Status"]');
    await expect(chip).toContainText("Is");
    await expect(chip.locator('[data-testid="cond-val-Lead Status-Order placed"]')).toBeVisible();

    const data = await apiList(request, { statuses: ["Order placed"] });
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(data.total));
    await expect(page.locator('[data-testid="select-leads-btn"]')).toContainText(`Select ${data.total} Leads`);
  });

  test("Assignee condition: pick a caller and count matches API", async ({ page, request }) => {
    const team = await (await request.get("/api/team")).json();
    const manoj = team.find((m: { name: string; id: string }) => m.name === "Manoj Jadhav");
    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="field-row-Assignee"]');
    await expect(page.locator('[data-testid="value-panel-title"]')).toHaveText("Assignee filter");
    // team size DB ke hisaab se (real = 11 active, demo = 10) — count pattern match karo
    await expect(page.locator('[data-testid="value-count"]')).toHaveText(/^Values \(0\/\d+\)$/);
    await page.click('[data-testid="value-row-Manoj Jadhav"]');
    await page.click('[data-testid="value-apply"]');
    const chip = page.locator('[data-testid="cond-chip-Assignee"]');
    await expect(chip).toContainText("Is");
    await expect(chip.locator('[data-testid="cond-val-Assignee-Manoj Jadhav"]')).toBeVisible();
    const data = await apiList(request, { assigneeIds: [manoj.id] });
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(data.total));
  });

  test("Select All + search inside value panel, multiple values collapse to +N", async ({ page, request }) => {
    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="field-row-Lead Status"]');
    await page.check('[data-testid="value-select-all"]');
    await expect(page.locator('[data-testid="value-count"]')).toHaveText(`Values (${NS}/${NS})`);
    await page.click('[data-testid="value-apply"]');
    const chip = page.locator('[data-testid="cond-chip-Lead Status"]');
    await expect(chip).toContainText(`+${NS - 2} ^`); // 15 values → show 2 pills + +13
    const data = await apiList(request, {});
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(data.total));

    // remove condition clears everything
    await page.click('[data-testid="cond-remove-Lead Status"]');
    await expect(page.locator('[data-testid="cond-chip-Lead Status"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(data.total));
  });

  test("Labels condition uses WhatsApp Business labels", async ({ page, request }) => {
    const labels = await (await request.get("/api/labels")).json();
    const pendingPayment = labels.find((l: { name: string }) => l.name === "Pending payment");
    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="cond-quick-Labels"]');
    await expect(page.locator('[data-testid="value-panel-title"]')).toHaveText("Labels filter");
    await page.click('[data-testid="value-row-Pending payment"]');
    await page.click('[data-testid="value-apply"]');
    await expect(page.locator('[data-testid="cond-val-Labels-Pending payment"]')).toBeVisible();
    // real DB mein labelled contacts 0 ho sakte hain — count consistency hi check karo
    const byLabel = await apiList(request, { labels: [pendingPayment.id] });
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(byLabel.total));
  });

  test("Recent chats boolean chip and WhatsApp Saved preset", async ({ page, request }) => {
    const recent = await apiList(request, { recentChats: true });
    const saved = await apiList(request, { saved: "saved" });
    expect(recent.total).toBeGreaterThanOrEqual(1);

    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="cond-quick-Recent chats"]');
    const chip = page.locator('[data-testid="cond-chip-Recent chats"]');
    await expect(chip).toBeVisible();
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(recent.total));

    // remove and use the view preset dropdown ("Whatsapp broadcast" = saved contacts)
    await page.click('[data-testid="cond-remove-Recent chats"]');
    await page.selectOption('[data-testid="view-select"]', "broadcast");
    await expect(page.locator('[data-testid="cond-chip-WhatsApp Saved"]')).toBeVisible();
    await expect(page.locator('[data-testid="cond-val-WhatsApp Saved-Contacts"]')).toBeVisible();
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(saved.total));
  });

  test("full send flow: filters → Select N Leads → template → confirmation → campaign", async ({ page, request }) => {
    // real DB (15.5k contacts) pe poora "unsaved" blast test ko hang kar deta —
    // chhota bounded status use karo jo 8+ leads de (orderIndex 7 → deterministic fail)
    const batch = await apiList(request, { statuses: ["Loan process"] });
    expect(batch.total).toBeGreaterThanOrEqual(8);

    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="cond-quick-WhatsApp Saved"]');
    await page.click('[data-testid="value-row-Unsaved"]');
    await page.click('[data-testid="value-apply"]');
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="field-row-Lead Status"]');
    await page.click('[data-testid="value-row-Loan process"]');
    await page.click('[data-testid="value-apply"]');
    await expect(page.locator('[data-testid="bc-count"]')).toHaveText(String(batch.total));

    await page.click('[data-testid="select-leads-btn"]');
    await expect(page.locator('[data-testid="wizard-step-3-panel"]')).toBeVisible();

    // template step: load Price Follow-up (seed template), variables render in preview
    await page.click('[data-testid="template-card-Price Follow-up"]');
    await expect(page.locator('[data-testid="bc-message"]')).toHaveValue(/Hello \{\{name\}\}/);
    await page.click('[data-testid="var-chip-phone"]');
    await expect(page.locator('[data-testid="bc-message"]')).toHaveValue(/\{\{phone\}\}/);
    const firstName = batch.contacts[0].name;
    await expect(page.locator('[data-testid="bc-preview"]')).toContainText(firstName);
    await expect(page.locator('[data-testid="bc-preview"]')).not.toContainText("{{name}}");

    await page.click('[data-testid="template-next"]');
    await expect(page.locator('[data-testid="wizard-step-4-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="confirm-recipients"]')).toContainText(`${batch.total} leads`);
    await expect(page.locator('[data-testid="confirm-summary"]')).toContainText("Lead Status Is: Loan process");

    await page.fill('[data-testid="bc-campaign-name"]', `PW Wizard Blast ${Date.now()}`);
    const campaignName = await page.inputValue('[data-testid="bc-campaign-name"]');
    await page.click('[data-testid="confirm-send"]');

    // redirected to campaign detail once sending completes
    await page.waitForURL(/\/campaigns\//, { timeout: 90000 });
    await expect(page.locator('[data-testid="campaign-title"]')).toHaveText(campaignName);
    await expect(page.locator('[data-testid="campaign-total"]')).toHaveText(String(batch.total));

    const sent = Number(await page.locator('[data-testid="campaign-sent"]').textContent());
    const failed = Number(await page.locator('[data-testid="campaign-failed"]').textContent());
    expect(sent + failed).toBe(batch.total);
    expect(failed).toBeGreaterThanOrEqual(1);

    await expect(page.locator('[data-testid="message-row"]')).toHaveCount(batch.total);
    expect(await page.locator('a.wa-btn[href^="https://wa.me/"]').count()).toBe(batch.total);

    await page.goto("/campaigns");
    const row = page.locator('[data-testid="campaign-row"]', { hasText: campaignName });
    await expect(row.first()).toContainText("Completed");
  });

  test("back navigation keeps context between steps", async ({ page }) => {
    await gotoStep2(page);
    await page.click('[data-testid="add-cond-link"]');
    await page.click('[data-testid="field-row-Lead Status"]');
    await page.check('[data-testid="value-select-all"]');
    await page.click('[data-testid="value-apply"]');
    await page.click('[data-testid="select-leads-btn"]');
    await expect(page.locator('[data-testid="wizard-step-3-panel"]')).toBeVisible();
    await page.click('[data-testid="bc-back-template"]');
    await expect(page.locator('[data-testid="wizard-step-2-panel"]')).toBeVisible();
    // condition is still there
    await expect(page.locator('[data-testid="cond-chip-Lead Status"]')).toBeVisible();
    await page.click('[data-testid="bc-back-leads"]');
    await expect(page.locator('[data-testid="wizard-step-1-panel"]')).toBeVisible();
  });
});
