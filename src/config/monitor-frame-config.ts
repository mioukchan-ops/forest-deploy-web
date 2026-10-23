/**
 * @file vastForest-erp/src/config/monitor-frame-config.ts
 * 역할: Vast Forest에서 가져온 프레임 자산의 주소와 자연 크기를 선언한다.
 * 입력: 없음. 출력: 비밀이 없는 로컬 이미지 주소·크기·설정 키.
 * 실패·수정 주의: 회사 로고는 원본 비율을 유지한다. 받침대 표시는 원본 구현을 따르며 출처는 public/brand/vastForest/README.md다.
 */
/** 회사 원본 자산의 자연 크기를 사용해 이미지가 뜨기 전부터 비율을 확보한다. */
export const monitorFrameConfig = {
  /** 실제 종료가 막히거나 취소된 것을 확인할 대기 시간이다. */
  closeRecoveryMs: 400,
  /** CSS 효과 완료 이벤트가 없는 환경의 최종 대기 한도다. 효과 시간은 디자인 토큰에서 관리한다. */
  closeAnimationWatchdogMs: 2000,
  stand: {
    src: "/brand/vastForest/monitor-stand.png",
    width: 987,
    height: 249,
  },
  logo: { src: "/brand/vastForest/company-logo.png", width: 283, height: 172 },
} as const;
