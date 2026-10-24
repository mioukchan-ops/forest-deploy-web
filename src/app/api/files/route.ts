import { NextResponse } from "next/server";
import { validToken } from "@/lib/git-changes";
import { readSourceBackupListing } from "@/lib/file-backup-list";
import { invalidateStatusReads } from "@/lib/status-read-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!validToken(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  const target = new URL(request.url).searchParams.get("target");
  if (target !== "dev" && target !== "prod")
    return NextResponse.json({ error: "TARGET_INVALID" }, { status: 400, headers: { "Cache-Control": "no-store" } });
  if (target === "dev" && new URL(request.url).searchParams.get("refresh") === "1") invalidateStatusReads("files:dev");
  return NextResponse.json(await readSourceBackupListing(target), { headers: { "Cache-Control": "no-store" } });
}
