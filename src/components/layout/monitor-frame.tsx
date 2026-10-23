/**
 * @file vastForest-erp/src/components/layout/monitor-frame.tsx
 * 역할: 로그인부터 모든 관리자 화면을 원본 Vast Forest 이미지가 있는 모니터 안에 배치한다.
 * 입력: 기존 페이지와 서버 레이아웃 children. 출력: 고정 프레임·Edu Forest 공통 확대/축소 버튼·회사 표시·팝업 위치.
 * 실패·수정 주의: 업무 자식에 key를 붙여 재생성하지 않는다. 디자인은 CSS/토큰, 보기 동작은 use-monitor-frame에서 수정한다.
 */
"use client";
import Image from "next/image";
import { useState, type ReactNode } from "react";
import { Expand, Maximize2, Minimize2, Shrink, Power } from "lucide-react";
import { monitorFrameConfig } from "@/config/monitor-frame-config";
import { monitorFrameStrings } from "@/constants/strings/monitor-frame-strings";
import { MonitorPortalProvider } from "./monitor-portal-provider";
import { useMonitorFrame } from "./use-monitor-frame";
import { MonitorPowerOffScreen } from "./monitor-power-off-screen";
import { CompanyBrandText } from "@/shared/components/company-brand-text";

/** 페이지·권한과 독립적인 외형으로 인증 실패/복구 화면도 같은 틀 안에 표시한다. */
export function MonitorFrame({
  children,
}: {
  /** 서버에서 이미 판정한 페이지 내용을 그대로 배치한다. */
  children: ReactNode;
}) {
  /** 콜백 ref가 준비한 내부 컨테이너만 공통 팝업에 전달한다. */
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(
    null,
  );
  /** 실제 보기 상태와 클릭 처리이며 업무 데이터와 분리되어 있다. */
  const frame = useMonitorFrame();

  return (
    <div
      className="monitor-stage"
      data-monitor-expanded={frame.expanded}
      data-monitor-power-on={frame.powerOn}
      data-monitor-power-phase={frame.powerPhase}
    >
      <div className="monitor-device" data-monitor-frame>
        <div className="monitor-bezel">
          <span className="monitor-camera" aria-hidden="true" />
          <div className="monitor-screen" data-monitor-screen>
            <div
              className="monitor-power-surface"
              id="admin-monitor-display"
              inert={!frame.powerOn}
              aria-hidden={!frame.powerOn}
              onAnimationEnd={(event) => {
                // 자식 요소의 효과로 창을 닫지 않고 전원 표면의 효과 완료만 받는다.
                if (event.target === event.currentTarget)
                  frame.finishPowerOff();
              }}
            >
              <MonitorPortalProvider value={portalContainer}>
                <div
                  className="monitor-scroll-area"
                  data-monitor-scroll
                  data-brand-cursor-scope
                >
                  {children}
                </div>
                <div
                  ref={setPortalContainer}
                  className="monitor-portal-root"
                  data-monitor-portal-root
                />
              </MonitorPortalProvider>
            </div>
            {frame.powerPhase === "off" && (
              <MonitorPowerOffScreen onRestore={frame.restorePower} />
            )}
          </div>
          <div
            className="monitor-controls"
            data-monitor-controls
            role="group"
            aria-label={monitorFrameStrings.controls}
          >
            <p
              className="monitor-status"
              role="status"
              hidden={frame.powerPhase === "off"}
            >
              {frame.message}
            </p>
            <button
              type="button"
              onClick={frame.togglePower}
              disabled={frame.powerClosing}
              aria-busy={frame.powerClosing}
              aria-pressed={frame.powerOn}
              aria-controls="admin-monitor-display"
              aria-label={
                frame.powerOn
                  ? monitorFrameStrings.powerOff
                  : monitorFrameStrings.powerOn
              }
              title={
                frame.powerOn
                  ? monitorFrameStrings.powerOff
                  : monitorFrameStrings.powerOn
              }
              className="monitor-view-button monitor-power-button"
            >
              <Power aria-hidden="true" />
            </button>
            <div className="monitor-control-actions">
              <button
                type="button"
                onClick={frame.toggleFullscreen}
                disabled={frame.powerClosing}
                aria-pressed={frame.fullscreen}
                aria-label={
                  frame.fullscreen
                    ? monitorFrameStrings.exitFullscreen
                    : monitorFrameStrings.enterFullscreen
                }
                title={
                  frame.fullscreen
                    ? monitorFrameStrings.exitFullscreen
                    : monitorFrameStrings.enterFullscreen
                }
                className="monitor-view-button"
              >
                {frame.fullscreen ? (
                  <Minimize2 aria-hidden="true" />
                ) : (
                  <Maximize2 aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={frame.toggleExpanded}
                disabled={frame.powerClosing}
                aria-pressed={frame.expanded}
                aria-label={
                  frame.expanded
                    ? monitorFrameStrings.restore
                    : monitorFrameStrings.expand
                }
                title={
                  frame.expanded
                    ? monitorFrameStrings.restore
                    : monitorFrameStrings.expand
                }
                className="monitor-view-button"
              >
                {frame.expanded ? (
                  <Shrink aria-hidden="true" />
                ) : (
                  <Expand aria-hidden="true" />
                )}
              </button>
            </div>
          </div>
        </div>
        <div className="monitor-hardware" hidden={frame.expanded}>
          <Image
            {...monitorFrameConfig.stand}
            alt=""
            className="monitor-stand-image"
            unoptimized
            loading="lazy"
          />
          <div className="monitor-company">
            <a className="monitor-company-link" href="https://vast-forest.com" target="_blank" rel="noopener noreferrer" aria-label="큰숲 홈페이지 새 탭에서 열기">
              <Image
                {...monitorFrameConfig.logo}
                src={String(monitorFrameConfig.logo.src)}
                alt={monitorFrameStrings.companyLogo}
                className="monitor-company-logo"
                unoptimized
                loading="lazy"
              />
            </a>
            <span>
              <CompanyBrandText
                value={String(monitorFrameStrings.companyCopyright)}
              />
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
