// 블로그형 게시판(F-18) "인기 있는 글" 순위 규칙(순수 함수, 단위 테스트 대상)

export type PopularCandidate = {
  id: string;
  score: number;
  commentCount: number;
  createdAt: string;
};

/** 인기 점수: 추천 점수 + 댓글 수 */
export function popularityOf(post: Pick<PopularCandidate, "score" | "commentCount">): number {
  return post.score + post.commentCount;
}

/**
 * 최근 글(recent)을 인기 점수 순으로 먼저 고르고, 모자라면 전체 기간 글(older)로 채운다.
 * 점수가 같으면 최신 글이 위. 같은 글은 한 번만.
 */
export function rankPopular<T extends PopularCandidate>(
  recent: T[],
  older: T[],
  limit: number,
): T[] {
  const byPopularity = (a: T, b: T) =>
    popularityOf(b) - popularityOf(a) || b.createdAt.localeCompare(a.createdAt);
  const picked = [...recent].sort(byPopularity).slice(0, limit);
  if (picked.length >= limit) return picked;
  const seen = new Set(picked.map((p) => p.id));
  const rest = [...older].filter((p) => !seen.has(p.id)).sort(byPopularity);
  return [...picked, ...rest].slice(0, limit);
}
