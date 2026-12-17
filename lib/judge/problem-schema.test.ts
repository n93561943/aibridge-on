import { describe, expect, it } from "vitest";

import {
  bulkProblemsSchema,
  bulkTemplate,
  formatBulkErrors,
  formatIssuePath,
  problemInputSchema,
  TEST_CASE_MAX_BYTES,
  toDbProblem,
} from "./problem-schema";

const base = {
  title: "A+B",
  description: "더하기",
  testCases: [{ input: "1 2", expectedOutput: "3", isSample: true }],
};

describe("problemInputSchema", () => {
  it("빠진 값은 기본값으로 채운다", () => {
    const data = problemInputSchema.parse(base);
    expect(data).toMatchObject({
      inputFormat: "",
      outputFormat: "",
      timeLimitMs: 1000,
      memoryLimitMb: 128,
      difficulty: 1,
      isPublic: true,
    });
  });

  it("테스트케이스 0개·예제 0개는 거부", () => {
    expect(problemInputSchema.safeParse({ ...base, testCases: [] }).success).toBe(false);
    const noSample = problemInputSchema.safeParse({
      ...base,
      testCases: [{ input: "1", expectedOutput: "1", isSample: false }],
    });
    expect(noSample.error?.issues[0].message).toBe("예제 테스트케이스를 1개 이상 지정해 주세요.");
  });

  it("DB 제약과 같은 범위를 검사한다", () => {
    for (const bad of [
      { title: " " },
      { title: "가".repeat(101) },
      { timeLimitMs: 99 },
      { timeLimitMs: 10001 },
      { timeLimitMs: 1000.5 },
      { memoryLimitMb: 15 },
      { memoryLimitMb: 513 },
      { difficulty: 6 },
      { isPublic: "yes" },
    ]) {
      expect(problemInputSchema.safeParse({ ...base, ...bad }).success, JSON.stringify(bad)).toBe(
        false,
      );
    }
  });

  it("테스트케이스 한 칸은 1MB(바이트)까지", () => {
    const ok = "a".repeat(TEST_CASE_MAX_BYTES);
    expect(
      problemInputSchema.safeParse({
        ...base,
        testCases: [{ input: ok, expectedOutput: "", isSample: true }],
      }).success,
    ).toBe(true);
    expect(
      problemInputSchema.safeParse({
        ...base,
        testCases: [{ input: `${ok}a`, expectedOutput: "", isSample: true }],
      }).success,
    ).toBe(false);
  });

  it("DB 함수에 넘길 모양으로 바꾼다(MB → KB, snake_case)", () => {
    const db = toDbProblem(problemInputSchema.parse({ ...base, memoryLimitMb: 256 }));
    expect(db.problem.memory_limit_kb).toBe(262144);
    expect(db.testCases).toEqual([{ input: "1 2", expected_output: "3", is_sample: true }]);
  });
});

describe("일괄 업로드", () => {
  it("템플릿은 그대로 통과한다", () => {
    expect(bulkProblemsSchema.safeParse(bulkTemplate).success).toBe(true);
  });

  it("오류는 '문제 N번 (경로): 메시지' 형식, 최대 20개", () => {
    const items = Array.from({ length: 25 }, () => ({ ...base, difficulty: 9 }));
    items[1] = {
      ...base,
      testCases: [{ input: 1, expectedOutput: "3", isSample: true }],
    } as never;
    const result = bulkProblemsSchema.safeParse(items);
    const errors = formatBulkErrors(result.error!.issues);
    expect(errors).toHaveLength(20);
    expect(errors[0]).toBe("문제 1번 (difficulty): 난이도: 1~5 사이의 정수로 넣어 주세요.");
    expect(errors[1]).toBe("문제 2번 (testCases[0].input): 입력: 문자열로 넣어 주세요.");
  });

  it("배열이 아니거나 200개를 넘으면 전체 오류", () => {
    expect(formatBulkErrors(bulkProblemsSchema.safeParse({}).error!.issues)).toEqual([
      "최상위는 문제 배열이어야 합니다.",
    ]);
    const tooMany = bulkProblemsSchema.safeParse(Array.from({ length: 201 }, () => base));
    expect(formatBulkErrors(tooMany.error!.issues)[0]).toMatch(/200개까지/);
  });

  it("경로 표시", () => {
    expect(formatIssuePath(["testCases", 3, "expectedOutput"])).toBe("testCases[3].expectedOutput");
    expect(formatIssuePath(["title"])).toBe("title");
  });
});
