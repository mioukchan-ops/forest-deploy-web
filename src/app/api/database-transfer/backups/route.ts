import { NextResponse } from "next/server";
import { apiAuthorized } from "@/lib/admin-auth";
import { listTransferBackups, registeredTransferProjects } from "@/lib/database-transfer";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  if (!apiAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  try {
    const projectId = new URL(request.url).searchParams.get("projectId");
    if (!projectId || !registeredTransferProjects().some(project => project.id === projectId))
      return NextResponse.json({ error: "TRANSFER_PROJECT_UNKNOWN" }, { status: 404, headers });
    return NextResponse.json({ backups: listTransferBackups(projectId) }, { headers });
  } catch { return NextResponse.json({ error: "TRANSFER_BACKUP_LIST_UNAVAILABLE" }, { status: 503, headers }); }
}
