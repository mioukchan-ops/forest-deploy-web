import { NextResponse } from "next/server";
import { discoverProjects } from "@/lib/projects";
import { getGitChanges, GitRequestError, requireProject, validToken } from "@/lib/git-changes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  if (!validToken(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  try {
    const projectId = new URL(request.url).searchParams.get("projectId");
    const root = requireProject(projectId, await discoverProjects());
    return NextResponse.json(await getGitChanges(root), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof GitRequestError ? error.code : "GIT_STATUS_FAILED" },
      { status: error instanceof GitRequestError ? error.status : 500 });
  }
}
