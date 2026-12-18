import type { Metadata } from "next";

import { ContestList } from "@/components/judge/contest-list";
import { listContests } from "@/lib/judge/contests";

export const metadata: Metadata = { title: "대회" };

/** 대회 목록(F-16): 진행 중 → 예정 → 종료. 비공개 대회는 참가자·관리자에게만 보인다(RLS). */
export default async function ContestsPage() {
  const contests = await listContests();

  return (
    <div className="container-site flex max-w-3xl flex-col gap-6 py-10 sm:py-14">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">대회</h1>
        <p className="text-sm break-keep text-muted-foreground">
          정해진 시간 동안 여러 문제를 풀고 순위를 겨룹니다. 맞힌 문제 수가 많을수록, 같으면
          페널티(푼 시각 + 오답 × 20분)가 적을수록 앞섭니다.
        </p>
      </header>

      {contests.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          아직 열린 대회가 없습니다.
        </p>
      ) : (
        <ContestList contests={contests} label="대회 목록" />
      )}
    </div>
  );
}
