import Link from "next/link";

import { ContestStatusBadge } from "@/components/judge/contest-status-badge";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { formatContestTime, formatDuration } from "@/lib/judge/contest";
import type { ContestDetail } from "@/lib/judge/contests";
import { cn } from "@/lib/utils";

/** 대회 화면 공통 머리: 빵부스러기·제목·상태·기간·탭(문제 / 스코어보드) */
export function ContestHeader({
  contest,
  active,
  extraCrumb,
}: {
  contest: ContestDetail;
  active: "overview" | "scoreboard" | "problem";
  extraCrumb?: string;
}) {
  const base = `/judge/contests/${contest.id}`;
  const tabs = [
    { href: base, label: "문제", key: "overview" },
    { href: `${base}/scoreboard`, label: "스코어보드", key: "scoreboard" },
  ] as const;
  return (
    <div className="flex flex-col gap-4">
      <Breadcrumb
        items={[
          { label: "온라인 저지", href: "/judge" },
          { label: "대회", href: "/judge/contests" },
          extraCrumb ? { label: contest.title, href: base } : { label: contest.title },
          ...(extraCrumb ? [{ label: extraCrumb }] : []),
        ]}
      />
      {!extraCrumb && (
        <header className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold break-keep sm:text-3xl">{contest.title}</h1>
            <ContestStatusBadge status={contest.status} />
            {!contest.isPublic && (
              <span className="rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">비공개</span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            {formatContestTime(contest.startAt)} ~ {formatContestTime(contest.endAt)} (
            {formatDuration(contest.startAt, contest.endAt)})
          </p>
        </header>
      )}
      {active !== "problem" && (
        <nav aria-label="대회 메뉴" className="flex gap-1 border-b">
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={active === tab.key ? "page" : undefined}
              className={cn(
                "-mb-px border-b-2 px-3 py-2 text-sm font-medium",
                active === tab.key
                  ? "border-foreground text-foreground"
                  : "border-transparent text-muted-foreground hover:text-foreground",
              )}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
