import { NextResponse } from "next/server";
import { authorizeManualBackup, listManualJobsForStatus, readManualJobForStatus, requestManualBackup, unavailableManualTargets } from "@/lib/manual-backup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function GET(request: Request) {
  if (!authorizeManualBackup(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  const id = new URL(request.url).searchParams.get("jobId");
  if (!id) { const [jobs, unavailableTargets] = await Promise.all([listManualJobsForStatus(), unavailableManualTargets()]);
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
    return NextResponse.json("job" in result ? { job: result.job } : { error: result.error }, { status: result.status, headers });
  } catch { return NextResponse.json({ error: "BACKUP_UNAVAILABLE" }, { status: 503, headers }); }
}
