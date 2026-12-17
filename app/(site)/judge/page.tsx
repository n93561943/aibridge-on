import Link from "next/link";

import { Button } from "@/components/ui/button";
import { listRecentProblems } from "@/lib/judge/problems";

import { ProblemList } from "./problem-list";

/** 온라인 저지 홈. 내 레벨(J5)·진행 중 대회(J6)는 해당 단계에서 추가한다. */
export default async function JudgeHomePage() {
  const recent = await listRecentProblems(5);

  return (
    <div className="container-site flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">온라인 저지</h1>
        <p className="break-keep text-muted-foreground">
          파이썬으로 문제를 풀고 코드를 제출하면 바로 채점 결과를 확인할 수 있습니다.
        </p>
        <div>
          <Button asChild>
            <Link href="/judge/problems">전체 문제 보기</Link>
          </Button>
        </div>
      </header>

      <section aria-labelledby="recent-problems" className="flex flex-col gap-3">
        <h2 id="recent-problems" className="text-lg font-semibold">
          최근 추가된 문제
        </h2>
        {recent.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            아직 공개된 문제가 없습니다.
          </p>
        ) : (
          <ProblemList problems={recent} label="최근 추가된 문제" />
        )}
      </section>
    </div>
  );
}
