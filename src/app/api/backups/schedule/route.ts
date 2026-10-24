import { NextResponse } from "next/server";
import { apiAuthorized } from "@/lib/admin-auth";
import { readSchedule, readScheduleRun, saveSchedule, ScheduleError } from "@/lib/backup-schedule";

export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
function denied(request: Request) {
  return !apiAuthorized(request.headers.get("authorization"));
}
function failure(error: unknown) {
  return error instanceof ScheduleError
    ? NextResponse.json({ error: error.message }, { status: error.status, headers })
    : NextResponse.json({ error: "SCHEDULE_UNAVAILABLE" }, { status: 503, headers });
}
export async function GET(request: Request) {
  if (denied(request)) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  try { return NextResponse.json({ ...readSchedule(), lastRun: readScheduleRun() }, { headers }); }
  catch (error) { return failure(error); }
}
export async function PUT(request: Request) {
  if (denied(request)) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  let input: unknown;
  try {
    const text = await request.text();
    if (text.length > 2048) return NextResponse.json({ error: "SCHEDULE_INVALID" }, { status: 400, headers });
    input = JSON.parse(text);
  } catch { return NextResponse.json({ error: "SCHEDULE_INVALID" }, { status: 400, headers }); }
  if (!input || typeof input !== "object" || Array.isArray(input)) return NextResponse.json({ error: "SCHEDULE_INVALID" }, { status: 400, headers });
  const body = input as Record<string, unknown>;
  try { return NextResponse.json({ ...saveSchedule(body.schedule, body.expectedRevision), lastRun: readScheduleRun() }, { headers }); }
  catch (error) { return failure(error); }
}
