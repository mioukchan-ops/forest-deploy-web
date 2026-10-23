"use client";

// Dong profile image and modal fields, adapted to the existing read-only administrator context.
// Account editing stays with the existing account provider; this shell displays profile information.
import { useState } from "react";
import { Modal } from "@/shared/components/modal";
import { EntryFieldContext, Input } from "@/shared/components/ui/input";

export type Profile = { name: string; email: string; imageUrl: string | null };
const defaultProfileImage = "/brand/default-profile.png";
export function DongProfileImage({ src, alt = "", className }: { src?: string | null; alt?: string; className?: string }) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  let displaySrc = defaultProfileImage;
  if (src && failedSrc !== src) {
    try { if (new URL(src).protocol === "https:") displaySrc = src; }
    catch { /* Invalid or old photo links use the ERP fallback. */ }
  }
  const displayedSrc = displaySrc;
  return <img className={className} src={displayedSrc} alt={displayedSrc === defaultProfileImage ? "" : alt}
    onError={() => { if (displayedSrc !== defaultProfileImage && src) setFailedSrc(src); }} />;
}

export function DongProfileEditor({ close, profile, error }: { close: () => void; profile: Profile | null; error: boolean }) {
  return <Modal title="내 프로필" onClose={close}><div className="erp-editor-form">
    {error ? <p className="erp-error" role="alert">프로필을 불러오지 못했습니다.</p> : !profile ?
      <p role="status" className="dong-profile-loading"><span className="forest-loading-tree" aria-hidden="true" />프로필을 불러오는 중입니다.</p> :
      <fieldset className="erp-form-fields"><EntryFieldContext.Provider value><div className="dong-profile-fields">
        <div className="record-media-tools"><div className="record-media-picture"><DongProfileImage className="record-media-avatar" src={profile.imageUrl} alt="내 프로필 사진" /></div><div className="record-media-actions"><strong>프로필 사진</strong></div></div>
        <Input type="email" aria-label="이메일" value={profile.email} readOnly />
        <Input aria-label="이름" value={profile.name} readOnly />
      </div></EntryFieldContext.Provider></fieldset>}
  </div></Modal>;
}
