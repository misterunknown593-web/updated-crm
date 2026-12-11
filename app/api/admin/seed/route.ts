import { NextResponse } from "next/server";
// Kept as a tombstone for old clients; there is deliberately no process execution here.
export async function POST() {
  return NextResponse.json(
    { error: "Database seeding is CLI-only" },
    { status: 410 },
  );
}
