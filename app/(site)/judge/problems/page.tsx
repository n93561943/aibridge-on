import type { Metadata } from "next";
import Link from "next/link";

import { PROBLEMS_PAGE_SIZE, parsePage } from "@/lib/judge/constants";
import { listProblems } from "@/lib/judge/problems";
import { getProblemProgress } from "@/lib/judge/progress";

import { ProblemList } from "../problem-list";

export const metadata: Metadata = { title: "문제" };

/** 문제 목록(F-12): 번호·제목·난이도·정답자 수·내 해결 여부 */
export default async function ProblemsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePage((await searchParams).page);
  const { problems, total } = await listProblems(page);
  const { solvers, solvedByMe } = await getProblemProgress(problems.map((p) => p.id));
  const lastPage = Math.max(1, Math.ceil(total / PROBLEMS_PAGE_SIZE));

  return (
    <div className="container-site flex max-w-3xl flex-col gap-6 py-10 sm:py-14">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">문제</h1>
        <p className="text-sm text-muted-foreground">전체 {total}문제</p>
      </header>

      {problems.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {total === 0 ? "아직 공개된 문제가 없습니다." : "이 페이지에는 문제가 없습니다."}
        </p>
      ) : (
        <ProblemList
          problems={problems}
          label="문제 목록"
          solvers={solvers}
          solvedByMe={solvedByMe}
        />
      )}

      {lastPage > 1 && (
        <nav aria-label="페이지" className="flex items-center justify-center gap-4 text-sm">
          {page > 1 ? (
            <Link
              href={`/judge/problems?page=${page - 1}`}
              className="underline-offset-4 hover:underline"
            >
              이전
            </Link>
          ) : (
            <span className="text-muted-foreground">이전</span>
          )}
          <span aria-current="page">
            {page} / {lastPage}
          </span>
          {page < lastPage ? (
            <Link
              href={`/judge/problems?page=${page + 1}`}
              className="underline-offset-4 hover:underline"
            >
              다음
            </Link>
          ) : (
            <span className="text-muted-foreground">다음</span>
          )}
        </nav>
      )}
    </div>
  );
}
