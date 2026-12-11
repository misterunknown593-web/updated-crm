import { Prisma } from "@prisma/client";
import { z } from "zod";
export const filterSchema = z
  .object({
    statuses: z.array(z.string().max(80)).max(30).optional(),
    sources: z.array(z.string().max(80)).max(30).optional(),
    labels: z.array(z.string()).max(30).optional(),
    groupIds: z.array(z.string()).max(30).optional(),
    assigneeIds: z.array(z.string()).max(30).optional(),
    saved: z.enum(["saved", "unsaved"]).optional(),
    recentChats: z.boolean().optional(),
  })
  .strict();
export function contactWhere(
  f: z.infer<typeof filterSchema>,
  search = "",
): Prisma.ContactWhereInput {
  return {
    ...(f.statuses?.length ? { status: { in: f.statuses } } : {}),
    ...(f.sources?.length ? { source: { in: f.sources } } : {}),
    ...(f.labels?.length ? { labels: { some: { id: { in: f.labels } } } } : {}),
    ...(f.groupIds?.length ? { groupId: { in: f.groupIds } } : {}),
    ...(f.assigneeIds?.length ? { assigneeId: { in: f.assigneeIds } } : {}),
    ...(f.saved ? { saved: f.saved === "saved" } : {}),
    ...(f.recentChats
      ? { lastMessagedAt: { gte: new Date(Date.now() - 7 * 86400000) } }
      : {}),
    ...(search
      ? {
          OR: [
            { name: { contains: search } },
            { phone: { contains: search } },
            { company: { contains: search } },
          ],
        }
      : {}),
  };
}
