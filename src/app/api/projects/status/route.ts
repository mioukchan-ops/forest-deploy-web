import { NextResponse } from "next/server";
import { authorized, listJobs } from "@/lib/deploy-runner";
import { discoverProjects } from "@/lib/projects";
import { getGitSummary, requireProject } from "@/lib/git-changes";
import { targetStatus } from "@/lib/project-deploy-status";

export const dynamic = "force-dynamic";
let discoveryCache: { until: number; value: ReturnType<typeof discoverProjects> } | null = null;

function projectsForStatus() {
  if (!discoveryCache || discoveryCache.until < Date.now())
    discoveryCache = { until: Date.now() + 10_000, value: discoverProjects() };
  return discoveryCache.value;
}

export async function GET(request: Request) {
  const token = request.headers.get("authorization")?.replace(/^Bearer /, "") ?? null;
  if (!authorized(token, process.env.FOREST_DEPLOY_RUN_TOKEN))
    return NextResponse.json({ error: "RUN_AUTH_REQUIRED" }, { status: 401 });
  const projectId = new URL(request.url).searchParams.get("projectId");
  const projects = await projectsForStatus();
  let sourceRoot: string;
  try { sourceRoot = requireProject(projectId, projects); }
  catch { return NextResponse.json({ error: "PROJECT_UNKNOWN" }, { status: 404 }); }
  const checkedAt = new Date().toISOString();
  const source: { state: "changed" | "clean" | "unknown"; head: string | null; changedFileCount: number | null } =
    { state: "unknown", head: null, changedFileCount: null };
  let jobs = null;
  try {
    const summary = await getGitSummary(sourceRoot);
    source.head = summary.head;
    source.changedFileCount = summary.changedFileCount;
    source.state = summary.changed ? "changed" : "clean";
  } catch { /* A disconnected source share remains unknown. */ }
  try { jobs = await listJobs(100); } catch { /* Queue state remains unknown. */ }
  return NextResponse.json({ projectId, checkedAt, source,
    targets: { dev: targetStatus(projectId!, "dev", source, jobs), prod: targetStatus(projectId!, "prod", source, jobs) } },
    { headers: { "Cache-Control": "no-store" } });
}
