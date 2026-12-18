import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AutoRefresh } from "@/components/judge/auto-refresh";
import { ContestHeader } from "@/components/judge/contest-header";
import { formatContestTime } from "@/lib/judge/contest";
import {
  getContest,
  getScoreboard,
  listContestProblems,
  parseContestId,
} from "@/lib/judge/contests";
import { cellDescription, cellText, PENALTY_PER_WRONG_MINUTES } from "@/lib/judge/scoreboard";
import { cn } from "@/lib/utils";

type Props = { params: Promise<{ id: string }> };

async function load(params: Props["params"]) {
  const id = parseContestId((await params).id);
  return id === null ? null : getContest(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const contest = await load(params);
  return contest ? { title: `스코어보드 · ${contest.title}` } : {};
}

/**
 * 스코어보드(F-16, ICPC). 원자료는 DB 함수(닉네임·라벨·결과·시각만), 계산은 lib/judge/scoreboard.ts.
 * 진행 중에는 30초마다 자동 갱신한다.
 */
export default async function ScoreboardPage({ params }: Props) {
  const contest = await load(params);
  if (!contest) notFound();
  const problems = await listContestProblems(contest.id);
  const labels = problems.map((p) => p.label);
  const rows =
    contest.status === "upcoming" && labels.length === 0
      ? []
      : await getScoreboard(contest, labels);

  return (
    <div className="container-site flex max-w-5xl flex-col gap-6 py-10 sm:py-14">
      {contest.status === "running" && <AutoRefresh intervalMs={30_000} />}
      <ContestHeader contest={contest} active="scoreboard" />

      <p className="text-sm break-keep text-muted-foreground">
        맞힌 문제 수 → 페널티(푼 시각(분) + 그 문제의 오답 × {PENALTY_PER_WRONG_MINUTES}분)
        순입니다. 컴파일 오류·채점 서버 오류는 오답으로 세지 않고, 채점 중인 제출은 ?로 표시합니다.
        {contest.status === "running" && " 30초마다 자동으로 갱신됩니다."}
      </p>

      {contest.status === "upcoming" && labels.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          대회가 시작되면({formatContestTime(contest.startAt)}) 스코어보드가 열립니다.
        </p>
      ) : rows.length === 0 ? (
        <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
          아직 제출이 없습니다.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <caption className="sr-only">{contest.title} 스코어보드</caption>
            <thead className="bg-muted/50 text-xs whitespace-nowrap text-muted-foreground">
              <tr>
                <th scope="col" className="w-12 px-2 py-2 text-right font-medium">
                  순위
                </th>
                <th scope="col" className="px-2 py-2 text-left font-medium">
                  닉네임
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  해결
                </th>
                <th scope="col" className="px-2 py-2 text-right font-medium">
                  페널티
                </th>
                {labels.map((label) => (
                  <th
                    key={label}
                    scope="col"
                    className="w-14 px-2 py-2 text-center font-mono font-medium"
                  >
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.userKey} className="border-t">
                  <td className="px-2 py-2 text-right font-semibold tabular-nums">{row.rank}</td>
                  <th scope="row" className="max-w-40 px-2 py-2 text-left font-normal">
                    <span className="flex items-center gap-1">
                      <span className="truncate">{row.nickname}</span>
                      {row.isMine && (
                        <span className="shrink-0 rounded bg-primary px-1 text-xs text-primary-foreground">
                          나
                        </span>
                      )}
                    </span>
                  </th>
                  <td className="px-2 py-2 text-right tabular-nums">{row.solved}</td>
                  <td className="px-2 py-2 text-right tabular-nums">{row.penalty}</td>
                  {labels.map((label) => {
                    const cell = row.cells[label];
                    const text = cellText(cell);
                    return (
                      <td
                        key={label}
                        className={cn(
                          "px-1 py-1 text-center tabular-nums",
                          cell.solved &&
                            "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
                          !cell.solved &&
                            cell.wrong > 0 &&
                            !cell.pending &&
                            "bg-rose-50 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
                          !cell.solved &&
                            cell.pending > 0 &&
                            "bg-amber-50 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
                        )}
                      >
                        <span aria-hidden className="block font-semibold">
                          {text}
                        </span>
                        {cell.solved && (
                          <span aria-hidden className="block text-xs">
                            {cell.solvedMinute}분
                          </span>
                        )}
                        <span className="sr-only">{cellDescription(cell)}</span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
