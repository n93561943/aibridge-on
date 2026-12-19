// AI소식(블로그형 게시판, F-18) 카테고리 목록. 순수 함수만 둔다(서버 조회는 lib/board/blog.ts).

export const AI_NEWS_CATEGORIES_SETTING_KEY = "ai_news_categories";

/** 설정이 없거나 형식이 틀렸을 때 쓰는 기본 목록. 마이그레이션(p11_ai_news_blog)의 기본값과 같다. */
export const DEFAULT_AI_NEWS_CATEGORIES = [
  "생성형 AI",
  "AI 도구",
  "AI 윤리",
  "연구·정책",
  "진로·직업",
] as const;

/** DB check(is_short_text_array(value, 20, 20))와 같게 유지한다. */
export const CATEGORY_MAX_ITEMS = 20;
export const CATEGORY_MAX_LENGTH = 20;

/** DB 값 → 카테고리 배열. 형식이 틀리면 기본 목록. */
export function parseCategories(value: unknown): string[] {
  if (!Array.isArray(value) || value.length === 0 || value.length > CATEGORY_MAX_ITEMS) {
    return [...DEFAULT_AI_NEWS_CATEGORIES];
  }
  const items = value.map((v) => (typeof v === "string" ? v.trim() : ""));
  if (
    items.some((v) => !v || v.length > CATEGORY_MAX_LENGTH) ||
    new Set(items).size !== items.length
  ) {
    return [...DEFAULT_AI_NEWS_CATEGORIES];
  }
  return items;
}

/**
 * 관리자 입력(한 줄에 하나, 쉼표도 허용) → 카테고리 배열 또는 오류 문구.
 * 빈 줄은 무시하고, 같은 이름은 한 번만 남긴다.
 */
export function parseCategoriesInput(
  text: string,
): { ok: true; categories: string[] } | { ok: false; message: string } {
  const items = text
    .split(/[\n,]/)
    .map((v) => v.trim())
    .filter(Boolean);
  const unique = [...new Set(items)];
  if (unique.length === 0) return { ok: false, message: "카테고리를 하나 이상 넣어 주세요." };
  if (unique.length > CATEGORY_MAX_ITEMS) {
    return { ok: false, message: `카테고리는 ${CATEGORY_MAX_ITEMS}개까지 정할 수 있습니다.` };
  }
  const long = unique.find((v) => v.length > CATEGORY_MAX_LENGTH);
  if (long) {
    return {
      ok: false,
      message: `카테고리 이름은 ${CATEGORY_MAX_LENGTH}자 이하여야 합니다: ${long.slice(0, 30)}`,
    };
  }
  return { ok: true, categories: unique };
}

/** 카테고리 칩 색(이름마다 고정). 대비 4.5:1 이상인 조합만 쓴다. */
const CHIP_TONES = [
  "bg-blue-50 text-blue-700",
  "bg-emerald-50 text-emerald-800",
  "bg-violet-50 text-violet-700",
  "bg-amber-50 text-amber-800",
  "bg-rose-50 text-rose-700",
  "bg-cyan-50 text-cyan-800",
] as const;

/** 썸네일이 없을 때 쓰는 배경(칩과 같은 색 계열) */
const PLACEHOLDER_TONES = [
  "from-blue-100 to-blue-50",
  "from-emerald-100 to-emerald-50",
  "from-violet-100 to-violet-50",
  "from-amber-100 to-amber-50",
  "from-rose-100 to-rose-50",
  "from-cyan-100 to-cyan-50",
] as const;

function toneIndex(category: string | null | undefined): number {
  if (!category) return 0;
  let hash = 0;
  for (const ch of category) hash = (hash * 31 + ch.codePointAt(0)!) >>> 0;
  return hash % CHIP_TONES.length;
}

export function categoryChipClass(category: string | null | undefined): string {
  return CHIP_TONES[toneIndex(category)];
}

export function categoryPlaceholderClass(category: string | null | undefined): string {
  return PLACEHOLDER_TONES[toneIndex(category)];
}
