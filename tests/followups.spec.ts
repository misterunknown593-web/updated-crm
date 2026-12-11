import { test, expect } from "./fixtures";

test.describe("Follow-ups log", () => {
  test("page lists follow-ups with caller chips and search", async ({
    page,
    request,
  }) => {
    const all = await (await request.get("/api/followups")).json();
    expect(all.length).toBeGreaterThanOrEqual(60); // real DB: 7k followups, API take=200
    await page.goto("/followups");
    await expect(
      page.locator('[data-testid="followup-row"]').first(),
    ).toBeVisible();
    await expect(page.locator('[data-testid="followup-row"]')).toHaveCount(
      all.length,
      { timeout: 20000 },
    );

    // caller chip narrows to that member's follow-ups — DB jisme member ho wahi use karo
    const withMember = all.filter(
      (f: { member: { id: string; name: string } | null }) => f.member?.id,
    );
    if (withMember.length > 0) {
      const first = withMember[0];
      const memberName = first.member.name;
      const memberCount = all.filter(
        (f: { member: { id: string } | null }) =>
          f.member?.id === first.member.id,
      ).length;
      await page.click(`[data-testid="fu-caller-${memberName}"]`);
      await expect(page.locator('[data-testid="followup-row"]')).toHaveCount(
        memberCount,
        { timeout: 20000 },
      );
      // reset caller filter
      await page.click('[data-testid="fu-caller-all"]');
    }

    // search filters by contact name — first followup ke contact ka naam use karo
    const probeName = all[0]?.contact?.name?.split(" ")[0];
    if (probeName) {
      await page.fill('[data-testid="followup-search"]', probeName);
      await page.waitForTimeout(1200);
      const rows = await page.locator('[data-testid="followup-row"]').count();
      expect(rows).toBeGreaterThan(0);
      expect(rows).toBeLessThanOrEqual(all.length);
    }
  });

  test("sidebar has the Follow-ups nav item", async ({ page }) => {
    await page.goto("/followups");
    await expect(page.locator('[data-testid="nav-follow-ups"]')).toBeVisible();
  });
});
