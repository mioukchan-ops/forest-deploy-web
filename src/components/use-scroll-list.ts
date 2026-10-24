"use client";

import { useEffect, useRef, useState } from "react";
import "@/styles/scroll-list.css";

/** Already-fetched small lists: append three cards at the internal scroll end without another API request. */
export function useScrollList(total: number, resetKey: string) {
  const [range, setRange] = useState({ key: resetKey, count: 3 });
  const listRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const visibleCount = Math.min(total, range.key === resetKey ? range.count : 3);

  useEffect(() => {
    listRef.current?.scrollTo({ top: 0, behavior: "instant" });
  }, [resetKey]);

  useEffect(() => {
    const root = listRef.current;
    const end = endRef.current;
    if (!root || !end || visibleCount >= total) return;
    let appended = false;
    const observer = new IntersectionObserver(entries => {
      if (appended || !entries.some(entry => entry.isIntersecting)) return;
      appended = true;
      setRange(current => ({ key: resetKey, count: Math.min(total, (current.key === resetKey ? current.count : 3) + 3) }));
    }, { root, rootMargin: "0px 0px 40px 0px" });
    observer.observe(end);
    return () => observer.disconnect();
  }, [total, visibleCount, resetKey]);

  return { visibleCount, listRef, endRef };
}
