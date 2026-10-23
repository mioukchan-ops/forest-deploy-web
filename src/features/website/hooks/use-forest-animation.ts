/**
 * @file vastForest-erp/src/features/website/hooks/use-forest-animation.ts
 * 역할: 비·햇빛·나무·산·강·바위·회사명을 같은 시계로 재생하고 정지·재개한다.
 * 입력: 브랜드 장면과 나무별 지연 시간. 출력: 장면 참조·재생 상태·물 주고 다시 보기.
 * 실패·수정 주의: 프레임마다 React를 다시 그리지 않는다. 숨긴 탭·화면 밖에서는 멈추며 동작 줄이기는 완성된 숲을 표시한다.
 */
"use client";
import { useEffect, useRef, useState } from "react";
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";
import {
  forestAnimationDuration,
  forestSceneDuration,
} from "../domain/forest-scene";

/** 자동 시작 전·사용자 정지·완료·정적인 접근성 표시를 구별한다. */
type ForestPlayback = "static" | "ready" | "playing" | "paused" | "complete";

/** 독립 미리보기와 홈페이지 슬라이드가 재생 로직을 공유하는 연결 옵션이다. */
type ForestAnimationOptions = {
  /** 다른 슬라이드에서는 모든 효과와 관찰을 정리한다. */ active?: boolean;
  /** 로그인 배경은 회사명까지 보여 준 뒤 처음부터 자동 반복한다. */ repeat?: boolean;
  /** 메인의 공통 정지 버튼 선택이다. 미리보기는 자체 정지 버튼을 사용한다. */ paused?: boolean;
  /** 마지막 회사명까지 재생한 후에만 다음 슬라이드를 허용한다. */ onComplete?: () => void;
  /** 정적인 숲에서 성장 재생으로 돌아오면 이전 완료 상태를 초기화한다. */ onStart?: () => void;
};

/** 브라우저 애니메이션을 하나의 재생 묶음으로 제어한다. */
export function useForestAnimation({
  active = true,
  repeat = false,
  paused = false,
  onComplete,
  onStart,
}: ForestAnimationOptions = {}) {
  /** 나무 요소를 조회하고 실제 가시성을 관찰할 장면이다. */
  const scene = useRef<HTMLDivElement>(null);
  /** 서버에서는 완성된 숲을 먼저 보여 JavaScript 실패에도 빈 장면이 되지 않는다. */
  const [playback, setPlayback] = useState<ForestPlayback>("static");
  /** React 버튼이 현재 브라우저 제어기로 전달할 동작이다. */
  const control = useRef<() => void>(() => {});
  /** 물 주기 버튼이 전체 장면을 처음부터 재생한다. */
  const replay = useRef<() => void>(() => {});
  /** 화면 버튼의 최신 정지 선택이다. */
  const externalPaused = useRef(paused);
  /** 재생을 다시 만들지 않고 현재 완료 연결 함수를 호출한다. */
  const completion = useRef(onComplete);
  /** 장면을 다시 준비할 때 부모의 자동 넘김 대기도 새로 시작한다. */
  const start = useRef(onStart);
  /** 외부 정지 변경을 실행 중인 묶음에 전달한다. */
  const synchronizeRef = useRef<() => void>(() => {});

  useEffect(() => {
    externalPaused.current = paused;
    completion.current = onComplete;
    start.current = onStart;
    synchronizeRef.current();
  }, [paused, onComplete, onStart]);

  useEffect(() => {
    /** 활성 장면만 관찰하고 브라우저 기능이 없으면 완성된 기본 장면을 사용한다. */
    const element = scene.current;
    if (!active || !element) return;
    if (!element.animate || !window.IntersectionObserver) {
      completion.current?.();
      return;
    }
    /** 사용 중 바뀌는 동작 줄이기 설정도 즉시 적용한다. */
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    /** 각 나무와 전체 재생 시계를 함께 정지·재개한다. */
    let animations: Animation[] = [];
    /** 가시성 재개가 사용자 정지를 해제하지 않도록 별도로 저장한다. */
    let userPaused = false;
    /** 숲이 실제 모니터 스크롤 영역 안에 있는지 나타낸다. */
    let visible = false;
    /** 재진입해도 완성된 숲을 자동으로 다시 시작하지 않는다. */
    let complete = false;
    /** 시작 전과 중간 정지의 버튼 문구를 구분한다. */
    let started = false;

    /** 모든 진행 중 애니메이션을 해제하면 SVG 원래의 완성된 숲이 남는다. */
    function clearAnimations() {
      animations.forEach((animation) => {
        animation.onfinish = null;
        animation.cancel();
      });
      animations = [];
    }

    /** 자동 재생의 조건을 합쳐 화면 밖이나 숨긴 탭에서 실행하지 않는다. */
    function synchronize() {
      if (motion.matches || complete || !animations.length) return;
      /** 사용자 선택·문서·스크롤 가시성을 모두 만족할 때만 재생한다. */
      const playing =
        visible && !document.hidden && !userPaused && !externalPaused.current;
      animations.forEach((animation) =>
        playing ? animation.play() : animation.pause(),
      );
      if (playing) started = true;
      setPlayback(playing ? "playing" : started ? "paused" : "ready");
    }

    /** 다시 보기와 최초 재생은 동일한 결정적인 성장 순서를 사용한다. */
    function prepare() {
      clearAnimations();
      complete = false;
      started = false;
      userPaused = false;
      if (motion.matches) {
        setPlayback("static");
        completion.current?.();
        return;
      }
      start.current?.();
      element!
        .querySelectorAll<SVGGElement>("[data-forest-tree]")
        .forEach((tree) => {
          /** 바깥 그룹의 배치·크기는 보존하고 뿌리에서 위로 성장시킨다. */
          const animation = tree.animate(
            [
              { opacity: 0, transform: "scale(0.12, 0.02)" },
              { opacity: 1, transform: "scale(1, 1)" },
            ],
            {
              duration: settings.growDuration,
              delay: Number(tree.dataset.forestDelay),
              easing: settings.growthEasing,
              fill: "both",
            },
          );
          animation.pause();
          animations.push(animation);
        });
      /** 효과를 모두 같은 시각에 정지시켜 재개할 때 순서가 어긋나지 않게 한다. */
      function addEffect(
        target: Element | null,
        frames: Keyframe[],
        options: KeyframeAnimationOptions,
      ) {
        if (!target) return;
        /** 비·햇살·글씨도 나무와 동일한 브라우저 재생 묶음에 넣는다. */
        const animation = target.animate(frames, { fill: "both", ...options });
        animation.pause();
        animations.push(animation);
      }
      addEffect(
        element!.querySelector("[data-forest-rain-cloud]"),
        [
          { opacity: 0, transform: "translateX(-14px)" },
          { opacity: 1, transform: "translateX(0)", offset: 0.14 },
          { opacity: 1, offset: 0.75 },
          { opacity: 0, transform: "translateX(12px)" },
        ],
        { duration: settings.wateringDuration + 800 },
      );
      addEffect(
        element!.querySelector("[data-forest-rain]"),
        [
          { opacity: 0 },
          { opacity: 0.9, offset: 0.15 },
          { opacity: 0.9, offset: 0.7 },
          { opacity: 0 },
        ],
        { delay: 250, duration: settings.wateringDuration + 350 },
      );
      element!.querySelectorAll("[data-rain-drop]").forEach((drop, index) => {
        addEffect(
          drop,
          [
            { transform: "translate(0, 0)", opacity: 0 },
            { opacity: 0.85, offset: 0.12 },
            { opacity: 0.7, offset: 0.8 },
            {
              transform: `translate(-14px, ${settings.originY - settings.rainStartY - 20}px)`,
              opacity: 0,
            },
          ],
          {
            duration: settings.rainFallDuration,
            delay: 300 + index * 29,
            iterations: 3,
          },
        );
      });
      addEffect(
        element!.querySelector("[data-forest-seed]"),
        [{ opacity: 1 }, { opacity: 0 }],
        {
          delay: settings.wateringDuration + 650,
          duration: 500,
        },
      );
      addEffect(
        element!.querySelector("[data-forest-light]"),
        /* 빛 번짐만 옅게 하고 해·달 본체는 최종 불투명도를 유지한다. */
        [{ opacity: 0 }, { opacity: 1, offset: 0.38 }, { opacity: 1 }],
        { delay: settings.wateringDuration - 400, duration: 5700 },
      );
      element!
        .querySelectorAll("[data-forest-mountain]")
        .forEach((mountain, index) => {
          addEffect(
            mountain,
            [
              { opacity: 0, transform: "translateY(18px)" },
              { opacity: 1, transform: "translateY(0)" },
            ],
            {
              delay:
                settings.wateringDuration +
                settings.firstTreeLead +
                index * settings.mountainStagger,
              duration: settings.mountainRevealDuration,
              easing: settings.growthEasing,
            },
          );
        });
      addEffect(
        element!.querySelector("[data-forest-intro]"),
        [{ opacity: 1 }, { opacity: 0 }],
        {
          delay: forestAnimationDuration - 650,
          duration: 650,
        },
      );
      /** 산 위의 구름도 정지·재개·동작 줄이기와 동일한 재생 시계를 사용한다. */
      addEffect(
        element!.querySelector("[data-forest-stars]"),
        [{ opacity: 0 }, { opacity: 1 }],
        {
          delay: settings.wateringDuration + settings.firstTreeLead,
          duration: settings.mountainRevealDuration,
        },
      );
      /** 구름은 수평 이동만 하며 문구 아래의 높이를 유지한다. */
      element!
        .querySelectorAll("[data-forest-cloud]")
        .forEach((cloud, index) => {
          addEffect(
            cloud,
            [
              {
                opacity: 0,
                transform: `translateX(-${settings.cloudDriftDistance}px)`,
              },
              { opacity: 1, offset: 0.2 },
              { opacity: 1, transform: "translateX(0)" },
            ],
            {
              delay:
                settings.wateringDuration +
                settings.firstTreeLead +
                index * settings.mountainStagger,
              duration: settings.cloudDriftDuration,
              easing: "linear",
            },
          );
        });
      /** 나무가 퍼질 때 먼 산에서 앞쪽으로 물길이 열린다. */
      const riverDelay = settings.wateringDuration + settings.firstTreeLead;
      addEffect(
        element!.querySelector("[data-forest-river]"),
        [{ opacity: 0 }, { opacity: 1 }],
        { delay: riverDelay, duration: settings.riverRevealDuration },
      );
      addEffect(
        element!.querySelector("[data-forest-river-reveal]"),
        [{ transform: "scaleY(0.02)" }, { transform: "scaleY(1)" }],
        {
          delay: riverDelay,
          duration: settings.riverRevealDuration,
          easing: settings.growthEasing,
        },
      );
      element!
        .querySelectorAll("[data-forest-ripple]")
        .forEach((ripple, index) => {
          addEffect(
            ripple,
            [
              { opacity: 0, transform: "translateY(-6px)" },
              { opacity: 0.55, offset: 0.45 },
              { opacity: 0, transform: "translateY(12px)" },
            ],
            {
              delay: riverDelay + index * 130,
              duration: settings.riverFlowDuration,
              iterations: Math.ceil(
                forestSceneDuration / settings.riverFlowDuration,
              ),
            },
          );
        });
      element!.querySelectorAll("[data-forest-rock]").forEach((rock, index) => {
        addEffect(rock, [{ opacity: 0 }, { opacity: 1 }], {
          delay: riverDelay + index * 80,
          duration: settings.rockRevealDuration,
        });
      });
      addEffect(
        element!.querySelector("[data-forest-brand]"),
        [
          {
            opacity: 0,
            transform: "perspective(900px) translateZ(-1400px)",
            filter: "blur(9px)",
          },
          {
            opacity: 1,
            transform: "perspective(900px) translateZ(0)",
            filter: "blur(0px)",
          },
        ],
        {
          delay: forestAnimationDuration,
          duration: settings.brandDuration,
          easing: "cubic-bezier(0.16, 0.6, 0.2, 1)",
        },
      );
      /** 회사명을 읽을 시간까지 기다린 뒤 반복하거나 완료하는 단일 시계다. */
      const timeline = element!.animate([{ opacity: 1 }, { opacity: 1 }], {
        duration: forestSceneDuration,
      });
      timeline.pause();
      timeline.onfinish = () => {
        if (repeat) {
          prepare();
          return;
        }
        complete = true;
        clearAnimations();
        setPlayback("complete");
        completion.current?.();
      };
      animations.push(timeline);
      synchronize();
    }

    control.current = () => {
      if (motion.matches) return;
      if (complete) {
        prepare();
      } else {
        userPaused = !userPaused;
        synchronize();
      }
    };
    replay.current = prepare;
    synchronizeRef.current = synchronize;
    /** 문구보다 실제 숲을 보고 있을 때 재생을 시작한다. */
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = Boolean(
          entry?.isIntersecting &&
          entry.intersectionRatio >= settings.visibleThreshold,
        );
        synchronize();
      },
      {
        root: element.closest(".monitor-scroll-area"),
        threshold: [0, settings.visibleThreshold],
      },
    );
    prepare();
    observer.observe(element);
    motion.addEventListener("change", prepare);
    document.addEventListener("visibilitychange", synchronize);
    return () => {
      observer.disconnect();
      motion.removeEventListener("change", prepare);
      document.removeEventListener("visibilitychange", synchronize);
      clearAnimations();
      control.current = () => {};
      replay.current = () => {};
      synchronizeRef.current = () => {};
    };
  }, [active, repeat]);

  return {
    scene,
    playback,
    /** 재생 중간의 정지·재개 또는 완료 후 재생을 요청한다. */ togglePlayback:
      () => control.current(),
    /** 물 주기부터 같은 숲을 다시 키운다. */ replay: () => replay.current(),
  };
}
