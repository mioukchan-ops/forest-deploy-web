"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, ChevronRight, Database, DatabaseBackup, DatabaseZap, FolderArchive, FolderKanban, History, LayoutDashboard, LogOut, Menu, Palette, Rocket, Server, Settings, Settings2, UserRound } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { SidebarChrome } from "@/shared/components/sidebar-chrome";
import { ScreenTemplateTools } from "@/shared/components/screen-template-tools";
import { useSidebarLayout } from "@/features/administrators/hooks/use-sidebar-layout";
import { Modal } from "@/shared/components/modal";
import { InteractionProvider } from "@/shared/components/interaction-provider";
import { DongProfileEditor, DongProfileImage, type Profile } from "@/features/profile/components/dong-profile-editor";
import { DongThemeSettings } from "@/features/preferences/components/dong-theme-settings";
import { DongNotificationPreferences } from "@/features/notifications/components/dong-notification-preferences";
import { useDeploymentNotifications } from "@/features/notifications/hooks/use-deployment-notifications";
import { clearQueries, query } from "@/lib/query-repository";

const items = [
  { href: "/", label: "대시보드", icon: LayoutDashboard },
  { href: "/projects", label: "프로젝트", icon: FolderKanban },
  { href: "/deploy", label: "배포", icon: Rocket },
  { href: "/history", label: "배포 기록", icon: History },
  { href: "/settings", label: "배포 대상 정보", icon: Settings2 },
  { href: "/servers", label: "서버 관리", icon: Server },
  { href: "/databases", label: "DB 관리", icon: Database },
  { href: "/backups", label: "DB 백업", icon: DatabaseBackup },
  { href: "/database-transfer", label: "데이터 이관", icon: DatabaseZap },
  { href: "/files", label: "파일 관리", icon: FolderArchive },
];
const menuGroups: Record<string, { label: string; id: string; routes: string[] }> = {
  "/deploy": { label: "배포 관리", id: "deployment-navigation", routes: ["/deploy", "/history", "/settings"] },
  "/servers": { label: "서버 관리", id: "server-navigation", routes: ["/servers"] },
  "/databases": { label: "DB 관리", id: "database-navigation", routes: ["/databases", "/backups", "/database-transfer"] },
};
export function AppShell({ children }: { children: ReactNode }) {
  return <InteractionProvider><WorkspaceShell>{children}</WorkspaceShell></InteractionProvider>;
}
function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const layout = useSidebarLayout("administrator");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const [loggingOut, setLoggingOut] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({ "/deploy": true, "/servers": true, "/databases": true });
  const isLogin = pathname === "/login";
  const notifications = useDeploymentNotifications(isLogin ? undefined : profile?.email);
  useEffect(() => {
    if (isLogin) { clearQueries(); return; }
    const controller = new AbortController();
    query<Profile>("/api/auth/profile", { signal: controller.signal })
      .then(value => { if (!controller.signal.aborted) { setProfile(value); setProfileError(false); } })
      .catch(() => { if (!controller.signal.aborted) setProfileError(true); });
    return () => controller.abort();
  }, [isLogin]);
  if (isLogin) return children;
  const selected = items.find(item => item.href === pathname) ?? items[0];
  function navigationLink({ href, label, icon: Icon }: typeof items[number]) {
    const active = !themeOpen && !notificationsOpen && pathname === href;
    return <Link key={href} href={href} prefetch={false} className={`nav-item ${active ? "active" : ""}`}
      aria-current={active ? "page" : undefined} aria-label={label} data-ui-tooltip onClick={() => { setThemeOpen(false); setNotificationsOpen(false); layout.closeOverlay(); }}>
      <Icon size={18} aria-hidden="true" /><span>{label}</span>
    </Link>;
  }
  async function logout() {
    if (loggingOut) return;
    setLoggingOut(true); setLogoutError("");
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw Error("LOGOUT_FAILED");
      clearQueries();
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
          <div className="admin-brand">
            <img src="/brand/vastForest/company-logo.png" alt="큰숲" width="54" height="44" />
            <div><strong>Forest Deploy</strong></div>
          </div>
        </SidebarChrome>
        <nav className="admin-navigation" aria-label="배포 메뉴">{items.map(item => {
          const group = menuGroups[item.href];
          if (!group) return Object.values(menuGroups).some(entry => entry.routes.includes(item.href)) ? null : navigationLink(item);
          const Icon = item.icon, expanded = expandedGroups[item.href];
          return <div key={item.href}>
            <div className="configuration-nav-heading"><button type="button" className="nav-item configuration-nav-toggle" aria-label={`${group.label} 메뉴`} aria-expanded={expanded} aria-controls={group.id} data-active-path={group.routes.includes(pathname)} data-ui-tooltip onClick={() => { if (layout.collapsed.left && !layout.compact) { layout.toggle("left"); setExpandedGroups(value => ({ ...value, [item.href]: true })); } else setExpandedGroups(value => ({ ...value, [item.href]: !value[item.href] })); }}><Icon size={18} aria-hidden="true" /><span>{group.label}</span><ChevronRight size={16} className="configuration-nav-chevron" aria-hidden="true" /></button></div>
            <div id={group.id} className="configuration-nav-children" hidden={!expanded}>{items.filter(entry => group.routes.includes(entry.href)).map(navigationLink)}</div>
          </div>;
        })}
        </nav>
        <footer className="navigation-footer"><button type="button" className="nav-item" aria-label="설정" aria-haspopup="dialog" data-ui-tooltip onClick={() => { layout.closeOverlay(); setSettingsOpen(true); }}><Settings size={18} aria-hidden="true" /><span>설정</span></button><button type="button" className="nav-item" onClick={() => void logout()} disabled={loggingOut} aria-label="로그아웃" data-ui-tooltip><LogOut size={18} aria-hidden="true" /><span>{loggingOut ? "로그아웃 중…" : "로그아웃"}</span></button></footer>
      </aside>
      <section className="workspace-center">
        <header className="workspace-topbar">
          <button type="button" className="icon-button mobile-menu-button" aria-label="메뉴 열기" aria-controls="deploy-navigation" aria-expanded={layout.overlay === "left"} onClick={() => layout.toggle("left")}><Menu size={20} aria-hidden="true" /></button>
          <span className="deploy-location">Forest Deploy <span aria-hidden="true">/</span> {themeOpen ? "테마 설정" : notificationsOpen ? "알림 설정" : selected.label}</span>
          <div className="topbar-actions"><button type="button" className="icon-button mobile-tasks-button" aria-label="프로필 열기" aria-controls="deploy-profile" aria-expanded={layout.overlay === "right"} onClick={() => layout.toggle("right")}><UserRound size={20} aria-hidden="true" /></button></div>
        </header>
        <main className="workspace-content" id="main-content" data-page-scroll>
          {logoutError && <p className="error-text" role="alert">{logoutError}</p>}
          {themeOpen && <div className="page-heading"><div><h1><span className="page-title-icon"><Palette size={22} aria-hidden="true" /></span><span>테마 설정</span></h1><p>테마와 화면 색상을 설정합니다.</p></div></div>}
          {profile && <DongThemeSettings hidden={!themeOpen} browserId={profile.email} />}
          {notificationsOpen && <><div className="page-heading"><div><h1><span className="page-title-icon"><Bell size={22} aria-hidden="true" /></span><span>알림 설정</span></h1><p>이 브라우저에 수신 설정을 저장합니다. 배포 웹을 열어 둔 동안 장애를 30초마다 확인합니다.</p></div></div><DongNotificationPreferences transport={notifications} /></>}
          <div hidden={themeOpen || notificationsOpen}>{children}</div>
        </main>
      </section>
      <aside className="task-sidebar" id="deploy-profile" aria-label="관리자 프로필">
        <SidebarChrome side="right" collapsed={layout.collapsed.right} controls="deploy-profile" collapsedContent={<DongProfileImage src={profile?.imageUrl} className="erp-avatar avatar" />}
          onToggle={() => layout.toggle("right")} onCloseOverlay={layout.closeOverlay}>
          <button type="button" className="erp-profile" aria-label="내 프로필 열기" data-ui-tooltip onClick={() => setProfileOpen(true)}>
            <DongProfileImage src={profile?.imageUrl} className="erp-avatar avatar" />
            <span><strong>{profile?.name || "관리자"}</strong><small>최고 관리자</small></span>
          </button>
        </SidebarChrome>
      </aside>
    </div>
    {settingsOpen && <Modal title="설정" onClose={() => setSettingsOpen(false)}><div className="modal-body personal-settings-menu"><p className="erp-help">내 프로필과 화면을 나에게 맞게 설정하세요.</p><nav aria-label="설정">
      <button type="button" className="nav-item" onClick={() => { setSettingsOpen(false); setProfileOpen(true); }}><UserRound size={18} aria-hidden="true" /><span>내 프로필</span></button>
      <button type="button" className="nav-item" onClick={() => { setSettingsOpen(false); setThemeOpen(true); setNotificationsOpen(false); }}><Palette size={18} aria-hidden="true" /><span>테마 설정</span></button>
      <button type="button" className="nav-item" onClick={() => { setSettingsOpen(false); setNotificationsOpen(true); setThemeOpen(false); }}><Bell size={18} aria-hidden="true" /><span>알림 설정</span></button>
    </nav></div></Modal>}
    {profileOpen && <DongProfileEditor close={() => setProfileOpen(false)} profile={profile} error={profileError} />}
  </>;
}
