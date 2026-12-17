// 채점 언어 → Piston 런타임 매핑(SPEC 12, D12: Python 먼저).
// 채점 워커(worker/)도 이 파일을 그대로 가져다 쓰므로 `@/` 별칭·server-only를 쓰지 않는다.
// 언어를 추가할 때는 DB check 제약(judge_submissions.language)과 worker/install-runtimes.sh도 함께 고친다.

export const JUDGE_LANGUAGES = {
  python: {
    label: "Python 3",
    piston: { language: "python", version: "3.10.0" },
    filename: "main.py",
    // Python은 컴파일 단계가 없다. 문법 오류도 실행 중 오류(RUNTIME_ERROR)로 나온다.
    compiled: false,
  },
} as const;

export type JudgeLanguage = keyof typeof JUDGE_LANGUAGES;

export function isJudgeLanguage(value: unknown): value is JudgeLanguage {
  return typeof value === "string" && Object.hasOwn(JUDGE_LANGUAGES, value);
}
