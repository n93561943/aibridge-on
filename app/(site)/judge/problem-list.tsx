import Link from "next/link";

import { DifficultyBadge } from "@/components/judge/difficulty-badge";
import type { ProblemSummary } from "@/lib/judge/problems";

/** 문제 목록 행(번호·제목·난이도). 390px에서도 한 줄에 들어가도록 제목만 줄바꿈한다. */
export function ProblemList({ problems, label }: { problems: ProblemSummary[]; label: string }) {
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
              {p.title}
              {!p.isPublic && (
                <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                  비공개
                </span>
              )}
            </span>
            <DifficultyBadge value={p.difficulty} />
          </Link>
        </li>
      ))}
    </ul>
  );
}
