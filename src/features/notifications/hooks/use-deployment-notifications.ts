"use client";

import { useEffect, useMemo } from "react";
import { useInteraction } from "@/shared/components/interaction-provider";
import type { NotificationPreferenceTransport, Setting } from "../components/dong-notification-preferences";

const defaults: Setting[] = [
  { master_id: "deploy", master_code: "DEPLOY", master_name: "배포 완료·오류", master_description: "배포 웹을 열어 둔 동안 새 배포 결과를 알려줍니다.", is_active: true },
  { master_id: "backup", master_code: "BACKUP", master_name: "백업 완료·오류", master_description: "DB·소스 백업의 새 완료 또는 실패 기록을 알려줍니다.", is_active: true },
  { master_id: "batch", master_code: "BATCH", master_name: "문제 생성 배치 중지·오류", master_description: "문제 생성 배치가 중지되거나 오류가 발생하면 알려줍니다.", is_active: true },
];
type Event = { category: string; key: string; version: string; message: string; error: boolean };

/** Existing status APIs remain the authority. Opening the web establishes a baseline, without replaying old alerts. */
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
    const controller = new AbortController();
    async function poll() {
      if (busy || controller.signal.aborted) return;
      busy = true;
      try {
        const enabled = await transport.read();
        const sources = ["/api/deploy/status", "/api/backups", "/api/batch"];
        const responses = await Promise.allSettled(sources.map(async url => {
          const response = await fetch(url, { cache: "no-store", signal: controller.signal });
          if (!response.ok) throw Error("STATUS_UNAVAILABLE");
          return response.json();
        }));
        if (controller.signal.aborted) return;
        const events: Event[] = [];
        const successful = new Set<string>();
        const [deploy, backups, batch] = responses;
        if (deploy.status === "fulfilled" && Array.isArray(deploy.value.jobs)) {
          successful.add("deploy");
          for (const job of deploy.value.jobs) if (["deployed", "rolled_back", "failed", "cancelled", "blocked_configuration"].includes(job.status)) events.push({ category: "deploy", key: `deploy:${job.id}`, version: `${job.status}:${job.finishedAt ?? ""}`, message: `${job.projectId} · ${job.status === "deployed" ? "배포 완료" : job.status === "rolled_back" ? "복구 완료" : "배포 중지·오류"}${job.reasonCode ? ` (${job.reasonCode})` : ""}`, error: !["deployed", "rolled_back"].includes(job.status) });
        }
        if (backups.status === "fulfilled" && Array.isArray(backups.value.backups)) {
          successful.add("backup");
          for (const backup of backups.value.backups) {
            if (backup.hasDatabase && ["success", "failed"].includes(backup.state)) events.push({ category: "backup", key: `db:${backup.projectId}`, version: `${backup.state}:${backup.lastSuccessAt}:${backup.lastFailureAt}`, message: `${backup.projectId} · DB 백업 ${backup.state === "success" ? "완료" : "실패"}`, error: backup.state === "failed" });
            if (backup.hasSource && ["verified", "failed"].includes(backup.source?.status)) events.push({ category: "backup", key: `source:${backup.projectId}`, version: `${backup.source.status}:${backup.source.lastBackupAt}:${backup.source.sha256}`, message: `${backup.projectId} · 소스 백업 ${backup.source.status === "verified" ? "완료" : "실패"}`, error: backup.source.status === "failed" });
          }
        }
        if (batch.status === "fulfilled" && batch.value.available !== false) {
          successful.add("batch");
          const state = batch.value;
          if (["stopped", "error"].includes(state.operationalState)) events.push({ category: "batch", key: "batch", version: `${state.operationalState}:${state.stoppedAt}:${state.failureCode}`, message: `문제 생성 배치 중지${state.reasonKo ? ` · ${state.reasonKo}` : state.failureCode ? ` · ${state.failureCode}` : ""}`, error: state.operationalState === "error" });
          else previous.set("batch", String(state.operationalState));
        }
        const changed = events.filter(event => initialized.has(event.category) && previous.get(event.key) !== event.version && enabled.find(s => s.master_id === event.category)?.is_active);
        for (const event of events) previous.set(event.key, event.version);
        for (const category of successful) initialized.add(category);
        if (changed.length) notify(changed.map(e => e.message).join("\n"), changed.some(e => e.error) ? "warning" : "success");
      } catch { /* Status/settings read failure never creates a success notification. */ }
      finally { busy = false; }
    }
    void poll();
    const timer = window.setInterval(() => void poll(), 30_000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [account, notify, transport]);
  return transport;
}
