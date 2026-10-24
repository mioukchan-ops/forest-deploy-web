import { readFile, readdir } from "node:fs/promises";
import { join } from "node:path";
import { listJobs } from "./deploy-runner";
import type { BackupSelection } from "./backup-selection";
import { operatingPath } from "./runtime-path";

const stateRoot = operatingPath("ForestServer", "state");
const configFile = operatingPath("ForestServer", "config", "projects.json");

type RecordValue = Record<string, unknown>;
const object = (value: unknown): RecordValue | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? value as RecordValue : null;
const string = (value: unknown): string | null => typeof value === "string" ? value : null;
const parseJson = (value: string): unknown => JSON.parse(value.replace(/^\uFEFF/, ""));

export async function readReleaseHistory() {
  try {
    const jobs = await listJobs(100);
    const names = (await readdir(stateRoot)).filter((name) => /^release-[\d-]+\.json$/.test(name)).sort().reverse();
    const entries = await Promise.all(names.map(async (name) => {
      try {
        const value = object(parseJson(await readFile(join(stateRoot, name), "utf8")));
        if (!value) return null;
        const release = string(value.release) ?? name.slice(8, -5);
        const job = jobs.find(item => item.release === release);
        return {
          release,
          requestSource: job?.requestSource ?? null,
          backupSelection: (job?.backupSelection as BackupSelection | undefined) ?? null,
          reasonCode: job?.reasonCode ?? null,
          status: string(value.status) ?? "unknown",
          started: string(value.started),
          products: Array.isArray(value.products)
            ? value.products.map((item) => string(object(item)?.id)).filter((id): id is string => Boolean(id))
            : [],
        };
      } catch { return null; }
    }));
    return { available: true, entries: entries.filter((entry): entry is NonNullable<typeof entry> => entry !== null) };
  } catch { return { available: false, entries: [] }; }
}

export async function readConfiguredProjects() {
  try {
    const value = parseJson(await readFile(configFile, "utf8"));
    if (!Array.isArray(value)) return { available: false, projects: [] };
    return {
      available: true,
      projects: value.map((item) => object(item)).filter((item): item is RecordValue => item !== null)
        .map((item) => ({ id: string(item.id), runtimeMode: string(item.runtimeMode) }))
        .filter((item) => item.id !== null),
    };
  } catch { return { available: false, projects: [] }; }
}
