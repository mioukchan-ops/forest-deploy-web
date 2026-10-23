import { NextResponse } from "next/server";
import { createDeployPlan } from "@/lib/deploy-plan";
import { discoverProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  let input: unknown;
  try { input = await request.json(); }
  catch { return NextResponse.json({ error: "INVALID_JSON" }, { status: 400 }); }
  const result = createDeployPlan(input, await discoverProjects());
  return NextResponse.json(result, {
    status: "error" in result ? result.status : 200,
    headers: { "Cache-Control": "no-store" },
  });
}
