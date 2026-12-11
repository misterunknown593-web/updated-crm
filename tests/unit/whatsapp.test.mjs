import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";

test("real gateway adapters enforce opt-in, origin allowlists, credentials and sanitized errors", async () => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "crm-gateway-"));
  const original = { ...process.env };
  const calls = [];
  let fail = false,
    redirect = false;
  const mock = createServer(async (req, res) => {
    let body = "";
    for await (const chunk of req) body += chunk;
    calls.push({
      url: req.url,
      headers: req.headers,
      body: body ? JSON.parse(body) : undefined,
    });
    res.setHeader("Content-Type", "application/json");
    if (redirect) {
      res.writeHead(302, { Location: "http://127.0.0.1:1/internal" });
      res.end("{}");
      return;
    }
    if (fail) {
      res.statusCode = 401;
      res.end(JSON.stringify({ error: "Sensitive upstream secret" }));
      return;
    }
    res.end(
      JSON.stringify(
        req.url.includes("connectionState")
          ? { instance: { state: "open" } }
          : req.url.includes("getConnectionState")
            ? { response: "CONNECTED" }
            : { key: { id: "MOCK-1" }, id: "MOCK-2" },
      ),
    );
  });
  await new Promise((resolve) => mock.listen(0, "127.0.0.1", resolve));
  const origin = `http://127.0.0.1:${mock.address().port}`;
  let db;
  try {
    process.env.DATABASE_URL = `file:${path.join(dir, "test.db")}`;
    process.env.WA_GATEWAY_ORIGIN = origin;
    process.env.EVOLUTION_API_KEY = "private-evo-key";
    process.env.OPENWA_API_KEY = "private-openwa-key";
    delete process.env.CRM_E2E;
    delete process.env.WA_SEND_ENABLED;
    const { sendWhatsApp, waOperation } = await import("../../lib/whatsapp.ts");
    db = (await import("../../lib/prisma.ts")).prisma;
    const evo = {
      mode: "evolution",
      evolutionUrl: origin,
      evolutionInstance: "test instance",
      openwaUrl: null,
      openwaSession: null,
    };
    await assert.rejects(
      sendWhatsApp("+919812345678", "Test", evo),
      /disabled/,
    );
    assert.equal(calls.length, 0);
    assert.equal(
      (await sendWhatsApp("+919812345678", "Test", { ...evo, mode: "demo" }))
        .simulated,
      true,
    );
    assert.equal(calls.length, 0);
    process.env.WA_SEND_ENABLED = "1";
    await assert.rejects(
      sendWhatsApp("+919812345678", "Test", {
        ...evo,
        evolutionUrl: "http://169.254.169.254",
      }),
      /Configure/,
    );
    assert.equal(calls.length, 0);
    const result = await sendWhatsApp("+91 98123 45678", "Message", evo);
    assert.equal(result.id, "MOCK-1");
    assert.equal(calls[0].url, "/message/sendText/test%20instance");
    assert.equal(calls[0].headers.apikey, "private-evo-key");
    assert.deepEqual(calls[0].body, {
      number: "919812345678",
      text: "Message",
    });
    assert.equal((await waOperation("status", evo)).connected, true);
    const openwa = {
      ...evo,
      mode: "openwa",
      openwaUrl: origin,
      openwaSession: "session",
    };
    await sendWhatsApp("+919812345678", "OpenWA message", openwa);
    assert.equal(calls.at(-1).headers["x-api-key"], "private-openwa-key");
    assert.equal(calls.at(-1).body.to, "919812345678@c.us");
    assert.equal((await waOperation("status", openwa)).connected, true);
    fail = true;
    await assert.rejects(
      sendWhatsApp("+919812345678", "Test", evo),
      (error) =>
        !error.message.includes("Sensitive") && error.message.includes("401"),
    );
    fail = false;
    redirect = true;
    await assert.rejects(sendWhatsApp("+919812345678", "Test", evo));
    process.env.CRM_E2E = "1";
    await assert.rejects(
      sendWhatsApp("+919812345678", "Test", evo),
      /disabled/,
    );
  } finally {
    if (db) await db.$disconnect();
    await new Promise((resolve) => mock.close(resolve));
    for (const key of Object.keys(process.env))
      if (!(key in original)) delete process.env[key];
    Object.assign(process.env, original);
    rmSync(dir, { recursive: true, force: true });
  }
});
