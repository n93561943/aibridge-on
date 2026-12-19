import { describe, expect, it } from "vitest";

import { popularityOf, rankPopular } from "./popular";

const p = (
  id: string,
  score: number,
  commentCount: number,
  createdAt = "2026-12-01T00:00:00Z",
) => ({
  id,
  score,
  commentCount,
  createdAt,
});

describe("rankPopular", () => {
  it("추천 점수 + 댓글 수로 정렬하고, 같으면 최신 글이 위(d가 b보다 위)", () => {
    const ranked = rankPopular(
      [p("a", 1, 0), p("b", 0, 3), p("c", 2, 2), p("d", 3, 0, "2026-12-02T00:00:00Z")],
      [],
      3,
    );
    expect(ranked.map((r) => r.id)).toEqual(["c", "d", "b"]);
    expect(popularityOf(ranked[0])).toBe(4);
  });

  it("최근 글이 모자라면 전체 기간 글로 채우고 중복은 뺀다", () => {
    const ranked = rankPopular([p("a", 0, 0)], [p("a", 0, 0), p("x", 9, 9), p("y", 1, 0)], 3);
    expect(ranked.map((r) => r.id)).toEqual(["a", "x", "y"]);
  });

  it("글이 없으면 빈 목록", () => {
    expect(rankPopular([], [], 5)).toEqual([]);
  });
});
