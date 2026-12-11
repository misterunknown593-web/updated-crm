import { test, expect } from "./fixtures";
test("four-step broadcast simulates delivery and records an inspectable campaign", async ({
  page,
  request,
}) => {
  await page.goto("/broadcast");
  await expect(page.getByTestId("number-card")).toContainText("demo");
  await page.getByTestId("bc-next-number").click();
  await page.getByTestId("broadcast-status").selectOption("Order placed");
  await expect(page.getByTestId("bc-count")).toHaveText("4");
  await page.getByTestId("select-leads-btn").click();
  await page.getByTestId("template-card-Price Follow-up").click();
  await expect(page.getByTestId("bc-message")).toHaveValue(
    /Hello \{\{name\}\}/,
  );
  await expect(page.getByTestId("bc-preview")).not.toContainText("{{name}}");
  await page.getByTestId("template-next").click();
  await page.getByTestId("bc-campaign-name").fill("Regression demo campaign");
  await page.getByTestId("confirm-send").click();
  await page.waitForURL(/\/campaigns\//);
  await expect(page.getByTestId("campaign-title")).toHaveText(
    "Regression demo campaign",
  );
  await expect(page.getByTestId("campaign-sent")).toHaveText("4");
  await expect(page.getByTestId("campaign-failed")).toHaveText("0");
  const id = page.url().split("/").pop();
  expect((await request.post(`/api/campaigns/${id}/run`)).status()).toBe(409);
});
test("campaign claims are idempotent under concurrent run requests", async ({
  request,
}) => {
  const contact = (await (await request.get("/api/contacts?pageSize=1")).json())
    .contacts[0];
  const c = await (
    await request.post("/api/campaigns", {
      data: {
        name: "Concurrent",
        message: "Hello {{name}}",
        contactIds: [contact.id],
      },
    })
  ).json();
  const responses = await Promise.all([
    request.post(`/api/campaigns/${c.id}/run`),
    request.post(`/api/campaigns/${c.id}/run`),
  ]);
  expect(responses.map((r) => r.status()).sort()).toEqual([200, 409]);
  const campaign = await (await request.get(`/api/campaigns/${c.id}`)).json();
  expect(campaign.sentCount).toBe(1);
  expect(campaign.messages).toHaveLength(1);
});
