"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DatabaseBackup, FolderKanban, History, LayoutDashboard, LogOut, Menu, Rocket, Settings2, UserRound } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SidebarChrome } from "@/shared/components/sidebar-chrome";
import { ScreenTemplateTools } from "@/shared/components/screen-template-tools";
import { useSidebarLayout } from "@/features/administrators/hooks/use-sidebar-layout";
import { Button } from "@/shared/components/ui/button";

const items = [
  { href: "/", label: "대시보드", icon: LayoutDashboard },
  { href: "/projects", label: "프로젝트", icon: FolderKanban },
  { href: "/deploy", label: "배포", icon: Rocket },
  { href: "/history", label: "배포 기록", icon: History },
  { href: "/backups", label: "DB 백업", icon: DatabaseBackup },
  { href: "/settings", label: "설정", icon: Settings2 },
];
type Profile = { name: string; email: string };
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const layout = useSidebarLayout("administrator");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const isLogin = pathname === "/login";
  useEffect(() => {
    if (isLogin) return;
    const controller = new AbortController();
    fetch("/api/auth/profile", { cache: "no-store", signal: controller.signal })
      .then(async response => { if (!response.ok) throw Error("PROFILE_UNAVAILABLE"); return response.json() as Promise<Profile>; })
      .then(value => { setProfile(value); setProfileError(false); })
      .catch(() => { if (!controller.signal.aborted) setProfileError(true); });
    return () => controller.abort();
  }, [isLogin]);
  if (isLogin) return children;
  const selected = items.find(item => item.href === pathname) ?? items[0];
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true); setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw Error("LOGOUT_FAILED");
      window.location.assign("/login");
    } catch { setLogoutError("로그아웃하지 못했습니다. 다시 시도해 주세요."); setLoggingOut(false); }
  }
  return <><ScreenTemplateTools />
    <div className={`admin-workspace ${layout.overlay === "left" ? "menu-open" : layout.overlay === "right" ? "tasks-open" : ""}`}
      data-menu-collapsed={layout.collapsed.left} data-tasks-collapsed={layout.collapsed.right}
      data-compact-navigation={layout.compact} data-has-tasks="true">
      {layout.overlay && <button className="workspace-scrim" aria-label="열린 패널 닫기" onClick={layout.closeOverlay} />}
      <aside className="navigation-sidebar" id="deploy-navigation" aria-label="주 메뉴">
        <SidebarChrome side="left" collapsed={layout.collapsed.left} controls="deploy-navigation"
          onToggle={() => layout.toggle("left")} onCloseOverlay={layout.closeOverlay}>
          <Link href="/" className="admin-brand" onClick={layout.closeOverlay}>
            <img src="/brand/vastForest/company-logo.png" alt="큰숲" width="54" height="44" />
            <div><strong>Forest Deploy</strong></div>
          </Link>
        </SidebarChrome>
        <nav className="admin-navigation" aria-label="배포 메뉴">{items.map(({ href, label, icon: Icon }) =>
          <Link key={href} href={href} className={`nav-item ${pathname === href ? "active" : ""}`}
            aria-current={pathname === href ? "page" : undefined} aria-label={label} data-ui-tooltip onClick={layout.closeOverlay}>
            <Icon size={18} aria-hidden="true" /><span>{label}</span>
          </Link>)}
        </nav>
        <footer className="navigation-footer"><button type="button" className="nav-item" onClick={() => void logout()} disabled={loggingOut} aria-label="로그아웃" data-ui-tooltip><LogOut size={18} aria-hidden="true" /><span>{loggingOut ? "로그아웃 중…" : "로그아웃"}</span></button></footer>
      </aside>
      <section className="workspace-center">
        <header className="workspace-topbar">
          <button type="button" className="icon-button mobile-menu-button" aria-label="메뉴 열기" aria-controls="deploy-navigation" aria-expanded={layout.overlay === "left"} onClick={() => layout.toggle("left")}><Menu size={20} aria-hidden="true" /></button>
          <span className="deploy-location">Forest Deploy <span aria-hidden="true">/</span> {selected.label}</span>
          <div className="topbar-actions"><button type="button" className="icon-button mobile-tasks-button" aria-label="프로필 열기" aria-controls="deploy-profile" aria-expanded={layout.overlay === "right"} onClick={() => layout.toggle("right")}><UserRound size={20} aria-hidden="true" /></button></div>
        </header>
        <main className="workspace-content" id="main-content" data-page-scroll>
          {logoutError && <p className="error-text" role="alert">{logoutError}</p>}
          {children}
        </main>
      </section>
      <aside className="task-sidebar" id="deploy-profile" aria-label="관리자 프로필">
        <SidebarChrome side="right" collapsed={layout.collapsed.right} controls="deploy-profile"
          onToggle={() => layout.toggle("right")} onCloseOverlay={layout.closeOverlay}>
          <div className="erp-profile"><span className="deploy-profile-avatar"><UserRound size={26} aria-hidden="true" /></span><span><strong>{profile?.name || "관리자"}</strong><small>최고 관리자</small></span></div>
        </SidebarChrome>
        <section className="task-sidebar-body erp-task-sidebar-body deploy-profile-details" aria-label="프로필 정보">
          <h2>내 프로필</h2>
          {profileError ? <p role="status">프로필을 불러오지 못했습니다.</p> : profile ? <dl><div><dt>이름</dt><dd>{profile.name}</dd></div><div><dt>이메일</dt><dd>{profile.email || "등록 정보 없음"}</dd></div><div><dt>권한</dt><dd>최고 관리자</dd></div></dl> : <p role="status">프로필 확인 중…</p>}
          <div className="deploy-profile-actions"><Button icon={LogOut} onClick={() => void logout()} disabled={loggingOut}>로그아웃</Button></div>
        </section>
      </aside>
    </div>
  </>;
}
