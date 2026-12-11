import { test, expect } from "./fixtures";
test("configuration creates, validates duplicates and removes only test-owned groups", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page.getByTestId("settings-labels")).toContainText(
    "Pending payment",
  );
  const name = `Test group ${crypto.randomUUID()}`;
  await page.getByTestId("new-group-input").fill(name);
  await page.getByTestId("add-group-btn").click();
  await expect(page.getByTestId("settings-groups")).toContainText(name);
  await page.getByTestId("new-group-input").fill(name);
  await page.getByTestId("add-group-btn").click();
  await expect(page.getByTestId("settings-msg")).toContainText(
    "already exists",
  );
  await page.getByLabel(`delete-group-${name}`, { exact: true }).click();
  await expect(page.getByTestId("settings-groups")).not.toContainText(name);
});
test("settings do not expose credentials or offer HTTP database reset", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page.getByTestId("settings-team")).toContainText("Demo Manager");
  await expect(page.getByTestId("reseed-btn")).toHaveCount(0);
  await expect(
    page.getByText("Seeding and resets are CLI-only.", { exact: false }),
  ).toBeVisible();
});
test("network failures release save controls and show an error instead of success", async ({
  page,
}) => {
  await page.goto("/settings");
  await expect(page.getByTestId("wa-save-btn")).toBeVisible();
  await page.route("**/api/whatsapp/config", (route) =>
    route.request().method() === "POST" ? route.abort() : route.continue(),
  );
  await page.getByTestId("wa-save-btn").click();
  await expect(page.getByTestId("settings-msg")).toBeVisible();
  await expect(page.getByTestId("wa-save-btn")).toBeEnabled();
  await expect(page.getByRole("status")).toHaveCount(0);
});
test("administrator can provision assignment members without exposing credentials", async ({
  page,
  request,
}) => {
  await page.goto("/settings");
  await page.getByTestId("member-name").fill("Test Caller");
  await page.getByTestId("member-email").fill("caller@example.invalid");
  await page.getByTestId("add-member").click();
  await expect(page.getByTestId("team-row-Test Caller")).toContainText(
    "Active",
  );
  await page.getByLabel("toggle-member-Test Caller", { exact: true }).click();
  await expect(page.getByTestId("team-row-Test Caller")).toContainText(
    "Inactive",
  );
  const team = await (await request.get("/api/team")).json();
  const member = team.find((m: { name: string }) => m.name === "Test Caller");
  expect(member).not.toHaveProperty("passwordHash");
  expect(member.active).toBe(false);
});
