import { describe, expect, it } from "vitest";

import {
  formatMemoryLimit,
  formatTimeLimit,
  parsePage,
  parseProblemId,
  toDifficulty,
} from "./constants";

describe("온라인 저지 상수·변환", () => {
  it("문제 번호는 양의 정수만 받는다", () => {
    expect(parseProblemId("1000")).toBe(1000);
    for (const bad of ["0", "-1", "01", "1.5", "abc", "1e3", "", "1".repeat(16)]) {
      expect(parseProblemId(bad)).toBeNull();
    }
  });

  it("page는 잘못되면 1", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage(undefined)).toBe(1);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("x")).toBe(1);
  });

  it("난이도는 1~5 밖이면 1", () => {
    expect(toDifficulty(3)).toBe(3);
    expect(toDifficulty(0)).toBe(1);
    expect(toDifficulty(9)).toBe(1);
  });

  it("제한 표시", () => {
    expect(formatTimeLimit(1000)).toBe("1초");
    expect(formatTimeLimit(1500)).toBe("1.5초");
    expect(formatMemoryLimit(131072)).toBe("128MB");
  });
});
