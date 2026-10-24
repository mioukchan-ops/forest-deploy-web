import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { operatingPath } from "./runtime-path";

const LABEL = {
  unknown: "\uC54C \uC218 \uC5C6\uC74C",
  ready: "\uBC30\uD3EC \uC124\uC815\uB428",
  setup: "\uC124\uC815 \uD544\uC694",
} as const;

export type Project = {
  id: string;
  name: string;
  source: string;
  stack: "Next.js / React" | "Flutter" | "Node.js" | typeof LABEL.unknown;
  configured: boolean;
  status: typeof LABEL.ready | typeof LABEL.setup;
  target: string | null;
};

type SourceMapping = { projects?: Record<string, string> };
type RuntimeProject = { id: string; directory: string };

const sourceMapFile = process.env.FOREST_SOURCE_MAP ?? operatingPath("ForestServer", "environments", "source-drives.json");
const runtimeMapFile = process.env.FOREST_RUNTIME_MAP ?? operatingPath("ForestServer", "config", "projects.json");
const sourceServer = process.env.FOREST_SOURCE_SERVER ?? "192.168.0.2";
const sourceRoot = process.env.FOREST_SOURCE_ROOT ?? `\\\\${sourceServer}\\ForestSource`;

async function readJson<T>(file: string): Promise<T | null> {
  try { return JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")) as T; }
  catch { return null; }
}

async function isFile(file: string): Promise<boolean> {
  try { return (await stat(file)).isFile(); }
  catch { return false; }
}

async function stackOf(root: string): Promise<Project["stack"]> {
  if (await isFile(path.join(root, "pubspec.yaml"))) return "Flutter";
  const pkg = await readJson<{ dependencies?: Record<string, string>; devDependencies?: Record<string, string> }>(path.join(root, "package.json"));
  if (!pkg) return LABEL.unknown;
  const deps = { ...pkg.dependencies, ...pkg.devDependencies };
  return deps.next || deps.react ? "Next.js / React" : "Node.js";
}

export async function discoverProjects(): Promise<Project[]> {
  const mapping = await readJson<SourceMapping>(sourceMapFile);
  const configured = await readJson<RuntimeProject[]>(runtimeMapFile);
  const projects: Project[] = [];
  const roots = new Map<string, string>();
  try {
    for (const entry of await readdir(sourceRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && /^[A-Za-z0-9_-]+$/.test(entry.name))
        roots.set(entry.name, path.join(sourceRoot, entry.name));
    }
  } catch { /* The shared source root may be offline; mapped shares remain available. */ }
  for (const [id, drive] of Object.entries(mapping?.projects ?? {})) {
    if (/^[A-Za-z0-9_-]+$/.test(id) && /^[A-Za-z]$/.test(drive) && !roots.has(id))
      roots.set(id, `\\\\${sourceServer}\\ForestSource-${id}`);
  }
  roots.set("dongMng-web", `\\\\${sourceServer}\\ForestSource-dongMng-web`);
  for (const [id, root] of roots) {
    try {
      if (!(await stat(root)).isDirectory()) continue;
      const files = await readdir(root);
      if (!files.includes("package.json") && !files.includes("pubspec.yaml")) continue;
      const runtime = configured?.find((item) => item.id === id);
      projects.push({ id, name: id, source: root, stack: await stackOf(root), configured: Boolean(runtime),
        status: runtime ? LABEL.ready : LABEL.setup, target: runtime?.directory ?? null });
    } catch { /* An offline or inaccessible share is not a deployable project. */ }
  }
  return projects.sort((a, b) => a.name.localeCompare(b.name, "ko"));
}
