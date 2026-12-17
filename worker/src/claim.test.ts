import { describe, expect, it } from "vitest";

import { claimedId, parseClaim } from "./claim";

const valid = {
  id: "0b8f7c2e-1d3a-4c5b-9e6f-7a8b9c0d1e2f",
  problem_id: 1000,
  language: "python",
  source_code: "print(3)",
  time_limit_ms: 1000,
  memory_limit_kb: 131072,
  test_cases: [
    { input: "1 2\n", expected_output: "3\n", is_sample: true },
    { input: "5 4\n", expected_output: "9\n", is_sample: false },
  ],
};

describe("parseClaim", () => {
  it("judge_claim_next() 결과를 채점 작업으로 바꾼다", () => {
    expect(parseClaim(valid)).toEqual({
      id: valid.id,
      problemId: 1000,
      language: "python",
      sourceCode: "print(3)",
      timeLimitMs: 1000,
      memoryLimitKb: 131072,
      testCases: valid.test_cases,
    });
  });

  it("빈 테스트케이스 목록은 그대로 넘긴다(판정 단계에서 SYSTEM_ERROR)", () => {
    expect(parseClaim({ ...valid, test_cases: [] }).testCases).toEqual([]);
  });

  it("형식이 틀리면 던진다", () => {
    expect(() => parseClaim(null)).toThrow();
    expect(() => parseClaim({ ...valid, id: "x" })).toThrow(/id/);
    expect(() => parseClaim({ ...valid, language: "c" })).toThrow(/언어/);
    expect(() => parseClaim({ ...valid, source_code: null })).toThrow();
    expect(() => parseClaim({ ...valid, time_limit_ms: 0 })).toThrow(/time_limit_ms/);
    expect(() => parseClaim({ ...valid, test_cases: [{ input: "1" }] })).toThrow(/테스트케이스 1/);
  });
});

describe("claimedId", () => {
  it("나머지가 깨져 있어도 id만 읽는다", () => {
    expect(claimedId({ id: valid.id, language: 1 })).toBe(valid.id);
    expect(claimedId({ id: "nope" })).toBeNull();
    expect(claimedId("x")).toBeNull();
  });
});
