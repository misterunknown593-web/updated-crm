import { NextRequest, NextResponse } from "next/server";
import { validSession } from "@/lib/session";

export async function middleware(request: NextRequest) {
  const path = request.nextUrl.pathname;
  // A destructive reset is never exposed, even to an authenticated administrator.
  if (path === "/api/admin/seed")
    return NextResponse.json(
      { error: "Database seeding is CLI-only" },
      { status: 410 },
    );
  // Gateway webhooks authenticate independently with a server-configured secret.
  if (path === "/api/whatsapp/webhook") return NextResponse.next();
  if (!["GET", "HEAD", "OPTIONS"].includes(request.method)) {
    const origin = request.headers.get("origin");
    let originAllowed = true;
    if (origin) {
      try {
        const parsed = new URL(origin);
        originAllowed = process.env.APP_ORIGIN
          ? origin === process.env.APP_ORIGIN
          : ["http:", "https:"].includes(parsed.protocol) &&
            parsed.host === request.headers.get("host");
      } catch {
        originAllowed = false;
      }
    }
    if (
      request.headers.get("sec-fetch-site") === "cross-site" ||
      !originAllowed
    ) {
      return NextResponse.json(
        { error: "Cross-origin mutation denied" },
        { status: 403 },
      );
    }
  }
  if (path === "/login" || path === "/api/auth/login")
    return NextResponse.next();
  if (!(await validSession(request.cookies.get("crm_session")?.value))) {
    return path.startsWith("/api/")
      ? NextResponse.json({ error: "Authentication required" }, { status: 401 })
      : NextResponse.redirect(new URL("/login", request.url));
  }
  const response = NextResponse.next();
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
