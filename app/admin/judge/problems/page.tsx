import type { Metadata } from "next";
import Link from "next/link";

import { DifficultyBadge } from "@/components/judge/difficulty-badge";
import { buttonVariants } from "@/components/ui/button";
import { adminDateTime } from "@/lib/admin/labels";
import { PROBLEMS_PAGE_SIZE, parsePage } from "@/lib/judge/constants";
import { listAdminProblems } from "@/lib/judge/admin";

export const metadata: Metadata = { title: "문제 관리" };

/** 관리자 문제 목록(F-14): 공개 여부·테스트케이스 수·제출 수 */
export default async function AdminProblemsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePage((await searchParams).page);
  const { problems, total } = await listAdminProblems(page);
  const lastPage = Math.max(1, Math.ceil(total / PROBLEMS_PAGE_SIZE));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">전체 {total}문제</p>
        <div className="flex gap-2">
          <Link
            href="/admin/judge/problems/bulk"
            className={buttonVariants({ variant: "outline" })}
          >
            JSON 일괄 업로드
          </Link>
          <Link href="/admin/judge/problems/new" className={buttonVariants()}>
            새 문제
          </Link>
        </div>
      </div>

      {problems.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-background p-8 text-center text-muted-foreground">
          아직 문제가 없습니다.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">문제 목록(최근 추가한 문제 먼저)</caption>
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  번호
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  제목
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  난이도
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  공개
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  테스트케이스
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  제출
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  수정 시각
                </th>
              </tr>
            </thead>
            <tbody>
              {problems.map((p) => (
                <tr key={p.id} className="border-t">
                  <td className="px-3 py-2 font-mono">{p.id}</td>
                  <td className="max-w-64 truncate px-3 py-2">
                    <Link
                      href={`/admin/judge/problems/${p.id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {p.title}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <DifficultyBadge value={p.difficulty} />
                  </td>
                  <td className="px-3 py-2">{p.isPublic ? "공개" : "비공개"}</td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {p.testCaseCount}
                    <span className="text-muted-foreground"> (예제 {p.sampleCount})</span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{p.submissionCount}</td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                    {adminDateTime.format(new Date(p.updatedAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lastPage > 1 && (
        <nav aria-label="페이지" className="flex items-center justify-center gap-4 text-sm">
          {page > 1 ? (
            <Link
              href={`/admin/judge/problems?page=${page - 1}`}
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
              href={`/admin/judge/problems?page=${page + 1}`}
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
