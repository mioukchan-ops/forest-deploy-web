/**
 * @file vastForest-erp/src/features/website/domain/forest-scene.ts
 * 역할: 한 그루 주변으로 퍼지는 숲의 위치·수종·성장 순서를 결정한다.
 * 입력: 중앙 숲 설정. 출력: 뒤에서 앞으로 정렬한 결정적인 나무 목록.
 * 실패·수정 주의: 서버와 브라우저 결과가 같아야 한다. Math.random·현재 시간·화면 크기로 좌표를 만들지 않는다.
 */
import { forestAnimationSettings as settings } from "@/config/forest-animation-settings";
import { placeTreeBesideRiver } from "./forest-river";

/** 한 나무의 화면 배치와 재생 시작점을 나타낸다. */
export type ForestTree = {
  /** 렌더링과 재생에서 사용하는 안정적인 번호다. */ id: number;
  /** 땅에 닿는 가로 좌표다. */ x: number;
  /** 땅에 닿는 세로 좌표이며 앞뒤 순서의 기준이다. */ y: number;
  /** 원본 나무 대비 크기다. */ scale: number;
  /** 활엽수 또는 침엽수 원본을 선택한다. */ kind: "broadleaf" | "conifer";
  /** 녹색의 미세한 차이를 주는 팔레트 번호다. */ tone: number;
  /** 멀리 있는 나무의 대기감을 만드는 투명도다. */ opacity: number;
  /** 첫 나무에서 퍼져 나가는 재생 지연 시간이다. */ delay: number;
};

/** 고정 시드로 자연스러운 간격을 만들면서 SSR의 동일한 결과를 보장한다. */
function createForestTrees(): readonly ForestTree[] {
  /** 비트 연산으로 실행 환경에 따른 난수 차이를 없앤다. */
  let seed = settings.seed;
  /** 매번 같은 순서의 0~1 사이 값을 반환한다. */
  function nextVariation() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  /** 시작 나무를 별도 보관해 주변 나무보다 먼저 성장시킨다. */
  const trees: ForestTree[] = [
    {
      id: 0,
      x: settings.originX,
      y: settings.originY,
      scale: 1.32,
      kind: "broadleaf",
      tone: 0,
      opacity: 1,
      delay: settings.wateringDuration,
    },
  ];
  settings.layers.forEach((layer, depth) => {
    for (let index = 0; index < layer.count; index += 1) {
      /** 줄맞춤이 보이지 않도록 나무 간격과 땅 높이를 조금씩 바꾼다. */
      const originalX =
        layer.left +
        (index / (layer.count - 1)) * layer.width +
        (nextVariation() - 0.5) * 34;
      /** 앞쪽일수록 땅 높이의 변화를 조금 더 준다. */
      const y = layer.ground + (nextVariation() - 0.5) * (18 + depth * 4);
      /** 중앙 강이 보이도록 같은 나무 수를 양쪽 강가에 나눠 배치한다. */
      const x = placeTreeBesideRiver(
        originalX,
        y,
        layer.left,
        layer.width,
        depth,
      );
      /** 가운데에서 바깥쪽으로, 가까운 나무에서 먼 나무로 숲이 퍼진다. */
      const distance = Math.min(
        1,
        Math.hypot((x - settings.originX) / 550, (y - settings.originY) / 380),
      );
      trees.push({
        id: trees.length,
        x: Math.round(x * 100) / 100,
        y: Math.round(y * 100) / 100,
        scale: Math.round((layer.scale + nextVariation() * 0.26) * 100) / 100,
        kind: nextVariation() > 0.46 ? "broadleaf" : "conifer",
        tone: Math.floor(nextVariation() * 3),
        opacity: 0.66 + depth * 0.11,
        delay: Math.round(
          settings.wateringDuration +
            settings.firstTreeLead +
            distance * settings.spreadDuration +
            nextVariation() * 360,
        ),
      });
    }
  });
  return trees.sort((left, right) => left.y - right.y);
}

/** 장면의 모든 나무는 모듈을 읽을 때 한 번만 계산한다. */
export const forestTrees = createForestTrees();
/** 마지막 나무가 자란 다음 잠시 여운을 남기고 재생을 마친다. */
export const forestAnimationDuration =
  Math.max(...forestTrees.map((tree) => tree.delay)) +
  settings.growDuration +
  settings.settleDuration;
/** 마지막 회사명이 다가온 뒤 읽을 시간까지 포함한 전체 재생 시간이다. */
export const forestSceneDuration =
  forestAnimationDuration + settings.brandDuration + settings.brandHoldDuration;
