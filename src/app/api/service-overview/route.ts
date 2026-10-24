import { NextResponse } from "next/server";
import { apiAuthorized } from "@/lib/admin-auth";
import { listServerCards, listServerJobs } from "@/lib/server-control";
import { listDatabaseCards, listControlJobs } from "@/lib/database-control";
import { serviceGroups, summarizeServices } from "@/lib/service-overview";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
async function readOverview() {
  const [serverJobs, databaseJobs, ...cards] = await Promise.all([
    listServerJobs().catch(() => null), listControlJobs().catch(() => null),
    ...serviceGroups.map(group => (group.resource === "server" ? listServerCards(group.target) : listDatabaseCards(group.target)).catch(() => null)),
  ]);
  return { checkedAt: new Date().toISOString(), groups: serviceGroups.map((group, index) =>
    summarizeServices(group, cards[index], group.resource === "server" ? serverJobs : databaseJobs)) };
}
let pending: ReturnType<typeof readOverview> | null = null;
let completedAt = 0;
export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!apiAuthorized(request.headers.get("authorization"))) return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401, headers });
  // Share simultaneous dashboard reads, including one development DB probe per group.
  if (!pending || (completedAt && Date.now() - completedAt > 3000)) {
    completedAt = 0;
    pending = readOverview().then(value => { completedAt = Date.now(); return value; }).catch(error => { pending = null; throw error; });
  }
  try { return NextResponse.json(await pending, { headers }); }
  catch { return NextResponse.json({ error: "SERVICE_STATUS_UNAVAILABLE" }, { status: 503, headers }); }
}
