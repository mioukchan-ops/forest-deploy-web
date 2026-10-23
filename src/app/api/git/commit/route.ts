import { NextResponse } from "next/server";
import { discoverProjects } from "@/lib/projects";
import { commitSelected, GitRequestError, requireProject, validToken } from "@/lib/git-changes";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  if (!validToken(request.headers.get("authorization")))
    return NextResponse.json({ error: "AUTH_REQUIRED" }, { status: 401 });
  let input: Record<string, unknown>;
  try {
    const value: unknown = await request.json();
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error();
    input = value as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "INPUT_INVALID" }, { status: 400 }); }
  try {
    const root = requireProject(input.projectId, await discoverProjects());
    return NextResponse.json(await commitSelected(root, input), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof GitRequestError ? error.code : "GIT_COMMIT_FAILED" },
      { status: error instanceof GitRequestError ? error.status : 500 });
  }
}
