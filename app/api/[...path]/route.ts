import { NextResponse } from "next/server";
import { HttpError, readJsonBody as body } from "@/lib/request";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone.mjs";
import { contactWhere, filterSchema } from "@/lib/filters";
import { defaultWa, waConfig, waOperation, sendWhatsApp } from "@/lib/whatsapp";
export const dynamic = "force-dynamic";
const text = z.string().trim().min(1).max(120);
const nullable = z.string().trim().max(200).nullable().optional();
const contactSchema = z
  .object({
    name: text,
    phone: z.string().trim().min(1).max(50),
    company: nullable,
    email: z.union([z.string().email(), z.literal(""), z.null()]).optional(),
    status: text.optional(),
    source: text.optional(),
    saved: z.boolean().optional(),
    assigneeId: nullable,
    groupId: nullable,
    labelIds: z.array(z.string()).max(30).optional(),
  })
  .strict();
const namedSchema = z
  .object({
    name: text,
    color: z
      .string()
      .regex(/^#[0-9a-f]{6}$/i)
      .optional(),
  })
  .strict();
const templateSchema = z
  .object({
    name: text,
    body: z.string().trim().min(1).max(10000),
    category: text,
  })
  .strict();
const includeContact = {
  labels: true,
  assignee: { select: { id: true, name: true } },
  group: true,
};
const json = (data: unknown, status = 200) =>
  NextResponse.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function handle(
  request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  try {
    const { path } = await params;
    const [resource, id, action] = path;
    const method = request.method;
    const url = new URL(request.url);
    if (resource === "contacts") {
      if (method === "GET" && !id) {
        const f = filterSchema.parse(
          JSON.parse(url.searchParams.get("f") || "{}"),
        );
        const where = contactWhere(
          f,
          (url.searchParams.get("q") || "").slice(0, 120),
        );
        const page = z.coerce
            .number()
            .int()
            .min(1)
            .max(100000)
            .parse(url.searchParams.get("page") || 1),
          take = z.coerce
            .number()
            .int()
            .min(1)
            .max(200)
            .parse(url.searchParams.get("pageSize") || 100);
        const [total, contacts] = await prisma.$transaction([
          prisma.contact.count({ where }),
          prisma.contact.findMany({
            where,
            skip: (page - 1) * take,
            take,
            include: includeContact,
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          }),
        ]);
        return json({ total, contacts, page, pageSize: take });
      }
      if (method === "GET" && id) {
        const value = await prisma.contact.findUnique({
          where: { id },
          include: { ...includeContact, followUps: true },
        });
        if (!value) throw new HttpError(404, "Contact not found");
        return json(value);
      }
      if (method === "DELETE" && id) {
        await prisma.contact.delete({ where: { id } });
        return json({ ok: true });
      }
      if (method === "POST" || method === "PATCH") {
        if ((method === "POST" && id) || (method === "PATCH" && !id))
          throw new HttpError(405, "Method not allowed");
        const data = (
          method === "POST" ? contactSchema : contactSchema.partial()
        ).parse(await body(request));
        const { labelIds, phone, ...rest } = data;
        if (
          rest.assigneeId &&
          !(await prisma.teamMember.findFirst({
            where: { id: rest.assigneeId, active: true },
          }))
        )
          throw new HttpError(400, "Assignee must be active");
        const normalized = phone ? normalizePhone(phone) : undefined;
        const common = {
          ...rest,
          ...(normalized ? { phone: normalized, originalPhone: phone } : {}),
          ...(labelIds
            ? { labels: { set: labelIds.map((id) => ({ id })) } }
            : {}),
        };
        return json(
          method === "POST"
            ? await prisma.contact.create({
                data: {
                  ...rest,
                  name: data.name!,
                  phone: normalized!,
                  originalPhone: phone,
                  labels: { connect: (labelIds || []).map((id) => ({ id })) },
                },
                include: includeContact,
              })
            : await prisma.contact.update({
                where: { id },
                data: common,
                include: includeContact,
              }),
          method === "POST" ? 201 : 200,
        );
      }
    }
    if (["labels", "groups", "templates"].includes(resource)) {
      // Separate delegates preserve their generated input types.
      if (method === "GET" && !id)
        return json(
          resource === "labels"
            ? await prisma.label.findMany({ orderBy: { name: "asc" } })
            : resource === "groups"
              ? await prisma.group.findMany({ orderBy: { name: "asc" } })
              : await prisma.template.findMany({ orderBy: { name: "asc" } }),
        );
      if (method === "DELETE" && id) {
        if (resource === "labels") await prisma.label.delete({ where: { id } });
        else if (resource === "groups")
          await prisma.group.delete({ where: { id } });
        else await prisma.template.delete({ where: { id } });
        return json({ ok: true });
      }
      if (method === "POST" || method === "PATCH") {
        const input = await body(request);
        if (resource === "templates") {
          const data = templateSchema.parse(input);
          return json(
            id
              ? await prisma.template.update({ where: { id }, data })
              : await prisma.template.create({ data }),
            id ? 200 : 201,
          );
        }
        const data = namedSchema.parse(input);
        if (resource === "labels")
          return json(
            id
              ? await prisma.label.update({ where: { id }, data })
              : await prisma.label.create({ data }),
            id ? 200 : 201,
          );
        return json(
          id
            ? await prisma.group.update({
                where: { id },
                data: { name: data.name },
              })
            : await prisma.group.create({ data: { name: data.name } }),
          id ? 200 : 201,
        );
      }
    }
    if (resource === "team" && (method === "POST" || method === "PATCH")) {
      const schema = z
        .object({
          name: text,
          email: z.string().email().max(200),
          role: z.enum(["MANAGER", "CALLER"]),
          active: z.boolean(),
        })
        .strict();
      const input = await body(request);
      const select = {
        id: true,
        name: true,
        email: true,
        role: true,
        active: true,
      } as const;
      if (method === "PATCH") {
        if (!id) throw new HttpError(400, "Member ID required");
        const data = schema.partial().parse(input);
        return json(
          await prisma.teamMember.update({ where: { id }, data, select }),
        );
      }
      const data = schema
        .extend({
          role: z.enum(["MANAGER", "CALLER"]).default("CALLER"),
          active: z.boolean().default(true),
        })
        .parse(input);
      return json(await prisma.teamMember.create({ data, select }), 201);
    }
    if (resource === "team" && method === "GET") {
      // Explicit safe projection: password hashes and private notes never leave the server.
      const team = await prisma.teamMember.findMany({
        select: { id: true, name: true, email: true, role: true, active: true },
        orderBy: { name: "asc" },
      });
      return json(team);
    }
    if (resource === "followups") {
      if (method === "GET")
        return json(
          await prisma.followUp.findMany({
            where: {
              ...(url.searchParams.get("memberId")
                ? { memberId: url.searchParams.get("memberId") }
                : {}),
            },
            include: {
              contact: { select: { id: true, name: true } },
              member: { select: { id: true, name: true } },
            },
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 200,
          }),
        );
      if (method === "POST") {
        const data = z
          .object({
            contactId: text,
            note: z.string().trim().min(1).max(4000),
            memberId: nullable,
            mode: z.enum(["Note", "Call", "WhatsApp", "Visit"]).optional(),
            nextAt: z.string().datetime().nullable().optional(),
          })
          .strict()
          .parse(await body(request));
        return json(await prisma.followUp.create({ data }), 201);
      }
    }
    if (resource === "scrape") {
      if (id === "config" && method === "GET")
        return json({
          mode: "demo",
          obscuraConfigured: false,
          note: "Synthetic sample data only. No Google Maps or browser scraper is configured.",
        });
      if (method === "GET" && !id)
        return json(
          await prisma.scrapeJob.findMany({
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 100,
          }),
        );
      if (method === "GET" && id) {
        const job = await prisma.scrapeJob.findUnique({
          where: { id },
          include: { results: true },
        });
        if (!job) throw new HttpError(404, "Job not found");
        return json({ job, results: job.results });
      }
      if (method === "POST" && !id) {
        if (process.env.DEMO_MODE !== "1")
          throw new HttpError(
            503,
            "No real scraper configured. Enable DEMO_MODE=1 for synthetic fixtures only.",
          );
        const data = z
          .object({
            query: z.string().trim().min(1).max(200),
            max: z.number().int().min(1).max(120).default(20),
          })
          .strict()
          .parse(await body(request));
        const job = await prisma.scrapeJob.create({
          data: {
            query: data.query,
            maxResults: data.max,
            status: "done",
            mode: "demo",
            resultCount: data.max,
            results: {
              create: Array.from({ length: data.max }, (_, i) => ({
                name: `Synthetic business ${i + 1} — ${data.query}`,
                category: "Demo fixture (not a real lead)",
                phone: `+91980000${String(i).padStart(4, "0")}`,
                placeId: `demo-${i}`,
                address: "Synthetic demo address",
              })),
            },
          },
        });
        return json(job, 201);
      }
      if (method === "POST" && id && action === "import") {
        const input = z
          .object({
            resultIds: z.array(text).min(1).max(120).optional(),
            assigneeId: nullable,
          })
          .strict()
          .parse(await body(request));
        const result = await prisma.$transaction(
          async (tx) => {
            const job = await tx.scrapeJob.findUnique({ where: { id } });
            if (!job) throw new HttpError(404, "Job not found");
            if (job.status !== "done")
              throw new HttpError(409, "Job is not complete");
            if (
              input.assigneeId &&
              !(await tx.teamMember.findFirst({
                where: { id: input.assigneeId, active: true },
              }))
            )
              throw new HttpError(400, "Assignee must be active");
            const rows = await tx.scrapeResult.findMany({
              where: {
                jobId: id,
                ...(input.resultIds ? { id: { in: input.resultIds } } : {}),
              },
            });
            if (
              input.resultIds &&
              rows.length !== new Set(input.resultIds).size
            )
              throw new HttpError(
                400,
                "Result selection must belong to this job",
              );
            const pending = rows.filter((r) => !r.imported);
            if (!pending.length)
              throw new HttpError(409, "Nothing left to import");
            let skippedDuplicates = 0,
              skippedNoPhone = 0;
            const contactIds: string[] = [];
            for (const row of pending) {
              let phone: string;
              try {
                phone = normalizePhone(row.phone || "");
              } catch {
                skippedNoPhone++;
                continue;
              }
              let contact = await tx.contact.findUnique({ where: { phone } });
              if (contact) skippedDuplicates++;
              else {
                contact = await tx.contact.create({
                  data: {
                    name: row.name,
                    phone,
                    originalPhone: row.phone,
                    company: row.name,
                    email: row.email,
                    synthetic: job.mode === "demo",
                    source:
                      job.mode === "demo" ? "Demo scraper" : "Google Maps",
                    assigneeId: input.assigneeId || null,
                  },
                });
                await tx.followUp.create({
                  data: {
                    contactId: contact.id,
                    note: `Imported from ${job.mode} scraper: ${job.query}`,
                    mode: "Note",
                    memberId: input.assigneeId || null,
                  },
                });
                contactIds.push(contact.id);
              }
              await tx.scrapeResult.update({
                where: { id: row.id },
                data: { imported: true, contactId: contact.id },
              });
            }
            const importedCount = await tx.scrapeResult.count({
              where: { jobId: id, imported: true },
            });
            await tx.scrapeJob.update({
              where: { id },
              data: { importedCount },
            });
            return {
              imported: contactIds.length,
              contactIds,
              skippedDuplicates,
              skippedNoPhone,
            };
          },
          { timeout: 30000 },
        );
        return json(result);
      }
    }
    if (resource === "whatsapp") {
      if (id === "config") {
        if (method === "GET")
          return json({
            ...(await waConfig()),
            evolutionKeySet: !!process.env.EVOLUTION_API_KEY,
            openwaKeySet: !!process.env.OPENWA_API_KEY,
          });
        if (method === "POST") {
          const data = z
            .object({
              mode: z.enum(["demo", "evolution", "openwa"]),
              evolutionUrl: z.string().url().nullable().optional(),
              evolutionInstance: nullable,
              openwaUrl: z.string().url().nullable().optional(),
              openwaSession: nullable,
            })
            .strict()
            .parse(await body(request));
          if (process.env.CRM_E2E === "1" && data.mode !== "demo")
            throw new HttpError(403, "Test runs only allow demo messaging");
          for (const value of [data.evolutionUrl, data.openwaUrl])
            if (
              value &&
              (!process.env.WA_GATEWAY_ORIGIN ||
                new URL(value).origin !==
                  new URL(process.env.WA_GATEWAY_ORIGIN).origin)
            )
              throw new HttpError(
                400,
                "Gateway must match server WA_GATEWAY_ORIGIN",
              );
          await prisma.appSetting.upsert({
            where: { key: "whatsapp" },
            update: { value: JSON.stringify(data) },
            create: {
              key: "whatsapp",
              value: JSON.stringify({ ...defaultWa, ...data }),
            },
          });
          return json(await waConfig());
        }
      }
      if (method === "POST" && ["status", "connect"].includes(id))
        return json(await waOperation(id, await waConfig()));
      if (method === "POST" && id === "test-send") {
        const data = z
          .object({ phone: z.string().trim().min(1).max(50) })
          .strict()
          .parse(await body(request));
        return json({
          ok: true,
          ...(await sendWhatsApp(
            data.phone,
            "CRM connection test",
            await waConfig(),
          )),
        });
      }
    }
    if (resource === "ai") {
      if (id === "config" && method === "GET")
        return json({
          providers: [
            {
              id: "demo",
              label: "Synthetic demo",
              style: "demo",
              defaultModel: "demo",
              models: ["demo"],
              baseUrl: "",
              keyHint: "",
              note: "Synthetic fixtures only; external AI providers are not implemented.",
              cfg: { model: null, baseUrl: null, enabled: true, keySet: false },
            },
          ],
        });
      if (id === "config" && method === "POST")
        throw new HttpError(
          501,
          "External AI providers are not configured in this checkout",
        );
    }
    if (resource === "campaigns") {
      if (method === "GET" && !id)
        return json(
          await prisma.campaign.findMany({
            orderBy: [{ createdAt: "desc" }, { id: "desc" }],
            take: 100,
          }),
        );
      if (method === "GET" && id) {
        const campaign = await prisma.campaign.findUnique({
          where: { id },
          include: {
            messages: {
              include: { contact: true },
              orderBy: { orderIndex: "asc" },
            },
          },
        });
        if (!campaign) throw new HttpError(404, "Campaign not found");
        return json(campaign);
      }
      if (method === "POST" && !id) {
        const data = z
          .object({
            name: text,
            message: z.string().trim().min(1).max(4000),
            contactIds: z.array(text).min(1).max(500),
          })
          .strict()
          .parse(await body(request));
        const ids = Array.from(new Set(data.contactIds));
        if (
          (await prisma.contact.count({ where: { id: { in: ids } } })) !==
          ids.length
        )
          throw new HttpError(400, "Unknown contacts");
        return json(
          await prisma.campaign.create({
            data: {
              name: data.name,
              message: data.message,
              total: ids.length,
              messages: {
                create: ids.map((contactId, orderIndex) => ({
                  contactId,
                  orderIndex,
                })),
              },
            },
          }),
          201,
        );
      }
      if (method === "POST" && id && action === "run") {
        const config = await waConfig();
        // Only one caller can claim the campaign; never automatically retry ambiguous external sends.
        const claimed = await prisma.campaign.updateMany({
          where: { id, status: "Draft" },
          data: { status: "Running" },
        });
        if (!claimed.count)
          throw new HttpError(409, "Campaign already claimed or not found");
        const campaign = await prisma.campaign.findUniqueOrThrow({
          where: { id },
          include: {
            messages: {
              include: { contact: true },
              orderBy: { orderIndex: "asc" },
            },
          },
        });
        let sentCount = 0,
          failedCount = 0;
        for (const msg of campaign.messages) {
          try {
            if (msg.contact.synthetic && config.mode !== "demo")
              throw new Error(
                "Synthetic recipients cannot receive real messages",
              );
            const text = campaign.message.replace(
              /\{\{(name|phone|company)\}\}/g,
              (_, key: "name" | "phone" | "company") => msg.contact[key] || "",
            );
            const sent = await sendWhatsApp(msg.contact.phone, text, config);
            await prisma.$transaction([
              prisma.message.update({
                where: { id: msg.id },
                data: {
                  status: "Sent",
                  providerId: sent.id,
                  sentAt: new Date(),
                },
              }),
              prisma.contact.update({
                where: { id: msg.contactId },
                data: { lastMessagedAt: new Date() },
              }),
            ]);
            sentCount++;
          } catch (error) {
            console.error("Campaign send failed", error);
            await prisma.message.update({
              where: { id: msg.id },
              data: {
                status: "Failed",
                error:
                  "Send failed or delivery uncertain. Check gateway before retrying.",
              },
            });
            failedCount++;
          }
        }
        await prisma.campaign.update({
          where: { id },
          data: {
            status: "Completed",
            sentCount,
            failedCount,
            completedAt: new Date(),
          },
        });
        return json({
          done: true,
          sentCount,
          failedCount,
          provider: config.mode,
        });
      }
    }
    throw new HttpError(404, "Endpoint not found");
  } catch (error) {
    if (error instanceof HttpError)
      return json({ error: error.message }, error.status);
    if (error instanceof z.ZodError || error instanceof SyntaxError)
      return json(
        {
          error: "Invalid request",
          details:
            error instanceof z.ZodError
              ? error.issues.map((i) => ({ path: i.path, message: i.message }))
              : undefined,
        },
        400,
      );
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === "P2002")
        return json({ error: "Record already exists" }, 409);
      if (error.code === "P2025")
        return json({ error: "Record not found" }, 404);
      if (error.code === "P2003")
        return json({ error: "Invalid related record" }, 400);
    }
    if (error instanceof Error && error.message === "Invalid phone number")
      return json({ error: error.message }, 400);
    console.error("API request failed", error);
    return json({ error: "Request failed; consult server logs" }, 500);
  }
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
