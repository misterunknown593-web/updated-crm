import { test, expect } from "./fixtures";
test("contact CRUD canonicalizes numbers, filters, prevents duplicates and updates fresh stats", async ({
  request,
}) => {
  const before = await (await request.get("/api/stats")).json();
  expect(before.total).toBe(60);
  const response = await request.post("/api/contacts", {
    data: {
      name: "Regression Contact",
      phone: "91 99990 00001",
      company: "Example",
      saved: true,
    },
  });
  expect(response.status()).toBe(201);
  const contact = await response.json();
  expect(contact.phone).toBe("+919999000001");
  expect(
    (
      await request.post("/api/contacts", {
        data: { name: "Duplicate", phone: "+91-99990-00001" },
      })
    ).status(),
  ).toBe(409);
  expect((await (await request.get("/api/stats")).json()).total).toBe(61);
  expect(
    (
      await request.patch(`/api/contacts/${contact.id}`, {
        data: { status: "Order placed" },
      })
    ).ok(),
  ).toBeTruthy();
  const list = await (
    await request.get(
      `/api/contacts?q=Regression&f=${encodeURIComponent(JSON.stringify({ statuses: ["Order placed"], saved: "saved" }))}`,
    )
  ).json();
  expect(list.total).toBe(1);
  expect(
    (await request.delete(`/api/contacts/${contact.id}`)).ok(),
  ).toBeTruthy();
  expect((await request.get(`/api/contacts/${contact.id}`)).status()).toBe(404);
  expect((await (await request.get("/api/stats")).json()).total).toBe(60);
});
test("validates malformed requests and protects relationships", async ({
  request,
}) => {
  expect(
    (
      await request.post("/api/contacts", {
        data: { name: "Bad", phone: "abc" },
      })
    ).status(),
  ).toBe(400);
  expect((await request.get("/api/contacts?f=not-json")).status()).toBe(400);
  expect((await request.get("/api/contacts?pageSize=9999")).status()).toBe(400);
  expect(
    (
      await request.post("/api/contacts", {
        data: {
          name: "Bad owner",
          phone: "+919999000001",
          assigneeId: "not-real",
        },
      })
    ).status(),
  ).toBe(400);
});
test("safe team projection and deterministic dashboard aggregates", async ({
  request,
}) => {
  const team = await (await request.get("/api/team")).json();
  expect(team).toHaveLength(3);
  expect(team[0]).not.toHaveProperty("passwordHash");
  expect(team[0]).not.toHaveProperty("note");
  const stats = await (await request.get("/api/stats")).json();
  expect(
    Object.values(stats.byStatus).reduce((a: number, n) => a + Number(n), 0),
  ).toBe(stats.total);
  expect(stats.saved).toBe(30);
});
test("HTTP reseed is permanently disabled, even with force and a valid session", async ({
  request,
}) => {
  for (const suffix of ["", "?force=1"])
    expect((await request.post(`/api/admin/seed${suffix}`)).status()).toBe(410);
  expect((await (await request.get("/api/stats")).json()).total).toBe(60);
});
