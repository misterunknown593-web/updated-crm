import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { createSession } from "@/lib/session";
import { HttpError, readJsonBody } from "@/lib/request";
import { z } from "zod";

// Bounded, process-local throttling; use ingress rate limiting for multi-instance deployments.
let attempts = 0;
let windowEnd = 0;
export async function POST(request: Request) {
  const password = process.env.CRM_ADMIN_PASSWORD;
  if (
    !password ||
    password.length < 16 ||
    !process.env.SESSION_SECRET ||
    process.env.SESSION_SECRET.length < 32
  ) {
    return NextResponse.json(
      {
        error:
          "Set CRM_ADMIN_PASSWORD (16+ characters) and SESSION_SECRET (32+ characters) on the server",
      },
      { status: 503 },
    );
  }
  if (Date.now() >= windowEnd) {
    attempts = 0;
    windowEnd = Date.now() + 60000;
  }
  if (++attempts > 20)
    return NextResponse.json(
      { error: "Too many attempts; retry in a minute" },
      { status: 429, headers: { "Retry-After": "60" } },
    );
  try {
    const body = z
      .object({ password: z.string().max(1024) })
      .strict()
      .parse(await readJsonBody(request, 4096));
    const supplied = typeof body.password === "string" ? body.password : "";
    if (
      supplied.length > 1024 ||
      !timingSafeEqual(
        createHash("sha256").update(supplied).digest(),
        createHash("sha256").update(password).digest(),
      )
    ) {
      return NextResponse.json(
        { error: "Invalid credentials" },
        { status: 401 },
      );
    }
    const response = NextResponse.json({ ok: true });
    response.cookies.set("crm_session", await createSession(), {
      httpOnly: true,
      sameSite: "strict",
      secure: process.env.NODE_ENV === "production",
      maxAge: 28800,
      path: "/",
    });
    response.headers.set("Cache-Control", "no-store");
    return response;
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof HttpError ? error.message : "Invalid request" },
      { status: error instanceof HttpError ? error.status : 400 },
    );
  }
}
