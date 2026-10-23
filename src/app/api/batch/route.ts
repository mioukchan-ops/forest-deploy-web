import { NextResponse } from "next/server";
import { readBatchStatus } from "@/lib/batch-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json(await readBatchStatus(), {
    headers: { "Cache-Control": "no-store" },
  });
}
