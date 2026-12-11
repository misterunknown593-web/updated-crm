import { test, expect } from "@playwright/test";
import http from "node:http";
import type { AddressInfo } from "node:net";

// In-test mock gateways so the real provider clients (lib/whatsapp.ts) are
// exercised over HTTP without any actual WhatsApp service. workers:1 → the
// stored-config test cannot race other specs, and it always resets config.
type MockHandle = { url: string; state: { seq: number; failNumbers: Set<string>; evoState: string; owaStatus: string }; close(): Promise<void> };

async function startMock(kind: "evolution" | "openwa", failNumber = "919812345602"): Promise<MockHandle> {
  const state = { seq: 0, failNumbers: new Set([failNumber]), evoState: "open", owaStatus: "connected" };
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      let body: any = {};
      try {
        body = Buffer.concat(chunks).toString("utf-8") ? JSON.parse(Buffer.concat(chunks).toString("utf-8")) : {};
      } catch {
        body = {};
      }
      const send = (code: number, obj: unknown) => {
        res.writeHead(code, { "Content-Type": "application/json" });
        res.end(JSON.stringify(obj));
      };
      const url = req.url || "";
      if (kind === "evolution") {
        if (req.headers.apikey !== "mock-evo-key") return send(401, { error: { message: "unauthorized" } });
        if (req.method === "POST" && url.startsWith("/instance/create"))
          return send(200, { instance: { instanceName: body.instanceName ?? "inst", status: "created" }, qrcode: { base64: "data:image/png;base64,MOCKB64", code: "MOCK-CODE" } });
        if (req.method === "GET" && url.startsWith("/instance/connect/")) return send(200, { base64: "data:image/png;base64,MOCKQR", code: "MOCK-CODE" });
        if (req.method === "GET" && url.startsWith("/instance/connectionState/")) return send(200, { instance: { instanceName: "inst", state: state.evoState } });
        if (req.method === "POST" && url.startsWith("/message/sendText/")) {
          const number = String(body.number ?? "");
          if (state.failNumbers.has(number)) return send(400, { error: { message: "Number is not on WhatsApp" } });
          state.seq += 1;
          return send(200, { key: { remoteJid: `${number}@s.whatsapp.net`, id: `EVO-${state.seq}` }, status: "PENDING" });
        }
        return send(404, { error: { message: "not found" } });
      }
      // openwa gateway
      if (req.headers["x-api-key"] !== "mock-owa-key") return send(401, { message: "invalid api key" });
      if (req.method === "POST" && url === "/api/sessions") return send(201, { sessionId: "sess-demo", status: "initializing" });
      if (req.method === "POST" && url === "/api/sessions/sess-demo/start") return send(200, { status: "starting" });
      if (req.method === "GET" && url === "/api/sessions/sess-demo/qr") return send(200, { qr: "data:image/png;base64,OWAQR", code: "OWA-CODE" });
      if (req.method === "GET" && url === "/api/sessions/sess-demo") return send(200, { id: "sess-demo", status: state.owaStatus });
      if (req.method === "POST" && url === "/api/sessions/sess-demo/messages/send-text") {
        const num = String(body.chatId ?? "").split("@")[0];
        if (state.failNumbers.has(num)) return send(400, { message: "Chat is not on WhatsApp" });
        state.seq += 1;
        return send(201, { id: `OWA-${state.seq}`, sent: true });
      }
      return send(404, { message: "not found" });
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = (server.address() as AddressInfo).port;
  return { url: `http://127.0.0.1:${port}`, state, close: () => new Promise<void>((r) => server.close(() => r())) };
}

const EVO_CONN = (url: string) => ({ evolutionUrl: url, evolutionKey: "mock-evo-key", evolutionInstance: "inst" });
const OWA_CONN = (url: string) => ({ openwaUrl: url, openwaKey: "mock-owa-key", openwaSession: "sess-demo" });

// REAL config snapshot/restore — tests real Evolution settings (import-settings se aayi) ko udna nahi chahiye
async function snapshotConfig(request: import("@playwright/test").APIRequestContext) {
  return (await request.get("/api/whatsapp/config")).json();
}
async function restoreConfig(request: import("@playwright/test").APIRequestContext, cfg: Record<string, unknown>) {
  await request.post("/api/whatsapp/config", { data: cfg });
}

test.describe("WhatsApp integration (Evolution API + OpenWA)", () => {
  test("config: demo default, save/clear roundtrip, invalid mode rejected", async ({ request }) => {
    const orig = await snapshotConfig(request);
    try {
      const cfg = await (await request.get("/api/whatsapp/config")).json();
      expect(cfg.mode).toBe("demo");

      const saved = await (
        await request.post("/api/whatsapp/config", {
          data: { mode: "demo", evolutionUrl: "http://127.0.0.1:1", evolutionKey: "k", evolutionInstance: "inst" },
        })
      ).json();
      expect(saved.evolutionUrl).toBe("http://127.0.0.1:1");
      expect(saved.evolutionInstance).toBe("inst");

      const bad = await request.post("/api/whatsapp/config", { data: { mode: "bogus" } });
      expect(bad.status()).toBe(400);
    } finally {
      await restoreConfig(request, orig); // real settings wapas
    }
  });

  test("evolution gateway: connection state, pairing QR, test-send success/failure", async ({ request }) => {
    const mock = await startMock("evolution");
    try {
      const st = await (await request.post("/api/whatsapp/status", { data: { provider: "evolution", connection: EVO_CONN(mock.url) } })).json();
      expect(st.mode).toBe("evolution");
      expect(st.connected).toBeTruthy();
      expect(st.state).toBe("open");

      const qr = await (await request.post("/api/whatsapp/connect", { data: { provider: "evolution", connection: EVO_CONN(mock.url) } })).json();
      expect(qr.state).toBe("qr_ready");
      expect(qr.qr).toContain("MOCKQR");
      expect(qr.code).toBe("MOCK-CODE");

      const ok = await (
        await request.post("/api/whatsapp/test-send", { data: { phone: "91 98123 45601", provider: "evolution", connection: EVO_CONN(mock.url) } })
      ).json();
      expect(ok.ok).toBeTruthy();
      expect(ok.id).toMatch(/^EVO-/);

      const fail = await request.post("/api/whatsapp/test-send", { data: { phone: "919812345602", provider: "evolution", connection: EVO_CONN(mock.url) } });
      expect(fail.status()).toBe(502);
      expect((await fail.json()).error).toContain("not on WhatsApp");

      const badKey = await (
        await request.post("/api/whatsapp/status", { data: { provider: "evolution", connection: { ...EVO_CONN(mock.url), evolutionKey: "wrong" } } })
      ).json();
      expect(badKey.connected).toBeFalsy();
    } finally {
      await mock.close();
    }
  });

  test("openwa gateway: session status, pairing QR, test-send success/failure", async ({ request }) => {
    const mock = await startMock("openwa");
    try {
      const st = await (await request.post("/api/whatsapp/status", { data: { provider: "openwa", connection: OWA_CONN(mock.url) } })).json();
      expect(st.connected).toBeTruthy();
      expect(st.state).toBe("connected");

      const qr = await (await request.post("/api/whatsapp/connect", { data: { provider: "openwa", connection: OWA_CONN(mock.url) } })).json();
      expect(qr.state).toBe("qr_ready");
      expect(qr.qr).toContain("OWAQR");

      const ok = await (await request.post("/api/whatsapp/test-send", { data: { phone: "919812345601", provider: "openwa", connection: OWA_CONN(mock.url) } })).json();
      expect(ok.ok).toBeTruthy();
      expect(ok.id).toMatch(/^OWA-/);

      const fail = await request.post("/api/whatsapp/test-send", { data: { phone: "919812345602", provider: "openwa", connection: OWA_CONN(mock.url) } });
      expect(fail.status()).toBe(502);
      expect((await fail.json()).error).toContain("not on WhatsApp");

      const badKey = await (
        await request.post("/api/whatsapp/status", { data: { provider: "openwa", connection: { ...OWA_CONN(mock.url), openwaKey: "wrong" } } })
      ).json();
      expect(badKey.connected).toBeFalsy();
    } finally {
      await mock.close();
    }
  });

  test("campaign sends through stored provider + webhook logs inbound replies", async ({ request }) => {
    const orig = await snapshotConfig(request);
    // real DB se do contacts lo — pehla Succeed, doosra fail (custom failNumbers)
    const list = await (await request.get("/api/contacts?pageSize=2")).json();
    expect(list.total).toBeGreaterThanOrEqual(2);
    const phones = list.contacts.map((c: { phone: string }) => c.phone.replace(/\D/g, ""));
    const mock = await startMock("evolution", phones[1]);
    try {
      await request.post("/api/whatsapp/config", {
        data: { mode: "evolution", evolutionUrl: mock.url, evolutionKey: "mock-evo-key", evolutionInstance: "inst" },
      });

      const ids = [list.contacts[0].id, list.contacts[1].id];
      const camp = await (await request.post("/api/campaigns", { data: { name: `WA provider test ${Date.now()}`, message: "Hello {{name}}", contactIds: ids } })).json();
      const run = await (await request.post(`/api/campaigns/${camp.id}/run`)).json();
      expect(run.provider).toBe("evolution");
      expect(run.sentCount).toBe(1);
      expect(run.failedCount).toBe(1);
      expect(run.done).toBeTruthy();

      const detail = await (await request.get(`/api/campaigns/${camp.id}`)).json();
      const sent = detail.messages.find((m: { status: string }) => m.status === "Sent");
      const failed = detail.messages.find((m: { status: string }) => m.status === "Failed");
      expect(sent.providerId).toMatch(/^EVO-/);
      expect(failed.error).toContain("not on WhatsApp");

      const hook = await (
        await request.post("/api/whatsapp/webhook", {
          data: {
            event: "MESSAGES_UPSERT",
            instance: "inst",
            data: { key: { remoteJid: `${phones[0]}@s.whatsapp.net`, fromMe: false, id: "IN-1" }, message: { conversation: "Quotation bhejo" } },
          },
        })
      ).json();
      expect(hook.handled).toBe("followup");
      expect(hook.contactId).toBe(ids[0]);

      const outbound = await (
        await request.post("/api/whatsapp/webhook", {
          data: { event: "MESSAGES_UPSERT", data: { key: { remoteJid: `${phones[0]}@s.whatsapp.net`, fromMe: true }, message: { conversation: "ok" } } },
        })
      ).json();
      expect(outbound.handled).toBe("outbound-ignored");

      const unknown = await (
        await request.post("/api/whatsapp/webhook", {
          data: { event: "MESSAGES_UPSERT", data: { key: { remoteJid: "919999999999@s.whatsapp.net", fromMe: false }, message: {} } },
        })
      ).json();
      expect(unknown.handled).toBe("contact-not-found");

      const ignored = await (await request.post("/api/whatsapp/webhook", { data: { event: "CONNECTION_UPDATE", data: {} } })).json();
      expect(ignored.handled).toBe("event-ignored");
    } finally {
      // real config wapas (mock URL leak nahi hona chahiye)
      await restoreConfig(request, orig);
      await mock.close();
    }
  });

  test("settings UI: integration card, demo status badge, provider switch + save", async ({ page, request }) => {
    const orig = await snapshotConfig(request);
    try {
      await page.goto("/settings");
      await expect(page.locator('[data-testid="wa-card"]')).toBeVisible();
      await expect(page.locator('[data-testid="wa-mode-select"]')).toHaveValue("demo");

      await page.click('[data-testid="wa-status-btn"]');
      await expect(page.locator('[data-testid="wa-status-badge"]')).toContainText("demo");

      await page.selectOption('[data-testid="wa-mode-select"]', "evolution");
      await expect(page.locator('[data-testid="wa-evo-url"]')).toBeVisible();
      await expect(page.locator('[data-testid="wa-connect-btn"]')).toBeVisible();
      await page.fill('[data-testid="wa-evo-url"]', "http://127.0.0.1:8080");
      await page.fill('[data-testid="wa-evo-key"]', "ui-test-key");
      await page.fill('[data-testid="wa-evo-instance"]', "arceus-crm");
      await page.click('[data-testid="wa-save-btn"]');
      await expect(page.locator('[data-testid="wa-save-msg"]')).toContainText("Saved");
      const cfg = await (await request.get("/api/whatsapp/config")).json();
      expect(cfg.mode).toBe("evolution");
      expect(cfg.evolutionInstance).toBe("arceus-crm");
    } finally {
      await restoreConfig(request, orig); // real settings wapas — deterministic end state
    }
  });
});
