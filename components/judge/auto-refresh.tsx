"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** 화면이 보이는 동안 intervalMs마다 서버 데이터를 다시 받는다(진행 중 대회 스코어보드). */
export function AutoRefresh({ intervalMs }: { intervalMs: number }) {
  const router = useRouter();
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [router, intervalMs]);
  return null;
}
