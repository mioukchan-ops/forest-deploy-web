/** 배치 원본 코드는 유지하고 대시보드 표시만 한글로 변환한다. */
const batchLabels: Record<string, string> = {
  LIFE_SCIENCE: "생명과학", EARTH_SCIENCE: "지구과학", PHYSICS: "물리학", CHEMISTRY: "화학",
  KOREAN: "국어", ENGLISH: "영어", MATH: "수학", MATHEMATICS: "수학",
  SUBJECT_ANALYSIS: "과목 분석", GENERATION: "문제 생성", QUALITY_VALIDATION: "문제 품질 검증",
  SUBJECT_ANALYSIS_PDF_STARTED: "과목 PDF 분석 시작",
  SUBJECT_ANALYSIS_UNIT_STARTED: "문항 분석 시작",
  SUBJECT_ANALYSIS_UNIT_SETTLED: "문항 분석 처리 완료",
  SUBJECT_ANALYSIS_RECOVERY_REQUIRED: "과목 분석 복구 필요",
  SUBJECT_ANALYSIS_PDF_SETTLED: "과목 PDF 분석 처리 완료",
  SUBJECT_ANALYSIS_SETTLED: "과목 분석 처리 완료",
  SUBJECT_ANALYSIS_CACHE_REUSED: "기존 과목 분석 결과 재사용",
  SUBJECT_ANALYSIS_PDF_CACHE_REVERIFIED: "기존 PDF 분석 결과 재검증",
  SUBJECT_ANALYSIS_PDF_DEFERRED: "과목 PDF 분석 보류",
  SUBJECT_ANALYSIS_PDF_DEFERRED_CACHE_REVERIFIED: "보류된 PDF 분석 결과 재검증",
  RUNNING: "실행 중", PENDING: "대기 중", COMPLETED: "완료", ANALYSIS_COMPLETE: "분석 완료",
  FAILED: "실패", BLOCKED: "중지", STOPPED: "중지", DEFERRED: "보류",
  VERIFIED: "검증 완료", VERIFIED_STORED: "검증·저장 완료", ANALYSIS_PASS_SETTLED: "분석 검증 완료",
  HUMAN_REVIEW_REQUIRED: "담당자 확인 필요", RECOVERY_REQUIRED: "복구 필요",
  SYSTEMIC_FAILURE: "시스템 오류", PDF_QUESTION_BOUNDARY_AMBIGUOUS: "PDF 문항 경계 확인 필요",
};

export function batchLabel(value: string | null | undefined) {
  if (!value?.trim()) return "확인되지 않음";
  return batchLabels[value.trim().toUpperCase()] ?? (/[가-힣]/.test(value) ? value : "상태 확인 필요");
}
