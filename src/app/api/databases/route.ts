import { NextResponse } from "next/server";
import { authorizeDatabaseRequest, listControlJobs, listDatabaseCards, parseTarget } from "@/lib/database-control";
import { invalidateStatusReads } from "@/lib/status-read-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const headers = { "Cache-Control": "no-store" };

export async function GET(request: Request) {
  if (!authorizeDatabaseRequest(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  const target = parseTarget(new URL(request.url).searchParams.get("target"));
  if (!target) return NextResponse.json({ error: "DATABASE_TARGET_INVALID" }, { status: 400, headers });
  if (new URL(request.url).searchParams.get("refresh") === "1") invalidateStatusReads(`databases:${target}`, "overview");
  try {
    const [cards, jobs] = await Promise.all([listDatabaseCards(target), listControlJobs()]);
    const active = new Set(jobs.filter((job) => job.target === target && ["queued", "validating", "executing", "checking"].includes(job.status))
      .map((job) => job.databaseId));
    const databases = cards.map((card) => active.has(card.id) ? { ...card, state: "processing", actions: { start: false, stop: false, restart: false },
      reason: "DATABASE_OPERATION_IN_PROGRESS" } : card);
    return NextResponse.json({ target, databases, jobs }, { headers });
  }
  catch { return NextResponse.json({ error: "DATABASE_STATUS_UNAVAILABLE" }, { status: 503, headers }); }
}
