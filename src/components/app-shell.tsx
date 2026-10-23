"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Activity, DatabaseBackup, FolderKanban, History, LayoutDashboard, Rocket, Settings2 } from "lucide-react";
import type { ReactNode } from "react";
const items = [
  { href: "/", label: "대시보드", icon: LayoutDashboard },
  { href: "/projects", label: "프로젝트", icon: FolderKanban },
  { href: "/deploy", label: "배포", icon: Rocket },
  { href: "/history", label: "배포 기록", icon: History },
  { href: "/backups", label: "DB 백업", icon: DatabaseBackup },
  { href: "/settings", label: "설정", icon: Settings2 },
];
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  if (pathname === '/login') return <main className="forest-content">{children}</main>;
  return <div className="forest-shell">
    <aside className="forest-sidebar" aria-label="주 메뉴">
      <Link className="forest-brand" href="/"><span className="forest-brand-mark"><Activity size={20}/></span><span><strong>Forest Deploy</strong><small>프로젝트 배포 관리</small></span></Link>
      <nav className="forest-nav" aria-label="주 메뉴">{items.map(({href,label,icon:Icon}) => <Link key={href} href={href} className={pathname === href ? "forest-nav-link is-active" : "forest-nav-link"} aria-current={pathname === href ? "page" : undefined}><Icon size={18}/><span>{label}</span></Link>)}</nav>
      <p className="forest-sidebar-note">개발 · 운영 환경을 한곳에서 확인합니다.</p>
    </aside>
    <div className="forest-main"><header className="forest-topbar"><span>배포 관리</span><button onClick={async () => { const response = await fetch('/api/auth/logout', { method: 'POST' }); if (response.ok) window.location.assign('/login'); }}>로그아웃</button></header><main className="forest-content" id="main-content">{children}</main></div>
  </div>;
}
