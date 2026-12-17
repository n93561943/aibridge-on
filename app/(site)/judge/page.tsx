import Link from "next/link";

import { LevelCard } from "@/components/judge/level-card";
import { Button } from "@/components/ui/button";
import { getCurrentUser } from "@/lib/auth/current-user";
import { listRecentProblems } from "@/lib/judge/problems";
import { getMyJudgeStats, getMyRank, getProblemProgress } from "@/lib/judge/progress";

import { ProblemList } from "./problem-list";

/** 온라인 저지 홈: 내 레벨·경험치, 최근 문제. 진행 중 대회는 J6에서 추가한다. */
export default async function JudgeHomePage() {
  const [recent, user, stats, myRank] = await Promise.all([
    listRecentProblems(5),
    getCurrentUser(),
    getMyJudgeStats(),
    getMyRank(),
  ]);
  const { solvers, solvedByMe } = await getProblemProgress(recent.map((p) => p.id));

  return (
    <div className="container-site flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
      <header className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold sm:text-3xl">온라인 저지</h1>
        <p className="break-keep text-muted-foreground">
          파이썬으로 문제를 풀고 코드를 제출하면 바로 채점 결과를 확인할 수 있습니다. 문제를 처음
          맞히면 난이도에 따라 경험치를 받고 레벨이 오릅니다.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href="/judge/problems">전체 문제 보기</Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/judge/ranking">랭킹 보기</Link>
          </Button>
        </div>
      </header>

      <section aria-labelledby="my-level" className="flex flex-col gap-3">
        <h2 id="my-level" className="text-lg font-semibold">
          내 레벨
        </h2>
        {stats ? (
          <LevelCard stats={stats} rank={myRank?.rank} />
        ) : (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            {user ? (
              "가입을 마치면 레벨과 경험치가 기록됩니다."
            ) : (
              <>
                <Link
                  href="/login?next=%2Fjudge"
                  className="font-medium underline underline-offset-4"
                >
                  로그인
                </Link>
                하면 푼 문제와 레벨이 기록됩니다.
              </>
            )}
          </p>
        )}
      </section>

      <section aria-labelledby="recent-problems" className="flex flex-col gap-3">
        <h2 id="recent-problems" className="text-lg font-semibold">
          최근 추가된 문제
        </h2>
        {recent.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
            아직 공개된 문제가 없습니다.
          </p>
        ) : (
          <ProblemList
            problems={recent}
            label="최근 추가된 문제"
            solvers={solvers}
            solvedByMe={solvedByMe}
          />
        )}
      </section>
    </div>
  );
}
