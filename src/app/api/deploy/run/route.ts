import { NextResponse } from "next/server";
import { authorized, enqueueJob } from "@/lib/deploy-runner";
import { discoverProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
  if (!authorized(token, process.env.FOREST_DEPLOY_RUN_TOKEN))
    return NextResponse.json({ error: "RUN_AUTH_REQUIRED" }, { status: 401 });
  let input: unknown;
  try { input = await request.json(); }
  catch { return NextResponse.json({ error: "RUN_INPUT_INVALID" }, { status: 400 }); }
  try {
    const requestSource = request.headers.get("x-forest-request-source") === "web" ? "web" : "ai";
    const job = await enqueueJob(input && typeof input === "object" && !Array.isArray(input) ? { ...input, source: requestSource } : input, await discoverProjects());
    if ("code" in job) return NextResponse.json({ error: job.code }, {
      status: job.code === "PROJECT_UNKNOWN" ? 404 : ["PROJECT_SOURCE_UNAVAILABLE", "DEPLOYMENT_ALREADY_ACTIVE", "QUEUE_BUSY"].includes(job.code) ? 409 : 400,
    });
    return NextResponse.json({ job }, { status: 202, headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "QUEUE_UNAVAILABLE" }, { status: 503 });
  }
}
