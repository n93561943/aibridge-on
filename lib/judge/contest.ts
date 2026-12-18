// 대회 공통(순수 함수): 상태 계산, 한국 시간 입력 변환, 관리자 입력 스키마. 서버·브라우저 공용.
import { z } from "zod";

export type ContestStatus = "upcoming" | "running" | "ended";

export const contestStatusLabels: Record<ContestStatus, string> = {
  upcoming: "예정",
  running: "진행 중",
  ended: "종료",
};

/** 시작 전 / 진행 중(start <= now < end) / 종료 */
export function contestStatus(
  startAt: string | Date,
  endAt: string | Date,
  now: Date = new Date(),
): ContestStatus {
  const t = now.getTime();
  if (t < new Date(startAt).getTime()) return "upcoming";
  if (t < new Date(endAt).getTime()) return "running";
  return "ended";
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** Date → datetime-local 입력값(한국 시간, "2026-12-18T14:00") */
export function toKstInputValue(value: string | Date): string {
  const d = new Date(new Date(value).getTime() + KST_OFFSET_MS);
  return d.toISOString().slice(0, 16);
}

/** datetime-local 입력값(한국 시간) → ISO 문자열. 형식이 틀리면 null */
export function parseKstInputValue(value: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - KST_OFFSET_MS;
  const check = new Date(utc + KST_OFFSET_MS);
  // 2월 30일 같은 없는 날짜를 거른다
  if (check.getUTCMonth() !== mo - 1 || check.getUTCDate() !== d || h > 23 || mi > 59) return null;
  return new Date(utc).toISOString();
}

const kstFormatter = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Asia/Seoul",
});

export function formatContestTime(value: string | Date): string {
  return kstFormatter.format(new Date(value));
}

/** 대회 기간 "n시간 m분" */
export function formatDuration(startAt: string | Date, endAt: string | Date): string {
  const minutes = Math.round((new Date(endAt).getTime() - new Date(startAt).getTime()) / 60_000);
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const mins = minutes % 60;
  return (
    [days && `${days}일`, hours && `${hours}시간`, mins && `${mins}분`].filter(Boolean).join(" ") ||
    "0분"
  );
}

const MAX_CONTEST_MS = 31 * 24 * 60 * 60 * 1000;

/** 관리자 대회 입력(시간은 한국 시간 datetime-local). DB 제약과 같은 범위. */
export const contestInputSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "제목: 입력해 주세요.")
      .max(200, "제목: 200자 이하로 써 주세요."),
    description: z.string().max(20000, "설명: 20,000자 이하로 써 주세요."),
    startAt: z.string(),
    endAt: z.string(),
    isPublic: z.boolean(),
  })
  .transform((v, ctx) => {
    const start = parseKstInputValue(v.startAt);
    const end = parseKstInputValue(v.endAt);
    if (!start)
      ctx.addIssue({
        code: "custom",
        path: ["startAt"],
        message: "시작: 날짜와 시각을 골라 주세요.",
      });
    if (!end)
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "종료: 날짜와 시각을 골라 주세요.",
      });
    if (!start || !end) return z.NEVER;
    const length = new Date(end).getTime() - new Date(start).getTime();
    if (length <= 0) {
      ctx.addIssue({ code: "custom", path: ["endAt"], message: "종료: 시작보다 뒤여야 합니다." });
      return z.NEVER;
    }
    if (length > MAX_CONTEST_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["endAt"],
        message: "종료: 대회 기간은 31일까지입니다.",
      });
      return z.NEVER;
    }
    return { ...v, startAt: start, endAt: end };
  });

export type ContestInput = z.input<typeof contestInputSchema>;

/** 대회 문제 라벨: A~Z, 필요하면 숫자 한 자리(A1) */
export const CONTEST_LABEL_PATTERN = /^[A-Z][0-9]?$/;

/** 다음 라벨 추천: 쓰지 않은 가장 앞 글자(A, B, …) */
export function nextContestLabel(used: string[]): string {
  const set = new Set(used);
  for (let i = 0; i < 26; i++) {
    const label = String.fromCharCode(65 + i);
    if (!set.has(label)) return label;
  }
  return "A1";
}
