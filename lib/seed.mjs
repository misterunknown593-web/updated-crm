import { normalizePhone } from "./phone.mjs";
export const STATUSES = [
  "Fresh AI",
  "Google AI",
  "Plant to visit",
  "Potential",
  "Follow up",
  "Quotation",
  "Loan process",
  "Order placed",
  "Lost",
  "Long term planning",
  "Sample shown",
  "Not responding",
  "Call not connected",
  "Dealer",
  "Visit done",
];
export const LABELS = [
  "New customer",
  "New order",
  "Pending payment",
  "Paid",
  "Order complete",
  "Fulfilled",
  "Returned",
];
export const TEMPLATES = [
  {
    name: "Intro — New Lead",
    category: "Sales",
    body: "Hi {{name}}, how can we help {{company}}?",
  },
  {
    name: "Price Follow-up",
    category: "Sales",
    body: "Hello {{name}}, here is the price list for {{company}}.",
  },
  {
    name: "Quotation Sent",
    category: "Sales",
    body: "Hello {{name}}, did you receive our quotation?",
  },
  {
    name: "Order Confirmation",
    category: "Onboarding",
    body: "Thank you {{name}}! Your order is confirmed.",
  },
];
export async function seedConfig(tx) {
  for (const name of LABELS)
    await tx.label.upsert({ where: { name }, update: {}, create: { name } });
  for (const data of TEMPLATES)
    await tx.template.upsert({
      where: { name: data.name },
      update: {},
      create: data,
    });
}
export async function seedDatabase(
  prisma,
  { reset = false, failAfterDelete = false } = {},
) {
  return prisma.$transaction(
    async (tx) => {
      // Any existing business/configuration record protects a partial workspace, not just contacts.
      const counts = await Promise.all(
        [
          "contact",
          "teamMember",
          "followUp",
          "campaign",
          "message",
          "label",
          "group",
          "template",
          "scrapeJob",
          "scrapeResult",
          "appSetting",
        ].map((model) => tx[model].count()),
      );
      if (!reset && counts.some(Boolean)) return { skipped: true };
      if (reset) {
        for (const model of [
          "appSetting",
          "scrapeResult",
          "scrapeJob",
          "followUp",
          "message",
          "campaign",
          "contact",
          "label",
          "group",
          "template",
          "teamMember",
        ])
          await tx[model].deleteMany();
      }
      if (failAfterDelete) throw new Error("Injected seed failure");
      await seedConfig(tx);
      const labels = await tx.label.findMany({ orderBy: { name: "asc" } });
      const team = [];
      for (let i = 0; i < 3; i++)
        team.push(
          await tx.teamMember.create({
            data: {
              name: ["Demo Manager", "Demo Caller", "Inactive Demo"][i],
              email: `demo${i}@example.invalid`,
              role: i === 0 ? "MANAGER" : "CALLER",
              active: i !== 2,
              passwordHash: null,
            },
          }),
        );
      const group = await tx.group.create({ data: { name: "Demo group" } });
      for (let i = 0; i < 60; i++) {
        const contact = await tx.contact.create({
          data: {
            synthetic: true,
            name: `Demo Contact ${String(i + 1).padStart(2, "0")}`,
            phone: normalizePhone(
              `+91981234${String(5600 + i).padStart(4, "0")}`,
            ),
            company: `Example Company ${i + 1}`,
            email: `contact${i}@example.invalid`,
            status: STATUSES[i % STATUSES.length],
            source: [
              "Website",
              "WhatsApp",
              "Facebook",
              "Referral",
              "Google Ads",
              "Walk-in",
            ][i % 6],
            saved: i % 2 === 0,
            assigneeId: team[i % 2].id,
            groupId: i % 3 === 0 ? group.id : null,
            labels: { connect: [{ id: labels[i % labels.length].id }] },
            createdAt: new Date(Date.UTC(2026, 0, 1) + i * 86400000),
            lastMessagedAt: i % 4 === 0 ? new Date() : null,
          },
        });
        await tx.followUp.create({
          data: {
            contactId: contact.id,
            memberId: contact.assigneeId,
            note: "Synthetic demo follow-up",
            mode: "Note",
          },
        });
      }
      return { skipped: false };
    },
    { timeout: 30000 },
  );
}
