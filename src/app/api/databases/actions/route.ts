import { NextResponse } from "next/server";
import { authorizeDatabaseRequest, requestControl } from "@/lib/database-control";
import { invalidateStatusReads } from "@/lib/status-read-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!authorizeDatabaseRequest(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  let input: unknown;
  try { const text = await request.text(); if (text.length > 1024) throw Error(); input = JSON.parse(text); }
  catch { return NextResponse.json({ error: "DATABASE_REQUEST_INVALID" }, { status: 400, headers }); }
  try {
    const result = await requestControl(input, request.headers.get("x-forest-request-source") === "web" ? "web" : "ai");
    if (result.job) invalidateStatusReads(`databases:${result.job.target}`, "overview");
    return NextResponse.json("error" in result ? { error: result.error } : { job: result.job }, { status: result.status, headers });
  } catch { return NextResponse.json({ error: "DATABASE_CONTROL_UNAVAILABLE" }, { status: 503, headers }); }
}
