import { NextResponse } from "next/server";
import { authorized, listJobs } from "@/lib/deploy-runner";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
  if (!authorized(token, process.env.FOREST_DEPLOY_RUN_TOKEN))
    return NextResponse.json({ error: "RUN_AUTH_REQUIRED" }, { status: 401 });
  try { return NextResponse.json({ jobs: await listJobs(25, undefined, { includeProjectStatus: true }) }, { headers: { "Cache-Control": "no-store" } }); }
  catch { return NextResponse.json({ error: "QUEUE_UNAVAILABLE" }, { status: 503 }); }
}
