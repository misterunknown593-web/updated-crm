import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
export const dynamic = "force-dynamic";
export const revalidate = 0;
export async function GET() {
  const [
    total,
    saved,
    messagesSent,
    newLeads,
    customers,
    running,
    byStatus,
    bySource,
    recentCampaigns,
    recentContacts,
  ] = await prisma.$transaction([
    prisma.contact.count(),
    prisma.contact.count({ where: { saved: true } }),
    prisma.message.count({ where: { status: "Sent" } }),
    prisma.contact.count({
      where: { status: { in: ["Fresh AI", "Google AI"] } },
    }),
    prisma.contact.count({ where: { status: "Order placed" } }),
    prisma.campaign.count({ where: { status: "Running" } }),
    prisma.contact.groupBy({
      by: ["status"],
      orderBy: { status: "asc" },
      _count: true,
    }),
    prisma.contact.groupBy({
      by: ["source"],
      orderBy: { source: "asc" },
      _count: true,
    }),
    prisma.campaign.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
    }),
    prisma.contact.findMany({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
      include: { labels: true },
    }),
  ]);
  return NextResponse.json(
    {
      total,
      saved,
      messagesSent,
      newLeads,
      customers,
      runningCampaigns: running,
      byStatus: Object.fromEntries(byStatus.map((s) => [s.status, s._count])),
      bySource: Object.fromEntries(bySource.map((s) => [s.source, s._count])),
      recentCampaigns,
      recentContacts,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
