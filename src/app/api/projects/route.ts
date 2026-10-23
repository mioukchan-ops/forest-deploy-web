import { NextResponse } from "next/server";
import { discoverProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ projects: await discoverProjects() }, {
    headers: { "Cache-Control": "no-store" },
  });
}
