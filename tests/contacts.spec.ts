import { test, expect } from "./fixtures";

const PAGE_SIZE = 100; // contacts page fetches pageSize=100 — rows shown = min(total, PAGE_SIZE)
const shown = (total: number) => Math.min(total, PAGE_SIZE);

async function apiTotal(
  request: import("@playwright/test").APIRequestContext,
  filter: object,
): Promise<number> {
  const res = await request.get(
    `/api/contacts?f=${encodeURIComponent(JSON.stringify(filter))}&pageSize=1`,
  );
  const data = await res.json();
  return data.total as number;
}

async function firstContact(
  request: import("@playwright/test").APIRequestContext,
) {
  const res = await request.get(`/api/contacts?pageSize=1`);
  const data = await res.json();
  return data.contacts[0] as { name: string; phone: string };
}

test.describe("Contacts — WhatsApp-style filters", () => {
  test("all filters render with WhatsApp names", async ({ page, request }) => {
    await page.goto("/contacts");
    await expect(
      page.locator('[data-testid="filter-recent-chats"]'),
    ).toHaveText(/Recent chats/);
    await expect(
      page.locator('[data-testid="filter-contacts-chip"]'),
    ).toHaveText("Contacts");
    await expect(
      page.locator('[data-testid="filter-unsaved-chip"]'),
    ).toHaveText("Unsaved");
    // groups/labels DB ke hisaab se — chips wahi dikhne chahiye jo exist karte hain
    const groups = await (await request.get("/api/groups")).json();
    const labels = await (await request.get("/api/labels")).json();
    expect(Array.isArray(groups)).toBeTruthy();
    expect(labels.length).toBeGreaterThanOrEqual(7); // WA default labels seeded
    await expect(
      page.locator('[data-testid="filter-label-Pending payment"]'),
    ).toBeVisible();
    await expect(
      page.locator('[data-testid="filter-status-Order placed"]'),
    ).toBeVisible();
    const firstGroupChip = page
      .locator('[data-testid^="filter-group-"]')
      .first();
    if (groups.length > 0) await expect(firstGroupChip).toBeVisible();
  });

  test("search narrows to matching contacts", async ({ page, request }) => {
    const c = await firstContact(request);
    await page.goto("/contacts");
    await page.fill('[data-testid="contact-search"]', c.name);
    await page.waitForTimeout(1200);
    const rows = page.locator('[data-testid="contact-row"]');
    await expect(rows.first()).toContainText(c.name, { timeout: 20000 });
    const count = await rows.count();
    expect(count).toBeGreaterThanOrEqual(1);
  });

  test("status filter matches API count", async ({ page, request }) => {
    const expected = await apiTotal(request, { statuses: ["Order placed"] });
    await page.goto("/contacts");
    await page.click('[data-testid="filter-status-Order placed"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(expected),
      { timeout: 20000 },
    );
    await expect(page.locator(".page-sub")).toContainText(
      `${expected} contacts matched`,
    );
  });

  test("WhatsApp label filter matches API count", async ({ page, request }) => {
    const labels = await (await request.get("/api/labels")).json();
    const label = labels.find(
      (l: { name: string }) => l.name === "Pending payment",
    );
    const apiCount = await apiTotal(request, { labels: [label.id] });
    const allTotal = await apiTotal(request, {});
    await page.goto("/contacts");
    await page.click('[data-testid="filter-label-Pending payment"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(apiCount),
      { timeout: 20000 },
    );
    expect(allTotal).toBeGreaterThanOrEqual(apiCount);
  });

  test("group filter matches API count", async ({ page, request }) => {
    const groups = await (await request.get("/api/groups")).json();
    test.skip(
      groups.length === 0,
      "DB mein koi group nahi (real data import groups nahi banata)",
    );
    const group = groups[0];
    const apiCount = await apiTotal(request, { groupIds: [group.id] });
    await page.goto("/contacts");
    await page.click(`[data-testid="filter-group-${group.name}"]`);
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(apiCount),
      { timeout: 20000 },
    );
  });

  test("Contacts / Unsaved quick chips filter by saved state", async ({
    page,
    request,
  }) => {
    const savedCount = await apiTotal(request, { saved: "saved" });
    const unsavedCount = await apiTotal(request, { saved: "unsaved" });
    await page.goto("/contacts");
    await page.click('[data-testid="filter-contacts-chip"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(savedCount),
      { timeout: 20000 },
    );
    await page.click('[data-testid="filter-unsaved-chip"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(unsavedCount),
      { timeout: 20000 },
    );
    await expect(page.locator(".page-sub")).toContainText(
      `${unsavedCount} contacts matched`,
    );
  });

  test("Recent chats chip shows only recently messaged contacts", async ({
    page,
    request,
  }) => {
    const expected = await apiTotal(request, { recentChats: true });
    await page.goto("/contacts");
    await page.click('[data-testid="filter-recent-chats"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(expected),
      { timeout: 20000 },
    );
    await expect(page.locator(".page-sub")).toContainText(
      `${expected} contacts matched`,
    );
  });

  test("clear filters resets everything", async ({ page, request }) => {
    const total = await apiTotal(request, {});
    await page.goto("/contacts");
    await page.click('[data-testid="filter-status-Order placed"]');
    await expect(page.locator('[data-testid="clear-filters"]')).toBeVisible();
    await page.click('[data-testid="clear-filters"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(total),
      { timeout: 20000 },
    );
    await expect(page.locator('[data-testid="clear-filters"]')).toHaveCount(0);
  });

  test("add → edit → delete a contact via modal", async ({ page }) => {
    await page.goto("/contacts");
    await page.click('[data-testid="add-contact-btn"]');
    await page.fill('[data-testid="input-name"]', "Test Person PW");
    await page.fill('[data-testid="input-phone"]', "919999000002");
    await page.fill('[data-testid="input-company"]', "PW Industries");
    await page.click('[data-testid="form-label-Order complete"]');
    await page.click('[data-testid="save-contact"]');
    await expect(page.locator(".modal")).toHaveCount(0);

    const row = page.locator('[data-testid="contact-row"]', {
      hasText: "Test Person PW",
    });
    await expect(row).toBeVisible({ timeout: 20000 });
    await expect(row).toContainText("Order complete");

    // edit
    await row.locator('[aria-label="edit-Test Person PW"]').click();
    await page.fill('[data-testid="input-name"]', "Test Person Edited");
    await page.click('[data-testid="save-contact"]');
    await expect(page.locator(".modal")).toHaveCount(0);
    await expect(
      page.locator('[data-testid="contact-row"]', {
        hasText: "Test Person Edited",
      }),
    ).toBeVisible();

    // delete
    const edited = page.locator('[data-testid="contact-row"]', {
      hasText: "Test Person Edited",
    });
    await edited.locator('[aria-label="delete-Test Person Edited"]').click();
    await expect(
      page.locator('[data-testid="contact-row"]', {
        hasText: "Test Person Edited",
      }),
    ).toHaveCount(0);
  });

  test("duplicate phone shows validation error", async ({ page, request }) => {
    const c = await firstContact(request);
    await page.goto("/contacts");
    await page.click('[data-testid="add-contact-btn"]');
    await page.fill('[data-testid="input-name"]', "Duplicate Test");
    await page.fill('[data-testid="input-phone"]', c.phone);
    await page.click('[data-testid="save-contact"]');
    await expect(page.locator('[data-testid="form-error"]')).toContainText(
      "already exists",
    );
    await page.click('[aria-label="Close"]');
  });

  test("CSV export downloads a file", async ({ page }) => {
    await page.goto("/contacts");
    const downloadPromise = page.waitForEvent("download");
    await page.click('[data-testid="export-csv"]');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe("arceus-contacts.csv");
  });

  test("assignee filter chip matches API count", async ({ page, request }) => {
    const team = await (await request.get("/api/team")).json();
    const manoj = team.find((m: { name: string }) => m.name === "Demo Caller");
    const apiCount = await apiTotal(request, { assigneeIds: [manoj.id] });
    expect(apiCount).toBeGreaterThan(0);
    await page.goto("/contacts");
    await page.click('[data-testid="filter-assignee-Demo Caller"]');
    await expect(page.locator('[data-testid="contact-row"]')).toHaveCount(
      shown(apiCount),
      { timeout: 20000 },
    );
    await expect(page.locator(".page-sub")).toContainText(
      `${apiCount} contacts matched`,
    );
  });

  test("assign an assignee via edit modal and see it in the table", async ({
    page,
    request,
  }) => {
    const team = await (await request.get("/api/team")).json();
    const pooja = team.find((m: { name: string }) => m.name === "Demo Manager");
    // real lead ko mutate na karein — temp contact banao, uspe assign karo, phir delete
    await page.goto("/contacts");
    await page.click('[data-testid="add-contact-btn"]');
    await page.fill('[data-testid="input-name"]', "PW Assign Bot");
    await page.fill('[data-testid="input-phone"]', "919999000003");
    await page.click('[data-testid="save-contact"]');
    await expect(page.locator(".modal")).toHaveCount(0);
    await page.click('[aria-label="edit-PW Assign Bot"]');
    await page.selectOption('[data-testid="input-assignee"]', pooja.id);
    await page.click('[data-testid="save-contact"]');
    await expect(page.locator(".modal")).toHaveCount(0);
    await expect(
      page.locator('[data-testid="assignee-cell-PW Assign Bot"]'),
    ).toContainText("Demo Manager");
    // cleanup
    await page.locator('[aria-label="delete-PW Assign Bot"]').click();
    await expect(
      page.locator('[data-testid="contact-row"]', { hasText: "PW Assign Bot" }),
    ).toHaveCount(0);
  });

  test("add a follow-up note from the edit modal", async ({ page }) => {
    // temp contact — real lead ki timeline mein test note na jaye
    await page.goto("/contacts");
    await page.click('[data-testid="add-contact-btn"]');
    await page.fill('[data-testid="input-name"]', "PW Note Bot");
    await page.fill('[data-testid="input-phone"]', "919999000004");
    await page.click('[data-testid="save-contact"]');
    await expect(page.locator(".modal")).toHaveCount(0);
    await page.click('[aria-label="edit-PW Note Bot"]');
    await page.fill(
      '[data-testid="followup-note"]',
      "PW test: call kiya, quotation bhej diya",
    );
    await page.click('[data-testid="followup-add"]');
    await expect(
      page.locator('[data-testid="followup-list"]').first(),
    ).toContainText("call kiya, quotation bhej diya", { timeout: 20000 });
    await page.click('[aria-label="Close"]');
    await page.locator('[aria-label="delete-PW Note Bot"]').click();
    await expect(
      page.locator('[data-testid="contact-row"]', { hasText: "PW Note Bot" }),
    ).toHaveCount(0);
  });
});
