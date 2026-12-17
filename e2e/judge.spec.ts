import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import { adminClient, hasSupabase, randomSuffix } from "./helpers/supabase";

// 온라인 저지 문제 열람(F-12): 비회원도 공개 문제를 보고, 예제만 보인다.
test.describe("온라인 저지 문제 열람", () => {
  test.skip(!hasSupabase, "Supabase 환경에서만");

  const title = `e2e 문제 ${randomSuffix()}`;
  let problemId: number;

  test.beforeAll(async () => {
    if (!hasSupabase) return;
    const db = adminClient();
    const { data, error } = await db
      .from("judge_problems")
      .insert({
        title,
        description: "두 수를 **더하세요**.\n\n<script>alert(1)</script>",
        input_format: "두 정수",
        output_format: "합",
        difficulty: 2,
        time_limit_ms: 2000,
      })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    problemId = data.id;
    await db.from("judge_test_cases").insert([
      { problem_id: problemId, input: "10 20\n", expected_output: "30\n", is_sample: true },
      { problem_id: problemId, input: "777 1\n", expected_output: "778\n", is_sample: false },
    ]);
  });

  test.afterAll(async () => {
    if (problemId) await adminClient().from("judge_problems").delete().eq("id", problemId);
  });

  test("헤더 메뉴로 들어가 문제 목록과 상세를 본다", async ({ page, isMobile }) => {
    await page.goto("/");
    if (isMobile) {
      await page.getByRole("button", { name: "메뉴 열기" }).click();
      await page.getByRole("dialog").getByRole("link", { name: "온라인 저지" }).click();
    } else {
      await page.getByRole("button", { name: "AI 코딩" }).click();
      await page.getByRole("menuitem", { name: "온라인 저지" }).click();
    }
    await expect(page).toHaveURL(/\/judge$/);
    await expect(page.getByRole("heading", { level: 1, name: "온라인 저지" })).toBeVisible();

    await page.getByRole("link", { name: "전체 문제 보기" }).click();
    await page.getByRole("link", { name: new RegExp(title) }).click();
    await expect(page).toHaveURL(new RegExp(`/judge/problems/${problemId}$`));

    await expect(page.getByRole("heading", { level: 1 })).toContainText(title);
    await expect(page.getByText("2초")).toBeVisible();
    await expect(page.getByText("더하세요")).toHaveJSProperty("tagName", "STRONG");
    await expect(page.locator("article script")).toHaveCount(0);
    await expect(page.getByText("10 20")).toBeVisible();
    // 히든 테스트케이스는 화면 어디에도 없다
    await expect(page.getByText("777 1")).toHaveCount(0);
    expect(await page.content()).not.toContain("777 1");
  });

  test("없는 문제·잘못된 번호는 404", async ({ page }) => {
    for (const path of ["/judge/problems/999999999", "/judge/problems/abc"]) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(404);
    }
  });

  test("저지 화면에 접근성 위반이 없다(WCAG A·AA)", async ({ page }) => {
    for (const path of ["/judge", "/judge/problems", `/judge/problems/${problemId}`]) {
      await page.goto(path);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze();
      expect(results.violations, `${path}\n${JSON.stringify(results.violations, null, 2)}`).toEqual(
        [],
      );
    }
  });
});
