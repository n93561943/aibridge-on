import { cn } from "@/lib/utils";

/**
 * 레벨 배지 "Lv.3". 색만으로 구분하지 않고 숫자를 함께 쓴다.
 * plain: 화면 읽기용 "레벨" 글자 없이 보이는 그대로(이름이 따로 붙은 버튼 안에서 쓸 때).
 */
export function LevelBadge({
  level,
  className,
  plain = false,
}: {
  level: number;
  className?: string;
  plain?: boolean;
}) {
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground tabular-nums",
        className,
      )}
    >
      {plain ? (
        `Lv.${level}`
      ) : (
        <>
          <span className="sr-only">레벨 </span>
          <span aria-hidden>Lv.</span>
          {level}
        </>
      )}
    </span>
  );
}
