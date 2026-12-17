import type { Metadata } from "next";
import Link from "next/link";

import { LevelBadge } from "@/components/judge/level-badge";
import { parsePage } from "@/lib/judge/constants";
import { xpForDifficulty } from "@/lib/judge/level";
import { getMyRank, listRanking } from "@/lib/judge/progress";

export const metadata: Metadata = { title: "랭킹" };

/**
 * 경험치 랭킹(SPEC 12.3, 50명씩). 공개 뷰(judge_ranking)만 읽는다: 닉네임·레벨·경험치·해결 수.
 * 순서: 경험치 → 해결 수 → 먼저 달성한 순. 보호자 동의 대기·정지 회원은 빠진다.
 */
export default async function RankingPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  const page = parsePage((await searchParams).page);
  const [{ rows, hasMore }, mine] = await Promise.all([listRanking(page), getMyRank()]);

  return (
    <div className="container-site flex max-w-3xl flex-col gap-6 py-10 sm:py-14">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold sm:text-3xl">랭킹</h1>
        <p className="text-sm break-keep text-muted-foreground">
          문제를 처음 맞히면 난이도에 따라 경험치를 받습니다(입문 {xpForDifficulty(1)} · 기초{" "}
          {xpForDifficulty(2)} · 보통 {xpForDifficulty(3)} · 어려움 {xpForDifficulty(4)} · 도전{" "}
          {xpForDifficulty(5)} XP). 같은 문제를 다시 맞혀도 경험치는 늘지 않습니다.
        </p>
        {mine && (
          <p className="text-sm">
            내 순위: <strong className="tabular-nums">{mine.rank.toLocaleString("ko-KR")}위</strong>{" "}
            · {mine.xp.toLocaleString("ko-KR")} XP
          </p>
        )}
      </header>

      {rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
          {page > 1 ? "이 페이지에는 순위가 없습니다." : "아직 제출한 회원이 없습니다."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[360px] text-sm">
            <caption className="sr-only">경험치 랭킹</caption>
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="w-14 px-3 py-2 text-right font-medium">
                  순위
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  닉네임
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  경험치
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  해결
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={`${row.rank}-${row.nickname}`} className="border-t">
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{row.rank}</td>
                  <td className="px-3 py-2">
                    <span className="flex items-center gap-2">
                      <LevelBadge level={row.level} />
                      <span className="truncate">{row.nickname}</span>
                      {row.isMine && (
                        <span className="rounded bg-primary px-1 text-xs text-primary-foreground">
                          나
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {row.xp.toLocaleString("ko-KR")}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{row.solvedCount}</td>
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
              href={`/judge/ranking?page=${page - 1}`}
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
              href={`/judge/ranking?page=${page + 1}`}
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
