export type ServiceGroup = { resource: "server" | "database"; target: "dev" | "prod" };
export type ServiceSummary = ServiceGroup & { available: boolean; total: number | null; running: number | null;
  stopped: number | null; processing: number | null; attention: number | null; firstDeploymentRequired: number | null };
export const serviceGroups: ServiceGroup[] = [
  { resource: "server", target: "dev" }, { resource: "server", target: "prod" },
  { resource: "database", target: "dev" }, { resource: "database", target: "prod" },
];

/** Unknown or unavailable items must never be counted as stopped or healthy. */
export function summarizeServices(group: ServiceGroup, cards: { id: string; state: string; reason?: string }[] | null,
  jobs: { target: string; status: string; serverId?: string; databaseId?: string }[] | null): ServiceSummary {
  if (!cards || !jobs) return { ...group, available: false, total: null, running: null, stopped: null, processing: null, attention: null, firstDeploymentRequired: null };
  const active = new Set(jobs.filter(job => job.target === group.target && ["queued", "validating", "executing", "checking"].includes(job.status))
    .map(job => group.resource === "server" ? job.serverId : job.databaseId));
  const result: ServiceSummary = { ...group, available: true, total: cards.length, running: 0, stopped: 0, processing: 0, attention: 0, firstDeploymentRequired: 0 };
  for (const card of cards) {
    const state = active.has(card.id) ? "processing" : card.state;
    const key = state === "running" || state === "stopped" || state === "processing" ? state : "attention";
    result[key]!++;
    if (key === "attention" && group.resource === "server" && group.target === "dev" && card.reason === "DEV_FIRST_DEPLOY_REQUIRED") result.firstDeploymentRequired!++;
  }
  return result;
}
