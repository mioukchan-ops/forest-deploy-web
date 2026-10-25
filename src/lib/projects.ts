import { readdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { operatingPath } from "./runtime-path.ts";

const LABEL = {
  unknown: "\uC54C \uC218 \uC5C6\uC74C",
  ready: "배포 대상 등록됨",
  setup: "\uC124\uC815 \uD544\uC694",
  offline: "개발 PC 연결 확인 필요",
} as const;

export type Project = {
  id: string;
  name: string;
  source: string;
  stack: "Next.js / React" | "Flutter" | "Node.js" | typeof LABEL.unknown;
  configured: boolean;
  sourceAvailable: boolean;
  status: typeof LABEL.ready | typeof LABEL.setup | typeof LABEL.offline;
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
  for (const runtime of configured ?? []) {
    if (/^[A-Za-z0-9_-]+$/.test(runtime.id) && !roots.has(runtime.id))
      roots.set(runtime.id, `\\\\${sourceServer}\\ForestSource-${runtime.id}`);
  }
  const projects = await Promise.all([...roots].map(async ([id, root]): Promise<Project | null> => {
    const runtime = configured?.find((item) => item.id === id);
    const known = Boolean(runtime || Object.hasOwn(mapping?.projects ?? {}, id) || id === "dongMng-web");
    const unavailable = (): Project | null => known ? { id, name: id, source: root, stack: LABEL.unknown,
      configured: Boolean(runtime), sourceAvailable: false, status: LABEL.offline, target: runtime?.directory ?? null } : null;
    try {
      if (!(await stat(root)).isDirectory()) return unavailable();
      const files = await readdir(root);
      if (!files.includes("package.json") && !files.includes("pubspec.yaml")) return unavailable();
      return { id, name: id, source: root, stack: await stackOf(root), configured: Boolean(runtime), sourceAvailable: true,
        status: runtime ? LABEL.ready : LABEL.setup, target: runtime?.directory ?? null };
    } catch { return unavailable(); }
  }));
  return projects.filter((project): project is Project => project !== null).sort((a, b) => a.name.localeCompare(b.name, "ko"));
}
