import { test, expect } from "@playwright/test";

test.describe("API smoke", () => {
  // baseline: seed endpoint data-protect mode verify karta hai — populated DB pe wipe NAHI hota
  test("reseed endpoint protects existing data (no demo wipe)", async ({ request }) => {
    const before = await (await request.get("/api/stats")).json();
    const res = await request.post("/api/admin/seed");
    expect(res.ok()).toBeTruthy();
    const j = await res.json();
    expect(j.ok).toBe(true);
    // DB populated hai → seed skip hona chahiye (real imported data safe)
    expect(j.skipped).toBe(true);
    const after = await (await request.get("/api/stats")).json();
    expect(after.total).toBe(before.total);
  });

  test("GET /api/stats returns the core aggregates", async ({ request }) => {
    const res = await request.get("/api/stats");
    expect(res.ok()).toBeTruthy();
    const stats = await res.json();
    expect(stats.total).toBeGreaterThanOrEqual(60);
    expect(stats.saved).toBeGreaterThanOrEqual(0); // real imported data sab unsaved hai
    expect(stats.messagesSent).toBeGreaterThanOrEqual(0); // naye DB pe 0 — campaign hote hi badhta hai
    expect(Object.keys(stats.byStatus)).toContain("Fresh AI");
    expect(Object.keys(stats.bySource).length).toBeGreaterThanOrEqual(1); // real sources: TeleCRM/IndiaMart/Facebook
    expect(Array.isArray(stats.recentCampaigns)).toBeTruthy();
    expect(Array.isArray(stats.recentContacts)).toBeTruthy();
  });

  test("GET /api/contacts list + total", async ({ request }) => {
    const res = await request.get("/api/contacts?pageSize=10");
    expect(res.ok()).toBeTruthy();
    const data = await res.json();
    expect(data.total).toBeGreaterThanOrEqual(60);
    expect(data.contacts).toHaveLength(10);
    expect(data.contacts[0]).toHaveProperty("labels");
  });

  test("filter f= JSON narrows results consistently", async ({ request }) => {
    const f = encodeURIComponent(JSON.stringify({ statuses: ["Fresh AI"] }));
    const res = await request.get(`/api/contacts?f=${f}&pageSize=200`);
    const data = await res.json();
    expect(data.contacts.every((c: { status: string }) => c.status === "Fresh AI")).toBeTruthy();
    expect(data.total).toBe(data.contacts.length);
  });

  test("contact create → patch → delete cycle", async ({ request }) => {
    const phone = "919999000001";
    const create = await request.post("/api/contacts", {
      data: { name: "Playwright Bot", phone, company: "PW Test Co", status: "Order placed", saved: true },
    });
    expect(create.status()).toBe(201);
    const created = await create.json();
    expect(created.saved).toBe(true);

    const patch = await request.patch(`/api/contacts/${created.id}`, { data: { name: "Playwright Bot Edited" } });
    expect(patch.ok()).toBeTruthy();
    const patched = await patch.json();
    expect(patched.name).toBe("Playwright Bot Edited");

    const dup = await request.post("/api/contacts", { data: { name: "Dup", phone } });
    expect(dup.status()).toBe(409);

    const del = await request.delete(`/api/contacts/${created.id}`);
    expect(del.ok()).toBeTruthy();
    const get = await request.get(`/api/contacts/${created.id}`);
    expect(get.status()).toBe(404);
  });

  test("labels, groups, templates endpoints", async ({ request }) => {
    const labels = await (await request.get("/api/labels")).json();
    expect(labels.length).toBeGreaterThanOrEqual(7);
    expect(labels.map((l: { name: string }) => l.name)).toContain("Pending payment");

    const groups = await (await request.get("/api/groups")).json();
    expect(Array.isArray(groups)).toBeTruthy(); // real DB mein groups 0 ho sakte hain (import groups nahi banata)

    const templates = await (await request.get("/api/templates")).json();
    expect(templates.length).toBeGreaterThanOrEqual(4);
  });

  test("GET /api/team returns the Arceus India workspace members", async ({ request }) => {
    const team = await (await request.get("/api/team")).json();
    expect(team.length).toBeGreaterThanOrEqual(11); // demo 11 / real workspace 12
    const names = team.map((m: { name: string }) => m.name);
    expect(names).toContain("Rohit Thonge");
    expect(names).toContain("Manoj Jadhav");
    const rohit = team.find((m: { name: string }) => m.name === "Rohit Thonge");
    expect(rohit.role).toBe("MANAGER");
    expect(rohit.active).toBe(true);
    expect(rohit.passwordHash).toBeTruthy();
    const prathmesh = team.find((m: { name: string }) => m.name === "Prathmesh Thankur");
    expect(prathmesh.active).toBe(false);
    expect(prathmesh.passwordHash).toBeNull();
  });

  test("GET /api/followups returns the follow-up log with callers", async ({ request }) => {
    const fus = await (await request.get("/api/followups")).json();
    expect(fus.length).toBeGreaterThanOrEqual(60);
    expect(fus[0].contact).toHaveProperty("name");
    // real DB mein naye import-notes ke member null ho sakte hain — jise member mila usi pe caller-filter check
    const withMember = fus.find((fu: { member: { id: string } | null }) => fu.member?.id);
    if (withMember) {
      const mid = withMember.member.id as string;
      const byCaller = await (await request.get(`/api/followups?memberId=${mid}`)).json();
      expect(byCaller.length).toBeGreaterThan(0);
      expect(byCaller.every((fu: { member: { id: string } }) => fu.member?.id === mid)).toBeTruthy();
    }
  });

  test("POST /api/admin/seed skips when DB has real data (protection)", async ({ request }) => {
    const before = await (await request.get("/api/stats")).json();
    expect(before.total).toBeGreaterThan(0);
    const res = await request.post("/api/admin/seed");
    expect(res.ok()).toBeTruthy();
    const j = await res.json();
    expect(j.skipped).toBe(true);
    const after = await (await request.get("/api/stats")).json();
    expect(after.total).toBe(before.total); // data untouched
  });
});
