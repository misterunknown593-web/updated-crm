// Starter templates — naye/wiped DB ke liye (idempotent: name se upsert).
// Broadcast step3 + Templates page empty na lagein.
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const TEMPLATES = [
  { name: "Intro — New Lead", category: "Sales", body: "Hi {{name}}! Arceus India mein aapka swagat hai 🙏 Aapki packing machine requirement ke liye hum sabse best quote denge. Kis time call kar sakte hain?" },
  { name: "Price Follow-up", category: "Sales", body: "Hello {{name}}, aapki packing machine ke liye price list bhej raha hoon. Koi doubt ho to batayein — machine ki demo video bhi share kar sakta hoon. Aap {{company}} ke liye dekh rahe hain na?" },
  { name: "Quotation Sent", category: "Sales", body: "Namaste {{name}}, quotation aapko mil gaya hoga. Order confirm karne pe production start ho jaata hai. Koi modification ya capacity change chahiye to bataiye." },
  { name: "Site Visit Invite", category: "Marketing", body: "Hi {{name}}, humare Ahmedabad plant ka visit schedule karein — machine live chalti hui dekhenge aur packing sample le ja sakte hain. Aapko kaunsa din suitable rahega?" },
  { name: "Order Confirmation", category: "Onboarding", body: "Dhanyavaad {{name}}! 🎉 Order confirm ho gaya. Delivery timeline aur machine details jaldi share karenge. {{company}} ke saath kaam karke khushi hogi." },
];
let added = 0;
for (const t of TEMPLATES) {
  const hit = await prisma.template.findFirst({ where: { name: t.name } });
  if (hit) continue;
  await prisma.template.create({ data: t });
  added++;
}
console.log(`templates: ${added} added, ${TEMPLATES.length - added} already present → total ${await prisma.template.count()}`);
await prisma.$disconnect();
