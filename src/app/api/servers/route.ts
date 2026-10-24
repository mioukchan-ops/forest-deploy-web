import { NextResponse } from "next/server";
import { authorizeServerRequest, listServerCards, listServerJobs, parseTarget } from "@/lib/server-control";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!authorizeServerRequest(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  const target = parseTarget(new URL(request.url).searchParams.get("target"));
  if (!target) return NextResponse.json({ error: "SERVER_TARGET_INVALID" }, { status: 400, headers });
  try { return NextResponse.json({ target, servers: await listServerCards(target), jobs: await listServerJobs() }, { headers }); }
  catch { return NextResponse.json({ error: "SERVER_STATUS_UNAVAILABLE" }, { status: 503, headers }); }
}
