import type { Metadata } from "next";
import Link from "next/link";

import { StatusBadge } from "@/components/judge/status-badge";
import { getCurrentUser } from "@/lib/auth/current-user";
import { parsePage, parseProblemId } from "@/lib/judge/constants";
import { formatCodeBytes, shortSubmissionId, submissionDateTime } from "@/lib/judge/status";
import { listSubmissions } from "@/lib/judge/submissions";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "제출 현황" };

type SearchParams = { page?: string; problem?: string; mine?: string };

function listHref(params: { page?: number; problem?: number | null; mine?: boolean }) {
  const q = new URLSearchParams();
  if (params.problem) q.set("problem", String(params.problem));
  if (params.mine) q.set("mine", "1");
  if (params.page && params.page > 1) q.set("page", String(params.page));
  const s = q.toString();
  return s ? `/judge/submissions?${s}` : "/judge/submissions";
}

/**
 * 제출 현황(F-13, SPEC 12.3). 공개 뷰(judge_submissions_public)만 읽는다:
 * 소스 코드·오류 메시지·작성자 id는 없고 닉네임만 보인다. 비공개 문제·대회 제출은 빠진다.
 */
export default async function SubmissionsPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  const sp = await searchParams;
  const page = parsePage(sp.page);
  const problemId = sp.problem ? parseProblemId(sp.problem) : null;
  const user = await getCurrentUser();
  const mine = sp.mine === "1" && Boolean(user);
  const { rows, hasMore } = await listSubmissions({ page, problemId, mine });

  const tabs = [
    { label: "전체 제출", href: listHref({ problem: problemId }), active: !mine },
    ...(user
      ? [{ label: "내 제출", href: listHref({ problem: problemId, mine: true }), active: mine }]
      : []),
  ];

  return (
    <div className="container-site flex max-w-5xl flex-col gap-6 py-10 sm:py-14">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">제출 현황</h1>
        {problemId && (
          <p className="text-sm text-muted-foreground">
            <Link
              href={`/judge/problems/${problemId}`}
              className="underline-offset-4 hover:underline"
            >
              {problemId}번 문제
            </Link>
            의 제출만 보는 중 ·{" "}
            <Link href={listHref({ mine })} className="underline-offset-4 hover:underline">
              모든 문제 보기
            </Link>
          </p>
        )}
      </header>

      <nav aria-label="제출 보기" className="flex gap-2">
        {tabs.map((tab) => (
          <Link
            key={tab.label}
            href={tab.href}
            aria-current={tab.active ? "page" : undefined}
            className={cn(
              "inline-flex h-9 items-center rounded-full border px-4 text-sm font-medium",
              tab.active ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted",
            )}
          >
            {tab.label}
          </Link>
        ))}
        {sp.mine === "1" && !user && (
          <Link
            href={`/login?next=${encodeURIComponent(listHref({ problem: problemId, mine: true }))}`}
            className="inline-flex h-9 items-center text-sm underline-offset-4 hover:underline"
          >
            로그인하면 내 제출을 볼 수 있습니다
          </Link>
        )}
      </nav>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {page > 1 ? "이 페이지에는 제출이 없습니다." : "아직 제출이 없습니다."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[720px] text-sm">
            <caption className="sr-only">제출 목록(최신순)</caption>
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  제출
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  문제
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  닉네임
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  결과
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  메모리
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  시간
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  코드 길이
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  제출 시각
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t">
                  <td className="px-3 py-2 font-mono">
                    <Link
                      href={`/judge/submissions/${row.id}`}
                      className="underline-offset-4 hover:underline"
                    >
                      {shortSubmissionId(row.id)}
                    </Link>
                  </td>
                  <td className="max-w-48 truncate px-3 py-2">
                    <Link
                      href={row.problemHref}
                      className="underline-offset-4 hover:underline"
                      title={row.problemTitle}
                    >
                      <span className="font-mono text-muted-foreground">
                        {row.contestId ? `대회 ${row.contestLabel ?? ""}`.trim() : row.problemId}
                      </span>{" "}
                      {row.problemTitle}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    {row.nickname ?? "-"}
                    {row.isMine && (
                      <span className="ml-1 rounded bg-primary px-1 text-xs text-primary-foreground">
                        나<span className="sr-only">의 제출</span>
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <StatusBadge status={row.status} />
                  </td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                    {row.memoryKb !== null ? `${row.memoryKb.toLocaleString("ko-KR")} KB` : "-"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                    {row.timeMs !== null ? `${row.timeMs} ms` : "-"}
                  </td>
                  <td className="px-3 py-2 text-right font-mono whitespace-nowrap">
                    {formatCodeBytes(row.codeBytes)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-muted-foreground">
                    <time dateTime={row.createdAt}>
                      {submissionDateTime.format(new Date(row.createdAt))}
                    </time>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {(page > 1 || hasMore) && (
        <nav aria-label="페이지" className="flex items-center justify-center gap-4 text-sm">
          {page > 1 ? (
            <Link
              href={listHref({ page: page - 1, problem: problemId, mine })}
              className="underline-offset-4 hover:underline"
            >
              이전
            </Link>
          ) : (
            <span className="text-muted-foreground">이전</span>
          )}
          <span aria-current="page">{page}쪽</span>
          {hasMore ? (
            <Link
              href={listHref({ page: page + 1, problem: problemId, mine })}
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
