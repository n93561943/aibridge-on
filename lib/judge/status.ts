// 제출 상태·제출 입력 규칙(SPEC F-13). 순수 함수 — 서버·브라우저 공용.

export const SUBMISSION_STATUSES = [
  "PENDING",
  "JUDGING",
  "ACCEPTED",
  "WRONG_ANSWER",
  "TIME_LIMIT_EXCEEDED",
  "MEMORY_LIMIT_EXCEEDED",
  "RUNTIME_ERROR",
  "COMPILE_ERROR",
  "SYSTEM_ERROR",
] as const;

export type SubmissionStatus = (typeof SUBMISSION_STATUSES)[number];

export const statusLabels: Record<SubmissionStatus, string> = {
  PENDING: "채점 대기",
  JUDGING: "채점 중",
  ACCEPTED: "맞았습니다",
  WRONG_ANSWER: "틀렸습니다",
  TIME_LIMIT_EXCEEDED: "시간 초과",
  MEMORY_LIMIT_EXCEEDED: "메모리 초과",
  RUNTIME_ERROR: "런타임 에러",
  COMPILE_ERROR: "컴파일 에러",
  SYSTEM_ERROR: "채점 오류",
};

export function toSubmissionStatus(value: unknown): SubmissionStatus {
  return (SUBMISSION_STATUSES as readonly unknown[]).includes(value)
    ? (value as SubmissionStatus)
    : "SYSTEM_ERROR";
}

/** 아직 결과가 나오지 않은 상태(화면이 자동 갱신을 계속한다) */
export function isPendingStatus(status: SubmissionStatus): boolean {
  return status === "PENDING" || status === "JUDGING";
}

/** 워커 하트비트가 이보다 오래되면 "채점 서버 점검 중"으로 본다(SPEC 12.1) */
export const WORKER_STALE_MS = 60_000;

export function isWorkerOnline(lastSeenAt: string | null | undefined, now = Date.now()): boolean {
  if (!lastSeenAt) return false;
  const seen = new Date(lastSeenAt).getTime();
  return Number.isFinite(seen) && now - seen <= WORKER_STALE_MS;
}

export const SUBMISSIONS_PAGE_SIZE = 50;

/** 소스 코드 최대 크기(DB check: octet_length ≤ 65536) */
export const SOURCE_CODE_MAX_BYTES = 65536;

export function byteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

/** 제출할 수 없는 코드면 이유, 괜찮으면 null */
export function sourceCodeError(code: string): string | null {
  if (code.trim() === "") return "코드를 입력해 주세요.";
  if (byteLength(code) > SOURCE_CODE_MAX_BYTES) return "코드는 64KB까지 제출할 수 있습니다.";
  return null;
}

/** 코드 길이 표시: 512 B · 1.5 KB */
export function formatCodeBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1).replace(/\.0$/, "")} KB`;
}

export const submissionDateTime = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "short",
  timeStyle: "medium",
  timeZone: "Asia/Seoul",
});

/** 제출 id(uuid) 앞 8자리. 화면에 짧게 보여 줄 때 쓴다. */
export function shortSubmissionId(id: string): string {
  return id.slice(0, 8);
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function parseSubmissionId(value: string): string | null {
  return UUID.test(value) ? value.toLowerCase() : null;
}
