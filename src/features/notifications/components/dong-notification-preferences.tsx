"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { SwitchField } from "@/shared/components/switch-field";
import { Button } from "@/shared/components/ui/button";

import { useInteraction } from "@/shared/components/interaction-provider";

export type Setting = { master_id: string; master_code: string; master_name: string; master_description: string | null; is_active: boolean };
export type NotificationPreferenceTransport = { read: () => Promise<Setting[]>; save: (settings: Pick<Setting, "master_id" | "is_active">[]) => Promise<void> };
export function DongNotificationPreferences({ transport }: { transport: NotificationPreferenceTransport }) {
  const { confirm, notify } = useInteraction();
  const transportRef = useRef(transport);
  useEffect(() => { transportRef.current = transport; }, [transport]);
  const [saved, setSaved] = useState<Setting[]>([]);
  const [draft, setDraft] = useState<Setting[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    setLoading(true);
    try { const result = { settings: await transportRef.current.read() }; setSaved(result.settings as Setting[]); setDraft(result.settings as Setting[]); setError(""); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "알림 설정을 불러오지 못했습니다."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const changed = saved.some((setting) => draft.find((item) => item.master_id === setting.master_id)?.is_active !== setting.is_active);
  async function save() {
    if (busy || !changed) return;
    setBusy(true);
    if (!await confirm("개인 알림 설정을 저장할까요?", "선택한 알림 수신 설정을 함께 저장합니다.")) { setBusy(false); return; }
    setError("");
    try {
      const settings = draft.map(({ master_id, is_active }) => ({ master_id, is_active }));
      await transport.save(settings);

      setSaved(draft);
      notify("개인 알림 설정을 저장했습니다.", "success");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "알림 설정을 저장하지 못했습니다."); }
    finally { setBusy(false); }
  }
  async function cancel() {
    if (busy || !changed) return;
    setBusy(true);
    const discard = await confirm("개인 알림 설정 변경을 취소할까요?", "저장하지 않은 변경 사항이 사라집니다.");
    if (discard) { setDraft(saved); setError(""); }
    setBusy(false);
  }
  return <section className="erp-card dong-notification-preferences"><h2>개인 알림 설정</h2><p className="erp-help">로그인한 본인의 알림 수신 종류를 설정합니다.</p>
    {error && <><p className="erp-error" role="alert">{error}</p>{!changed && <Button onClick={() => void load()}>다시 조회</Button>}</>}
    {loading ? <p className="erp-empty" role="status">불러오는 중입니다.</p> : draft.length ? <div className="dong-notification-settings-grid">{draft.map((setting) => <article className="dong-notification-settings-card" key={setting.master_id}><SwitchField label={setting.master_name} description={setting.master_description || undefined} checked={setting.is_active} disabled={busy} onChange={(value) => setDraft((current) => current.map((item) => item.master_id === setting.master_id ? { ...item, is_active: value } : item))} /><small>{setting.master_code}</small></article>)}</div> : <p className="erp-empty">설정할 알림이 없습니다.</p>}
    {!loading && !!draft.length && <div className="record-actions action-strip"><Button disabled={!changed || busy} onClick={() => void cancel()}>취소</Button><Button variant="primary" disabled={!changed || busy} onClick={() => void save()}>{busy ? "저장 중" : "저장"}</Button></div>}
  </section>;
}
