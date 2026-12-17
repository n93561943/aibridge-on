import Link from "next/link";

import type { MyJudgeStats } from "@/lib/judge/progress";

import { LevelBadge } from "./level-badge";

/** 내 레벨·경험치·다음 레벨까지 진행률(온라인 저지 홈, /me) */
export function LevelCard({
  stats,
  rank,
  className,
}: {
  stats: MyJudgeStats;
  rank?: number | null;
  className?: string;
}) {
  const { level } = stats;
  const percent = Math.round(level.progress * 100);
  return (
    <div className={`flex flex-col gap-3 rounded-xl border bg-background p-4 ${className ?? ""}`}>
      <div className="flex flex-wrap items-center gap-2">
        <LevelBadge level={level.level} className="text-sm" />
        <span className="text-lg font-bold tabular-nums">
          {stats.xp.toLocaleString("ko-KR")} XP
        </span>
        {rank ? (
          <Link
            href="/judge/ranking"
            className="ml-auto text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            랭킹 {rank.toLocaleString("ko-KR")}위
          </Link>
        ) : null}
      </div>
      <div className="flex flex-col gap-1">
        <div
          role="progressbar"
          aria-label="다음 레벨까지"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={percent}
          className="h-2 overflow-hidden rounded-full bg-muted"
        >
          <div className="h-full rounded-full bg-primary" style={{ width: `${percent}%` }} />
        </div>
        <p className="text-xs text-muted-foreground">
          {level.isMax
            ? "최고 레벨입니다."
            : `다음 레벨(Lv.${level.level + 1})까지 ${(level.nextMin! - stats.xp).toLocaleString("ko-KR")} XP`}
        </p>
      </div>
      <dl className="flex gap-4 text-sm">
        <div className="flex gap-1">
          <dt className="text-muted-foreground">해결</dt>
          <dd className="tabular-nums">{stats.solvedCount}문제</dd>
        </div>
        <div className="flex gap-1">
          <dt className="text-muted-foreground">제출</dt>
          <dd className="tabular-nums">{stats.submitCount}회</dd>
        </div>
      </dl>
    </div>
  );
}
