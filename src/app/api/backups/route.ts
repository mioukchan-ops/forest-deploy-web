import { NextResponse } from "next/server";
import { readBackupStatuses } from "@/lib/backup-status";
import { validToken } from "@/lib/git-changes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!validToken(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  return NextResponse.json({ backups: await readBackupStatuses() }, { headers: { "Cache-Control": "no-store" } });
}
