import { test, expect } from "./fixtures";
import { request as client } from "@playwright/test";
test("demo is default; tests cannot enable a real gateway or return gateway keys", async ({
  request,
}) => {
  const config = await (await request.get("/api/whatsapp/config")).json();
  expect(config.mode).toBe("demo");
  expect(config).not.toHaveProperty("evolutionKey");
  expect(config).not.toHaveProperty("openwaKey");
  expect(
    (
      await request.post("/api/whatsapp/config", {
        data: { mode: "evolution", evolutionUrl: "http://127.0.0.1:9" },
      })
    ).status(),
  ).toBe(403);
  expect(
    (
      await request.post("/api/whatsapp/config", { data: { mode: "bogus" } })
    ).status(),
  ).toBe(400);
  const send = await (
    await request.post("/api/whatsapp/test-send", {
      data: { phone: "+919999000001" },
    })
  ).json();
  expect(send.simulated).toBe(true);
  expect(send.id).toMatch(/^DEMO-/);
});
test("webhook independently authenticates and deduplicates inbound messages", async ({
  baseURL,
  request,
}) => {
  const contact = (await (await request.get("/api/contacts?pageSize=1")).json())
    .contacts[0];
  const before = await (await request.get("/api/followups")).json();
  const anonymous = await client.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  try {
    const data = {
      event: "MESSAGES_UPSERT",
      instance: "test",
      data: {
        key: {
          id: "unique-message",
          remoteJid: `${contact.phone.slice(1)}@s.whatsapp.net`,
          fromMe: false,
        },
        message: { conversation: "Inbound regression note" },
      },
    };
    expect(
      (await anonymous.post("/api/whatsapp/webhook", { data })).status(),
    ).toBe(401);
    for (let i = 0; i < 2; i++)
      expect(
        (
          await anonymous.post("/api/whatsapp/webhook", {
            headers: {
              Authorization: `Bearer ${process.env.WHATSAPP_WEBHOOK_SECRET}`,
            },
            data,
          })
        ).ok(),
      ).toBeTruthy();
    const after = await (await request.get("/api/followups")).json();
    expect(after.length).toBe(before.length + 1);
    expect(
      after.filter(
        (r: { note: string }) => r.note === "Inbound regression note",
      ),
    ).toHaveLength(1);
  } finally {
    await anonymous.dispose();
  }
});
