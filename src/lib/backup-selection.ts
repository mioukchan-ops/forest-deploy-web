/** Shared by the web request, AI request validation and operating backup worker. */
export type BackupSelection = { source: boolean; database: boolean };
export const deploymentDatabases: Record<string, string | null> = {
  vastForest: "vastForest", "vastForest-erp": "vastForest-erp", "dongMng-web": "dongMng-web",
  "edu-ai-admin-web": "edu-ai", "edu-ai-student-web": "edu-ai", "edu-ai-academy-web": "edu-ai", "edu-ai-parent-web": "edu-ai",
  "forest-deploy-web": null,
};
export function parseBackupSelection(value: unknown): BackupSelection | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const input = value as Record<string, unknown>;
  if (Object.keys(input).length !== 2 || typeof input.source !== "boolean" || typeof input.database !== "boolean") return null;
  return { source: input.source, database: input.database };
}
