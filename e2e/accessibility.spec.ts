import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

/**
 * 접근성 자동 점검(P8, SPEC 8장). Supabase 설정 여부와 상관없이 항상 뜨는 화면만 고른다
 * (회원·메뉴가 없어도 렌더링되는 정적·공개 화면). axe-core의 WCAG 2.0/2.1 A·AA 규칙만 본다.
 */
// 검색어가 있는 검색 화면도 본다(강조 표시 <mark> 대비)
const PAGES = ["/", "/privacy", "/terms", "/search", "/search?q=AI", "/login"];

for (const path of PAGES) {
  test(`${path} 접근성 위반이 없다(WCAG A·AA)`, async ({ page }) => {
    await page.goto(path);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  });
}
