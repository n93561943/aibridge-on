import { contestStatusLabels, type ContestStatus } from "@/lib/judge/contest";
import { cn } from "@/lib/utils";

const colors: Record<ContestStatus, string> = {
  running: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  upcoming: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  ended: "bg-muted text-foreground",
};

/** 대회 상태 배지(예정·진행 중·종료). 색과 글자를 함께 쓴다. */
export function ContestStatusBadge({
  status,
  className,
}: {
  status: ContestStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
        colors[status],
        className,
      )}
    >
      {contestStatusLabels[status]}
    </span>
  );
}
