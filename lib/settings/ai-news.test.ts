import { describe, expect, it } from "vitest";

import {
  categoryChipClass,
  DEFAULT_AI_NEWS_CATEGORIES,
  parseCategories,
  parseCategoriesInput,
} from "./ai-news";

describe("parseCategories", () => {
  it("올바른 배열은 그대로(앞뒤 공백 제거)", () => {
    expect(parseCategories([" 생성형 AI ", "AI 윤리"])).toEqual(["생성형 AI", "AI 윤리"]);
  });

  it("없거나 형식이 틀리면 기본 목록", () => {
    const fallback = [...DEFAULT_AI_NEWS_CATEGORIES];
    expect(parseCategories(null)).toEqual(fallback);
    expect(parseCategories([])).toEqual(fallback);
    expect(parseCategories(["a", 1])).toEqual(fallback);
    expect(parseCategories(["a", "a"])).toEqual(fallback);
    expect(parseCategories(["가".repeat(21)])).toEqual(fallback);
  });
});

describe("parseCategoriesInput", () => {
  it("줄바꿈·쉼표로 나누고 빈 줄·중복을 뺀다", () => {
    expect(parseCategoriesInput("생성형 AI\n\nAI 도구, AI 윤리\nAI 도구")).toEqual({
      ok: true,
      categories: ["생성형 AI", "AI 도구", "AI 윤리"],
    });
  });

  it("비었거나 너무 많거나 길면 오류", () => {
    expect(parseCategoriesInput("  \n ").ok).toBe(false);
    expect(parseCategoriesInput(Array.from({ length: 21 }, (_, i) => `c${i}`).join("\n")).ok).toBe(
      false,
    );
    const long = parseCategoriesInput("가".repeat(21));
    expect(long.ok).toBe(false);
  });
});

describe("categoryChipClass", () => {
  it("같은 이름은 늘 같은 색", () => {
    expect(categoryChipClass("AI 윤리")).toBe(categoryChipClass("AI 윤리"));
    expect(categoryChipClass(null)).toMatch(/^bg-/);
  });
});
