import Link from "next/link";

import { ContestStatusBadge } from "@/components/judge/contest-status-badge";
import { formatContestTime, formatDuration } from "@/lib/judge/contest";
import type { ContestSummary } from "@/lib/judge/contests";

/** 대회 목록 행(제목·비공개 표시·상태·기간) */
export function ContestList({ contests, label }: { contests: ContestSummary[]; label: string }) {
  return (
    <ul aria-label={label} className="divide-y rounded-xl border">
      {contests.map((c) => (
        <li key={c.id}>
          <Link
            href={`/judge/contests/${c.id}`}
            className="flex flex-col gap-1 px-4 py-3 transition-colors hover:bg-muted/50"
          >
            <span className="flex items-start gap-2">
              <span className="min-w-0 flex-1 font-medium break-keep">
                {c.title}
                {!c.isPublic && (
                  <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
                    비공개
                  </span>
                )}
              </span>
              <ContestStatusBadge status={c.status} />
            </span>
            <span className="text-xs text-muted-foreground">
              {formatContestTime(c.startAt)} ~ {formatContestTime(c.endAt)} (
              {formatDuration(c.startAt, c.endAt)})
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
