"use client";
import { useState } from "react";

export function useLocalPagination<T>(rows: T[], resetKey: string, pageSize = 25) {
  const [position, setPosition] = useState({ key: resetKey, page: 1 });
  const page = position.key === resetKey ? Math.min(position.page, Math.max(1, Math.ceil(rows.length / pageSize))) : 1;
  return { page, pageSize, rows: rows.slice((page - 1) * pageSize, page * pageSize), change: (next: number) => setPosition({ key: resetKey, page: next }) };
}
