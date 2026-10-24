import { NextResponse } from "next/server";
import { apiAuthorized } from "@/lib/admin-auth";
import { listTransferBackups, listTransferJobs, registeredTransferProjects } from "@/lib/database-transfer";
import { existsSync } from "node:fs";
import { operatingPath } from "@/lib/runtime-path";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  if (!apiAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  try {
    const projects = registeredTransferProjects();
    const projectId = new URL(request.url).searchParams.get("projectId");
    if (projectId && !projects.some(item => item.id === projectId)) return NextResponse.json({ error: "TRANSFER_PROJECT_UNKNOWN" }, { status: 404, headers });
    return NextResponse.json({ projects, jobs: await listTransferJobs(),
      available: existsSync(operatingPath("ForestDeploy", "tools", "database-transfer-worker.mjs")) &&
        existsSync(operatingPath("ForestServer", "runtime", "node-v24.21.0-win-x64", "node.exe")),
      fullTransferAvailable: false, fullTransferReason: "TRANSFER_FULL_REPLACEMENT_UNAVAILABLE",
      backups: projectId ? listTransferBackups(projectId) : [] }, { headers });
  } catch { return NextResponse.json({ error: "TRANSFER_STATUS_UNAVAILABLE" }, { status: 503, headers }); }
}
