import Link from "next/link";
import type { ReactNode } from "react";
import { ForestBackground } from "./forest-background";

export function AuthLayout({ children, title, description, signup = false }: { children: ReactNode; title?: string; description: string; signup?: boolean }) {
  return <main className={`login-page login-forest-page ${signup ? "signup-page" : ""}`} data-public-site="true" data-theme="palette-royal" data-color-mode="light">
    <ForestBackground />
    <section className="login-main">
      <div className="login-card">
        <Link href="/login" className="brand-mark"><img src="/brand/vastForest/company-logo.png" alt="큰숲" width="65" height="43" /><span>Forest Deploy</span></Link>
        {title && <h2>{title}</h2>}
        <p className="login-description">{description}</p>
        {children}
      </div>
    </section>
  </main>;
}
