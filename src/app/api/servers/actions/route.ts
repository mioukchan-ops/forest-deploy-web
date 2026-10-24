import { NextResponse } from "next/server";
import { authorizeServerRequest, requestServerControl } from "@/lib/server-control";
import { invalidateStatusReads } from "@/lib/status-read-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function POST(request: Request) {
  if (!authorizeServerRequest(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  let input: unknown;
  try { const text = await request.text(); if (text.length > 1024) throw Error(); input = JSON.parse(text); }
  catch { return NextResponse.json({ error: "SERVER_REQUEST_INVALID" }, { status: 400, headers }); }
  try {
    const source = request.headers.get("x-forest-request-source") === "web" ? "web" : "ai";
    const result = await requestServerControl(input, source);
    if ("job" in result) invalidateStatusReads("overview");
    return NextResponse.json("error" in result ? { error: result.error } : { job: result.job }, { status: result.status, headers });
  } catch { return NextResponse.json({ error: "SERVER_CONTROL_UNAVAILABLE" }, { status: 503, headers }); }
}
