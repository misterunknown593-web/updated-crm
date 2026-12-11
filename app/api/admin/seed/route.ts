import { NextResponse } from "next/server";
import { execSync } from "child_process";
import path from "path";

// POST /api/admin/seed — demo seed, DATA PROTECTION ke saath:
//   default            → seed.mjs (khud skip karta hai agar DB populated hai — real data safe)
//   ?force=1           → explicit wipe + demo reseed (sirf jaan-boojh ke)
export async function POST(request: Request) {
  const force = new URL(request.url).searchParams.get("force") === "1";
  try {
    const seedPath = path.join(process.cwd(), "prisma", "seed.mjs");
    const out = execSync(`node "${seedPath}"${force ? " --force" : ""}`, {
      cwd: process.cwd(),
      timeout: 60000,
      stdio: "pipe",
    }).toString();
    const skipped = out.includes("Seed SKIPPED");
    return NextResponse.json({ ok: true, skipped, forced: force, message: skipped ? "Seed skipped — DB has data (protected)" : "Seed done" });
  } catch (e) {
    return NextResponse.json({ error: `Seed failed: ${(e as Error).message}` }, { status: 500 });
  }
}
