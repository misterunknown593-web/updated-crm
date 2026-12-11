import { test, expect } from "./fixtures";
import { request as client } from "@playwright/test";
test("unauthenticated callers cannot read or modify workspace data", async ({
  baseURL,
}) => {
  const anonymous = await client.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  try {
    for (const endpoint of [
      "/api/stats",
      "/api/team",
      "/api/contacts",
      "/api/whatsapp/config",
    ])
      expect((await anonymous.get(endpoint)).status()).toBe(401);
    expect(
      (
        await anonymous.post("/api/contacts", {
          data: { name: "No", phone: "+919999000001" },
        })
      ).status(),
    ).toBe(401);
    expect((await anonymous.post("/api/admin/seed?force=1")).status()).toBe(
      410,
    );
  } finally {
    await anonymous.dispose();
  }
});
test("login rejects wrong credentials and session cookies are HttpOnly", async ({
  baseURL,
}) => {
  const anonymous = await client.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
  });
  try {
    expect(
      (
        await anonymous.post("/api/auth/login", { data: { password: "wrong" } })
      ).status(),
    ).toBe(401);
    const login = await anonymous.post("/api/auth/login", {
      data: { password: process.env.CRM_ADMIN_PASSWORD },
    });
    expect(login.ok()).toBeTruthy();
    expect(login.headers()["set-cookie"]).toContain("HttpOnly");
    expect(login.headers()["set-cookie"]).toContain("SameSite=strict");
    if (process.env.E2E_PRODUCTION === "1")
      expect(login.headers()["set-cookie"]).toContain("Secure");
  } finally {
    await anonymous.dispose();
  }
});
test("cross-origin mutations are rejected even with a valid session", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/groups", {
        headers: { Origin: "https://attacker.invalid" },
        data: { name: "No" },
      })
    ).status(),
  ).toBe(403);
});
test("tampered session cannot authorize API calls", async ({ baseURL }) => {
  const anonymous = await client.newContext({
    baseURL,
    storageState: { cookies: [], origins: [] },
    extraHTTPHeaders: { Cookie: "crm_session=9999999999999.fake.invalid" },
  });
  try {
    expect((await anonymous.get("/api/stats")).status()).toBe(401);
  } finally {
    await anonymous.dispose();
  }
});
