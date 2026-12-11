import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { normalizePhone } from "@/lib/phone.mjs";
import { HttpError, readJsonBody } from "@/lib/request";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const expected = process.env.WHATSAPP_WEBHOOK_SECRET;
  if (!expected || expected.length < 32)
    return NextResponse.json(
      { error: "Webhook is not configured" },
      { status: 503 },
    );
  const supplied = request.headers.get("authorization") || "";
  if (
    !timingSafeEqual(
      createHash("sha256").update(supplied).digest(),
      createHash("sha256").update(`Bearer ${expected}`).digest(),
    )
  )
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  try {
    const payload = z
      .object({
        event: z.string(),
        instance: z.string().max(120).optional(),
        data: z.unknown(),
      })
      .parse(await readJsonBody(request));
    if (
      payload.event !== "MESSAGES_UPSERT" &&
      payload.event !== "messages.upsert"
    )
      return NextResponse.json({ handled: "event-ignored" });
    const data = z
      .object({
        key: z.object({
          id: z.string().min(1).max(200),
          remoteJid: z.string().max(100),
          fromMe: z.boolean(),
        }),
        message: z.object({
          conversation: z.string().max(4000).optional(),
          extendedTextMessage: z
            .object({ text: z.string().max(4000) })
            .optional(),
        }),
      })
      .parse(payload.data);
    if (data.key.fromMe)
      return NextResponse.json({ handled: "outbound-ignored" });
    if (!data.key.remoteJid.endsWith("@s.whatsapp.net"))
      return NextResponse.json({ handled: "non-direct-message-ignored" });
    const phone = normalizePhone("+" + data.key.remoteJid.split("@")[0]);
    const contact = await prisma.contact.findUnique({ where: { phone } });
    if (!contact) return NextResponse.json({ handled: "contact-not-found" });
    const note =
      data.message.conversation || data.message.extendedTextMessage?.text;
    if (!note) return NextResponse.json({ handled: "non-text-ignored" });
    await prisma.followUp.upsert({
      where: {
        externalId: `wa:${payload.instance || "default"}:${data.key.id}`,
      },
      update: {},
      create: {
        externalId: `wa:${payload.instance || "default"}:${data.key.id}`,
        contactId: contact.id,
        note,
        mode: "WhatsApp",
      },
    });
    return NextResponse.json({ handled: "followup", contactId: contact.id });
  } catch (error) {
    if (error instanceof HttpError)
      return NextResponse.json(
        { error: error.message },
        { status: error.status },
      );
    if (
      error instanceof z.ZodError ||
      (error instanceof Error && error.message === "Invalid phone number")
    )
      return NextResponse.json(
        { error: "Invalid webhook payload" },
        { status: 400 },
      );
    console.error("Webhook persistence failed", error);
    return NextResponse.json(
      { error: "Webhook persistence failed; retry later" },
      { status: 500 },
    );
  }
}
