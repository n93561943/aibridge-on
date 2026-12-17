import type { Metadata } from "next";

import { JudgeNav } from "./judge-nav";

export const metadata: Metadata = {
  title: { default: "온라인 저지", template: "%s | 온라인 저지" },
  description: "파이썬 문제를 풀고 바로 채점받는 AI Bridge:ON 온라인 저지",
};

/** 온라인 저지(SPEC 12장, D12) 공통 레이아웃: 하위 메뉴 */
export default function JudgeLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <JudgeNav />
      {children}
    </>
  );
}
