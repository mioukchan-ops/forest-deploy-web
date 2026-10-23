"use client";

import { useEffect, useMemo } from "react";
import { useInteraction } from "@/shared/components/interaction-provider";
import type { NotificationPreferenceTransport, Setting } from "../components/dong-notification-preferences";
import { query, QueryError } from "@/lib/query-repository";
import type { BatchStatus } from "@/lib/batch-status";
import type { DeployJob } from "@/lib/deploy-runner";
import type { readBackupStatuses } from "@/lib/backup-status";

const defaults: Setting[] = [
  { master_id: "deploy", master_code: "DEPLOY", master_name: "배포 장애", master_description: "웹을 열어 둔 동안 새 배포 실패·설정 오류와 상태 조회 장애를 알려줍니다.", is_active: true },
  { master_id: "backup", master_code: "BACKUP", master_name: "백업 장애", master_description: "DB·소스 백업 실패와 상태 확인 장애를 알려줍니다.", is_active: true },
  { master_id: "batch", master_code: "BATCH", master_name: "문제 생성 배치 장애", master_description: "배치 오류·중지·상태 갱신 지연을 알려줍니다. 장애는 30초마다 확인합니다.", is_active: true },
];
type Event = { category: string; key: string; version: string; message: string };

/** Existing status APIs are authoritative. Old deployment history is not replayed; current backup/batch incidents are shown once per open session. */
export function useDeploymentNotifications(account: string | undefined): NotificationPreferenceTransport {
  const { notify } = useInteraction();
  const transport = useMemo(() => {
    const key = `forest-deploy:notifications:${account ?? ""}`;
    const read = async () => {
      const raw = localStorage.getItem(key);
      const values: unknown = raw ? JSON.parse(raw) : null;
      return defaults.map(setting => ({ ...setting, is_active: values && typeof values === "object" && typeof (values as Record<string, unknown>)[setting.master_id] === "boolean" ? (values as Record<string, boolean>)[setting.master_id] : setting.is_active }));
    };
    return { read, async save(settings) {
      if (!account || settings.length !== defaults.length || defaults.some(d => settings.filter(s => s.master_id === d.master_id && typeof s.is_active === "boolean").length !== 1)) throw Error("알림 설정값을 확인해 주세요.");
      localStorage.setItem(key, JSON.stringify(Object.fromEntries(settings.map(s => [s.master_id, s.is_active]))));
    } } satisfies NotificationPreferenceTransport;
  }, [account]);

  useEffect(() => {
    if (!account) return;
    let busy = false;
    const previous = new Map<string, string>();
    const initialized = new Set<string>();
    const unavailable = new Map<string, number>();
    const controller = new AbortController();
    async function poll() {
      if (busy || controller.signal.aborted) return;
      busy = true;
      try {
        const enabled = await transport.read();
        const read = <T,>(url: string) => query<T>(url, { signal: controller.signal }).catch(error => {
          if (error instanceof QueryError && (error.status === 401 || error.status === 403)) return null;
          if (error instanceof Error && error.name === "AbortError") return null;
          throw error;
        });
        const responses = await Promise.allSettled([
          read<{ jobs: DeployJob[] }>("/api/deploy/status"),
          read<{ backups: Awaited<ReturnType<typeof readBackupStatuses>> }>("/api/backups"),
          read<BatchStatus>("/api/batch"),
        ]);
        if (controller.signal.aborted) return;
        const events: Event[] = [];
        const successful = new Set<string>();
        const [deploy, backups, batch] = responses;
        responses.forEach((response, index) => {
          const category = defaults[index].master_id, key = `connection:${category}`;
          if (response.status === "fulfilled") { unavailable.delete(category); previous.delete(key); }
          else {
            const count = (unavailable.get(category) ?? 0) + 1;
            unavailable.set(category, count);
            if (count >= 2) events.push({ category, key, version: "unavailable", message: `${defaults[index].master_name} · 상태 조회가 연속 실패했습니다. 연결 상태를 확인해 주세요.` });
          }
        });
        if (deploy.status === "fulfilled" && Array.isArray(deploy.value?.jobs)) {
          successful.add("deploy");
          for (const job of deploy.value.jobs) {
            const key = `deploy:${job.id}`;
            if (["failed", "blocked_configuration"].includes(job.status)) events.push({ category: "deploy", key, version: `${job.status}:${job.finishedAt ?? ""}:${job.reasonCode ?? ""}`, message: `${job.projectId} · ${job.status === "failed" ? "배포 실패" : "배포 설정 오류"}${job.reasonCode ? ` (${job.reasonCode})` : ""}` });
            else previous.set(key, String(job.status));
          }
        }
        if (backups.status === "fulfilled" && Array.isArray(backups.value?.backups)) {
          successful.add("backup");
          for (const backup of backups.value.backups) {
            if (backup.hasDatabase && ["failed", "unavailable"].includes(backup.state)) events.push({ category: "backup", key: `db:${backup.projectId}`, version: `${backup.state}:${backup.lastFailureAt}:${backup.failureCode}`, message: `${backup.projectId} · DB 백업 ${backup.state === "failed" ? "실패" : "상태 확인 불가"}${backup.failureCode ? ` (${backup.failureCode})` : ""}` });
            else previous.delete(`db:${backup.projectId}`);
            if (backup.hasSource && ["failed", "unavailable"].includes(backup.source?.status)) events.push({ category: "backup", key: `source:${backup.projectId}`, version: `${backup.source.status}:${backup.source.lastBackupAt}:${backup.source.release}:${backup.source.reasonCode}`, message: `${backup.projectId} · 소스 백업 ${backup.source.status === "failed" ? "실패" : "상태 확인 불가"}${backup.source.reasonCode ? ` (${backup.source.reasonCode})` : ""}` });
            else previous.delete(`source:${backup.projectId}`);
          }
        }
        if (batch.status === "fulfilled" && batch.value) {
          successful.add("batch");
          const state = batch.value;
          if (state.available === false || ["stopped", "error", "stale"].includes(state.operationalState)) events.push({ category: "batch", key: "batch", version: `${state.operationalState}:${state.stoppedAt}:${state.failureCode}`, message: `문제 생성 배치 · ${state.available === false ? "상태 확인 불가" : state.operationalState === "stale" ? "상태 갱신 지연" : "중지·오류"}${state.reasonKo ? ` · ${state.reasonKo}` : ""}${state.failureCode ? ` (${state.failureCode})` : ""}` });
          else previous.set("batch", String(state.operationalState));
        }
        const changed = events.filter(event => (event.category !== "deploy" || event.key.startsWith("connection:") || initialized.has("deploy")) && previous.get(event.key) !== event.version && enabled.find(s => s.master_id === event.category)?.is_active);
        for (const event of events) previous.set(event.key, event.version);
        for (const category of successful) initialized.add(category);
        if (changed.length) notify({ title: "장애 알림", message: changed.map(e => e.message).join("\n"), tone: "error" });
      } catch { /* Status/settings read failure never creates a success notification. */ }
      finally { busy = false; }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [account, notify, transport]);
  return transport;
}
