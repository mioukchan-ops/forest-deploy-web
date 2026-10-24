import { NextResponse } from "next/server";
import { authorizeManualBackup, listManualJobsForStatus, readManualJobForStatus, requestManualBackup, unavailableManualTargets } from "@/lib/manual-backup";
import { invalidateStatusReads } from "@/lib/status-read-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  if (!authorizeManualBackup(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  const params = new URL(request.url).searchParams;
  const target = params.get("target");
  if (target !== null && target !== "dev" && target !== "prod") return NextResponse.json({ error: "TARGET_INVALID" }, { status: 400, headers });
  const id = params.get("jobId");
  if (!id) { const [jobs, unavailableTargets] = await Promise.all([listManualJobsForStatus(), target === "prod" ? Promise.resolve([]) : unavailableManualTargets()]);
    return NextResponse.json({ jobs, unavailableTargets }, { headers }); }
  const job = await readManualJobForStatus(id);
  return job ? NextResponse.json({ job }, { headers }) : NextResponse.json({ error: "BACKUP_JOB_UNKNOWN" }, { status: 404, headers });
}
export async function POST(request: Request) {
  if (!authorizeManualBackup(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  let input: unknown;
  try { const text = await request.text(); if (text.length > 1024) throw Error(); input = JSON.parse(text); }
  catch { return NextResponse.json({ error: "BACKUP_REQUEST_INVALID" }, { status: 400, headers }); }
  try {
    const result = await requestManualBackup(input, request.headers.get("x-forest-request-source") === "web" ? "web" : "ai");
    if ("job" in result) invalidateStatusReads("files:dev");
    return NextResponse.json("job" in result ? { job: result.job } : { error: result.error }, { status: result.status, headers });
  } catch { return NextResponse.json({ error: "BACKUP_UNAVAILABLE" }, { status: 503, headers }); }
}
