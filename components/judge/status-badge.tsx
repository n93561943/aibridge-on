import { LoaderCircle } from "lucide-react";

import { isPendingStatus, statusLabels, type SubmissionStatus } from "@/lib/judge/status";
import { cn } from "@/lib/utils";

const colors: Record<SubmissionStatus, string> = {
  PENDING: "text-muted-foreground",
  JUDGING: "text-sky-700 dark:text-sky-300",
  ACCEPTED: "text-emerald-700 dark:text-emerald-300",
  WRONG_ANSWER: "text-rose-700 dark:text-rose-300",
  TIME_LIMIT_EXCEEDED: "text-amber-700 dark:text-amber-300",
  MEMORY_LIMIT_EXCEEDED: "text-amber-700 dark:text-amber-300",
  RUNTIME_ERROR: "text-violet-700 dark:text-violet-300",
  COMPILE_ERROR: "text-slate-700 dark:text-slate-300",
  SYSTEM_ERROR: "text-slate-700 dark:text-slate-300",
};

/** 채점 결과 표시. 색만으로 구분하지 않도록 글자로 결과를 쓴다. */
export function StatusBadge({
  status,
  className,
}: {
  status: SubmissionStatus;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 font-semibold whitespace-nowrap",
        colors[status],
        className,
      )}
    >
      {isPendingStatus(status) && <LoaderCircle aria-hidden className="size-3.5 animate-spin" />}
      {statusLabels[status]}
    </span>
  );
}
