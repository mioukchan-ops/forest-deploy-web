/** 경로: src/shared/components/draft-scope.tsx. 역할: 공통 폼에 실제 로그인 사용자와 회사 범위를 전달한다. 권한 검증은 서버가 담당한다. */
"use client";
import { createContext, useContext } from "react";
export const DraftScope = createContext<string | null>(null);
export const useDraftScope = () => useContext(DraftScope);
