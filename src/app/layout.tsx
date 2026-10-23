import type { Metadata } from "next";
import type { ReactNode } from "react";
import localFont from "next/font/local";
import { AppShell } from "@/components/app-shell";
import { MonitorFrame } from "@/components/layout/monitor-frame";
import "@/styles/index.css";
const pretendard = localFont({src:"../../public/fonts/PretendardVariable-v1.3.9.woff2",weight:"100 900",style:"normal",variable:"--font-pretendard",display:"optional"});
export const metadata: Metadata = {title:"Forest Deploy",description:"Forest 프로젝트 배포 관리",robots:{index:false,follow:false},icons:{icon:{url:"/brand/vastForest/icon.svg",type:"image/svg+xml"}}};
export default function RootLayout({children}:{children:ReactNode}) {return <html lang="ko" className={pretendard.variable} data-theme="palette-royal" data-color-mode="light"><body><MonitorFrame><AppShell>{children}</AppShell></MonitorFrame></body></html>}
