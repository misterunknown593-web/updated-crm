import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const [total, saved, messagesSent, newLeads, customers, running] = await Promise.all([
    prisma.contact.count(),
    prisma.contact.count({ where: { saved: true } }),
    prisma.message.count({ where: { status: "Sent" } }),
    // New leads = AI-generated leads not yet worked on
    prisma.contact.count({ where: { status: { in: ["Fresh AI", "Google AI"] } } }),
    prisma.contact.count({ where: { status: "Order placed" } }),
    prisma.campaign.count({ where: { status: "Running" } }),
  ]);

  const allContacts = await prisma.contact.findMany({ select: { status: true, source: true } });
  const byStatus: Record<string, number> = {};
  const bySource: Record<string, number> = {};
  for (const c of allContacts) {
    byStatus[c.status] = (byStatus[c.status] || 0) + 1;
    bySource[c.source] = (bySource[c.source] || 0) + 1;
  }

  const recentCampaigns = await prisma.campaign.findMany({
    orderBy: [{ createdAt: "desc" }, { id: "desc" }], // id secondary — same-second ties deterministic
    take: 5,
  });
  const recentContacts = await prisma.contact.findMany({
    orderBy: { createdAt: "desc" },
    take: 5,
    include: { labels: true },
  });

  return NextResponse.json({
    total,
    saved,
    messagesSent,
    newLeads,
    customers,
    runningCampaigns: running,
    byStatus,
    bySource,
    recentCampaigns,
    recentContacts,
  });
}
