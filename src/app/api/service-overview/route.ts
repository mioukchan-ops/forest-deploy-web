import { NextResponse } from "next/server";
import { apiAuthorized } from "@/lib/admin-auth";
import { listServerCards, listServerJobs, probeServerResponse } from "@/lib/server-control";
import { listDatabaseCards, listControlJobs } from "@/lib/database-control";
import { serviceGroups, summarizeServices } from "@/lib/service-overview";
import { invalidateStatusReads, readStatusSnapshot } from "@/lib/status-read-repository";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function readOverview(force = false) {
  const [serverJobs, databaseJobs, ...cards] = await Promise.all([
    listServerJobs().catch(() => null), listControlJobs().catch(() => null),
    ...serviceGroups.map(group => (group.resource === "server" ? listServerCards(group.target, undefined, undefined, force ? probeServerResponse : undefined) : listDatabaseCards(group.target)).catch(() => null)),
  ]);
  return { checkedAt: new Date().toISOString(), groups: serviceGroups.map((group, index) =>
    summarizeServices(group, cards[index], group.resource === "server" ? serverJobs : databaseJobs)) };
}
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!apiAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  const force = new URL(request.url).searchParams.get("refresh") === "1";
  if (force) invalidateStatusReads("overview", "databases:dev", "databases:prod");
  // Database probes share a three-second snapshot; do not add another cache lifetime to the summary.
  try { return NextResponse.json(await readStatusSnapshot("overview", () => readOverview(force), () => false), { headers }); }
  catch { return NextResponse.json({ error: "SERVICE_STATUS_UNAVAILABLE" }, { status: 503, headers }); }
}
