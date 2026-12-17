import { cn } from "@/lib/utils";
import { difficultyLabels, toDifficulty } from "@/lib/judge/constants";

const colors = {
  1: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200",
  2: "bg-sky-100 text-sky-900 dark:bg-sky-950 dark:text-sky-200",
  3: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-200",
  4: "bg-orange-100 text-orange-900 dark:bg-orange-950 dark:text-orange-200",
  5: "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200",
} as const;

/** 난이도 배지(1~5단계). 색만으로 구분하지 않도록 글자도 함께 보여 준다. */
export function DifficultyBadge({ value, className }: { value: number; className?: string }) {
  const d = toDifficulty(value);
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-xs font-medium",
        colors[d],
        className,
      )}
    >
      <span className="sr-only">난이도 </span>
      {difficultyLabels[d]}
    </span>
  );
}
