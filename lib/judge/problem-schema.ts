// 관리자 문제 입력 검사(SPEC F-14). 문제 폼·JSON 일괄 업로드·Server Action 공용(순수, 브라우저에서도 쓴다).
// 범위는 DB check 제약(p10_judge_problems)과 맞춘다.

import { z } from "zod";

import { byteLength } from "./status";

export const TEST_CASE_MAX_BYTES = 1024 * 1024;
export const TEST_CASES_MAX = 100;
export const BULK_PROBLEMS_MAX = 200;
export const BULK_ERRORS_MAX = 20;
/** Server Action 요청 크기 한도(next.config의 serverActions.bodySizeLimit, Vercel 요청 한도 4.5MB 안쪽) */
export const ADMIN_UPLOAD_MAX_BYTES = 4 * 1024 * 1024;

const testCaseText = (label: string) =>
  z
    .string({ error: `${label}: 문자열로 넣어 주세요.` })
    .refine((v) => byteLength(v) <= TEST_CASE_MAX_BYTES, `${label}: 1MB까지 넣을 수 있습니다.`);

export const testCaseSchema = z.object({
  input: testCaseText("입력"),
  expectedOutput: testCaseText("출력"),
  isSample: z.boolean({ error: "예제 여부는 true 또는 false로 넣어 주세요." }).default(false),
});

const intIn = (label: string, min: number, max: number, unit: string) => {
  const message = `${label}: ${min}~${max}${unit} 사이의 정수로 넣어 주세요.`;
  return z.number({ error: message }).int(message).min(min, message).max(max, message);
};

export const problemInputSchema = z.object({
  title: z
    .string({ error: "제목을 넣어 주세요." })
    .trim()
    .min(1, "제목을 넣어 주세요.")
    .max(100, "제목은 100자 이하여야 합니다."),
  description: z
    .string({ error: "문제 설명을 넣어 주세요." })
    .min(1, "문제 설명을 넣어 주세요.")
    .max(20000, "문제 설명은 20,000자 이하여야 합니다."),
  inputFormat: z.string().max(5000, "입력 설명은 5,000자 이하여야 합니다.").default(""),
  outputFormat: z.string().max(5000, "출력 설명은 5,000자 이하여야 합니다.").default(""),
  timeLimitMs: intIn("시간 제한", 100, 10000, "ms").default(1000),
  memoryLimitMb: intIn("메모리 제한", 16, 512, "MB").default(128),
  difficulty: intIn("난이도", 1, 5, "").default(1),
  isPublic: z.boolean({ error: "공개 여부는 true 또는 false로 넣어 주세요." }).default(true),
  testCases: z
    .array(testCaseSchema, { error: "testCases는 배열이어야 합니다." })
    .min(1, "테스트케이스를 1개 이상 넣어 주세요.")
    .max(TEST_CASES_MAX, `테스트케이스는 ${TEST_CASES_MAX}개까지 넣을 수 있습니다.`)
    .refine(
      (cases) => cases.some((c) => c.isSample),
      "예제 테스트케이스를 1개 이상 지정해 주세요.",
    ),
});

export type ProblemInput = z.input<typeof problemInputSchema>;
export type ProblemData = z.output<typeof problemInputSchema>;

export const bulkProblemsSchema = z
  .array(problemInputSchema, { error: "최상위는 문제 배열이어야 합니다." })
  .min(1, "문제를 1개 이상 넣어 주세요.")
  .max(BULK_PROBLEMS_MAX, `문제는 ${BULK_PROBLEMS_MAX}개까지 한 번에 올릴 수 있습니다.`);

/** DB 함수(judge_admin_save_problem)에 넘길 모양 */
export function toDbProblem(data: ProblemData) {
  return {
    problem: {
      title: data.title,
      description: data.description,
      input_format: data.inputFormat,
      output_format: data.outputFormat,
      time_limit_ms: data.timeLimitMs,
      memory_limit_kb: data.memoryLimitMb * 1024,
      difficulty: data.difficulty,
      is_public: data.isPublic,
    },
    testCases: data.testCases.map((c) => ({
      input: c.input,
      expected_output: c.expectedOutput,
      is_sample: c.isSample,
    })),
  };
}

/** zod 경로 → "testCases[0].input" */
export function formatIssuePath(path: readonly PropertyKey[]): string {
  return path
    .map((key, i) => (typeof key === "number" ? `[${key}]` : `${i === 0 ? "" : "."}${String(key)}`))
    .join("");
}

/** 일괄 업로드 오류를 "문제 N번 (경로): 메시지" 형식으로, 최대 20개까지 */
export function formatBulkErrors(issues: readonly z.core.$ZodIssue[]): string[] {
  return issues.slice(0, BULK_ERRORS_MAX).map((issue) => {
    const [index, ...rest] = issue.path;
    if (typeof index !== "number") return issue.message;
    const where = rest.length ? ` (${formatIssuePath(rest)})` : "";
    return `문제 ${index + 1}번${where}: ${issue.message}`;
  });
}

/** 일괄 업로드 템플릿(관리자 화면에서 내려받는다) */
export const bulkTemplate: ProblemInput[] = [
  {
    title: "A+B",
    description: "두 정수 A와 B를 입력받아 **A+B**를 출력하세요.",
    inputFormat: "첫째 줄에 두 정수 A와 B가 공백으로 구분되어 주어집니다. (0 < A, B < 10)",
    outputFormat: "첫째 줄에 A+B를 출력합니다.",
    timeLimitMs: 1000,
    memoryLimitMb: 128,
    difficulty: 1,
    isPublic: true,
    testCases: [
      { input: "1 2\n", expectedOutput: "3\n", isSample: true },
      { input: "5 4\n", expectedOutput: "9\n", isSample: false },
    ],
  },
];
