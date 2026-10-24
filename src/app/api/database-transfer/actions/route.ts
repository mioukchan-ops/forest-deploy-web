import { NextResponse } from "next/server";
import { apiAuthorized } from "@/lib/admin-auth";
import { requestTransfer } from "@/lib/database-transfer";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };
export async function POST(request: Request) {
  if (!apiAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  let input: unknown;
  try { const text = await request.text(); if (text.length > 1024) throw Error(); input = JSON.parse(text); }
  catch { return NextResponse.json({ error: "TRANSFER_REQUEST_INVALID" }, { status: 400, headers }); }
  try {
    const result = await requestTransfer(input, request.headers.get("x-forest-request-source") === "web" ? "web" : "ai");
    return NextResponse.json("error" in result ? { error: result.error } : { job: result.job }, { status: result.status, headers });
  } catch { return NextResponse.json({ error: "TRANSFER_UNAVAILABLE" }, { status: 503, headers }); }
}
