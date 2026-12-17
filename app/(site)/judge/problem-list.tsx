import { CircleCheck } from "lucide-react";
import Link from "next/link";

import { DifficultyBadge } from "@/components/judge/difficulty-badge";
import type { ProblemSummary } from "@/lib/judge/problems";

/**
 * 문제 목록 행(번호·제목·난이도·정답자 수·내 해결 여부). 390px에서도 한 줄에 들어가도록 제목만 줄바꿈한다.
 * 해결 여부는 아이콘과 함께 글자(화면 읽기용)로도 알린다.
 */
export function ProblemList({
  problems,
  label,
  solvers,
  solvedByMe,
}: {
  problems: ProblemSummary[];
  label: string;
  solvers?: Map<number, number>;
  solvedByMe?: Set<number>;
}) {
  return (
    <ul aria-label={label} className="divide-y rounded-xl border">
      {problems.map((p) => (
        <li key={p.id}>
          <Link
            href={`/judge/problems/${p.id}`}
            className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
          >
            <span className="w-12 shrink-0 font-mono text-sm text-muted-foreground tabular-nums">
              {p.id}
            </span>
            <span className="min-w-0 flex-1 font-medium break-keep">
              {solvedByMe?.has(p.id) && (
                <>
                  <CircleCheck
                    aria-hidden
                    className="mr-1 inline size-4 -translate-y-px text-emerald-700 dark:text-emerald-300"
                  />
                  <span className="sr-only">해결함: </span>
                </>
              )}
              {p.title}
              {!p.isPublic && (
                <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  비공개
                </span>
              )}
            </span>
            {solvers && (
              <span className="hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:inline">
                정답 {solvers.get(p.id) ?? 0}명
              </span>
            )}
            <DifficultyBadge value={p.difficulty} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
