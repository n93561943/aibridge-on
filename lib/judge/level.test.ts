import { describe, expect, it } from "vitest";

import {
  DEFAULT_LEVEL_THRESHOLDS,
  levelForXp,
  parseThresholds,
  parseThresholdsInput,
  thresholdsError,
  xpForDifficulty,
} from "./level";

describe("xpForDifficulty (DB judge_xp_for_difficulty와 같음)", () => {
  it("난이도 1~5 → 10/20/40/70/100", () => {
    expect([1, 2, 3, 4, 5].map(xpForDifficulty)).toEqual([10, 20, 40, 70, 100]);
    expect(xpForDifficulty(9)).toBe(10);
  });
});

describe("levelForXp 경계값", () => {
  const t = [0, 30, 80];

  it("기준 경험치에 딱 닿으면 다음 레벨", () => {
    expect(levelForXp(0, t).level).toBe(1);
    expect(levelForXp(29, t).level).toBe(1);
    expect(levelForXp(30, t).level).toBe(2);
    expect(levelForXp(79, t).level).toBe(2);
    expect(levelForXp(80, t).level).toBe(3);
  });

  it("진행률과 다음 레벨 경험치", () => {
    expect(levelForXp(55, t)).toEqual({
      level: 2,
      xp: 55,
      currentMin: 30,
      nextMin: 80,
      progress: 0.5,
      isMax: false,
    });
  });

  it("최고 레벨을 넘어도 최고 레벨, 진행률 1", () => {
    const info = levelForXp(100_000, t);
    expect(info).toMatchObject({ level: 3, nextMin: null, progress: 1, isMax: true });
  });

  it("음수·소수·NaN은 0 이상 정수로 본다", () => {
    expect(levelForXp(-5, t).xp).toBe(0);
    expect(levelForXp(30.9, t).xp).toBe(30);
    expect(levelForXp(Number.NaN, t).level).toBe(1);
  });

  it("기본 기준표는 Lv.1~10", () => {
    expect(levelForXp(0, DEFAULT_LEVEL_THRESHOLDS).level).toBe(1);
    expect(levelForXp(2600, DEFAULT_LEVEL_THRESHOLDS).level).toBe(10);
  });
});

describe("기준표 검사", () => {
  it("올바른 표", () => {
    expect(thresholdsError([0, 10])).toBeNull();
    expect(thresholdsError(DEFAULT_LEVEL_THRESHOLDS)).toBeNull();
  });

  it("틀린 표는 이유를 알려 주고, 읽을 때는 기본값으로 바꾼다", () => {
    expect(thresholdsError([0])).toMatch(/2~50단계/);
    expect(thresholdsError([5, 10])).toMatch(/첫 값/);
    expect(thresholdsError([0, 10, 10])).toMatch(/커져야/);
    expect(thresholdsError([0, 1.5])).toMatch(/정수/);
    expect(thresholdsError("0,10")).toMatch(/목록/);
    expect(thresholdsError(Array.from({ length: 51 }, (_, i) => i))).toMatch(/2~50단계/);
    expect(parseThresholds(null)).toEqual(DEFAULT_LEVEL_THRESHOLDS);
    expect(parseThresholds([0, 5, 9])).toEqual([0, 5, 9]);
  });

  it("관리자 입력 문자열", () => {
    expect(parseThresholdsInput("0, 30,80  160")).toEqual([0, 30, 80, 160]);
    expect(parseThresholdsInput("0, 삼십")).toBeNull();
    expect(parseThresholdsInput("0, -1")).toBeNull();
    expect(parseThresholdsInput("  ")).toBeNull();
  });
});
