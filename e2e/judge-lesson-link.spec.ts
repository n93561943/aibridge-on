import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
} from "./helpers/supabase";
import { createMenuViaAdmin, deleteMenuViaAdmin } from "./helpers/menus";

/*
 * F-17 차시 문서 연동: "온라인 저지 문제 링크" 블록이 사이트 안 문제로 같은 탭에서 열리고,
 * 문제 제목이 보이며, 로그인 회원에게는 푼 문제에 "해결함"이 붙는다.
 * 문제 주소 설정(online_judge_problem_url)을 잠시 비우고 끝나면 되돌린다.
 */
test.describe.serial("차시 문서의 온라인 저지 링크", () => {
  test.skip(({ isMobile }) => isMobile || !hasSupabase, "데스크톱 + Supabase 환경에서만");

  const slug = `e2e-${randomSuffix()}`;
  const title = `저지${slug.slice(-4)}`;
  let menuId: string;
  let solved: number;
  let unsolved: number;
  let hidden: number;
  let student: { id: string; email: string };
  let savedSetting: unknown = undefined;

  const judgeBlock = (id: string, problemId: number | string, label = "") => ({
    id,
    type: "judgeLink",
    props: { problemId: String(problemId), label },
    children: [],
  });

  test.beforeAll(async ({ browser, baseURL, isMobile }) => {
    // 그룹 skip만으로는 beforeAll이 모바일에서도 돌아 데이터가 생긴다 → 여기서도 건너뛴다
    test.skip(isMobile || !hasSupabase, "데스크톱 + Supabase 환경에서만");
    const db = adminClient();
    const { data: setting } = await db
      .from("site_settings")
      .select("value")
      .eq("key", "online_judge_problem_url")
      .maybeSingle();
    savedSetting = setting?.value;
    await db.from("site_settings").delete().eq("key", "online_judge_problem_url");

    student = await createMember();
    const { data: problems, error } = await db
      .from("judge_problems")
      .insert([
        { title: `${slug} 푼 문제`, description: "x", is_public: true },
        { title: `${slug} 안 푼 문제`, description: "x", is_public: true },
        { title: `${slug} 비공개`, description: "x", is_public: false },
      ])
      .select("id, title");
    if (error) throw new Error(error.message);
    solved = problems.find(
      (p) => p.title.endsWith("푼 문제") && !p.title.endsWith("안 푼 문제"),
    )!.id;
    unsolved = problems.find((p) => p.title.endsWith("안 푼 문제"))!.id;
    hidden = problems.find((p) => p.title.endsWith("비공개"))!.id;

    // 학생이 solved 문제를 맞힌 기록(트리거가 judge_solves를 쓴다)
    const { data: sub } = await db
      .from("judge_submissions")
      .insert({ user_id: student.id, problem_id: solved, source_code: "print(1)" })
      .select("id")
      .single();
    await db.from("judge_submissions").update({ status: "ACCEPTED" }).eq("id", sub!.id);

    menuId = await createMenuViaAdmin(browser, baseURL!, { slug, title });
    const { error: postError } = await db.from("posts").insert({
      menu_id: menuId,
      title: "반복문",
      slug: "lesson",
      lesson_no: 1,
      sort_order: 1,
      status: "published",
      content: [
        judgeBlock("j1", solved),
        judgeBlock("j2", unsolved, "연습 문제 풀기"),
        judgeBlock("j3", hidden),
      ],
      content_text: "",
    });
    if (postError) throw new Error(postError.message);
  });

  test.afterAll(async ({ browser, baseURL }) => {
    const db = adminClient();
    if (savedSetting !== undefined && savedSetting !== null) {
      await db
        .from("site_settings")
        .upsert({ key: "online_judge_problem_url", value: savedSetting });
    }
    // DB 정리를 먼저 한다(관리자 로그인이 횟수 제한에 걸려도 데이터가 남지 않게).
    // 회원을 지우면 제출이 함께 지워져 문제도 지울 수 있다.
    if (student) await deleteTestUser(student.id);
    const ids = [solved, unsolved, hidden].filter(Boolean);
    if (ids.length) await db.from("judge_problems").delete().in("id", ids);
    if (menuId) {
      try {
        // 관리자 화면으로 지워야 헤더 메뉴 캐시도 바로 갱신된다
        await deleteMenuViaAdmin(browser, baseURL!, { id: menuId, title });
      } finally {
        await db.from("posts").delete().eq("menu_id", menuId);
        await db.from("menus").delete().eq("id", menuId);
      }
    }
  });

  test("비회원: 사이트 안 문제로 같은 탭 링크, 공개 문제 제목, 해결 표시 없음", async ({
    page,
  }) => {
    await page.goto(`/${slug}/lesson`);
    const link = page.getByRole("link", { name: `${solved}번 문제 풀기` });
    await expect(link).toHaveAttribute("href", `/judge/problems/${solved}`);
    await expect(link).not.toHaveAttribute("target");
    await expect(page.getByText(`${solved}번 ${slug} 푼 문제`)).toBeVisible();
    await expect(page.getByRole("link", { name: "연습 문제 풀기" })).toHaveAttribute(
      "href",
      `/judge/problems/${unsolved}`,
    );
    // 비공개 문제는 제목을 보여 주지 않는다(링크는 있지만 열면 404)
    await expect(page.getByText(`${slug} 비공개`)).toHaveCount(0);
    await expect(page.getByText("해결함")).toHaveCount(0);
  });

  test("로그인 회원: 푼 문제에만 해결함, 링크를 누르면 문제 화면", async ({ page, baseURL }) => {
    await loginAs(page.context(), student.email, baseURL!);
    await page.goto(`/${slug}/lesson`);
    await expect(page.getByText("해결함")).toHaveCount(1);
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
    // 390px 화면에서 블록이 넘치지 않는지 확인용 스크린샷
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await page.screenshot({ path: test.info().outputPath("lesson-390.png"), fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    const solvedRow = page.getByText(`${solved}번 ${slug} 푼 문제`).locator("..");
    await expect(solvedRow).toContainText("해결함");

    await page.getByRole("link", { name: "연습 문제 풀기" }).click();
    await expect(page).toHaveURL(new RegExp(`/judge/problems/${unsolved}$`));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(`${slug} 안 푼 문제`);
  });
});
