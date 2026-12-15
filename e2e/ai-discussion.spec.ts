import { type BrowserContext, expect, test } from "@playwright/test";

import { createMenuViaAdmin, deleteMenuViaAdmin } from "./helpers/menus";
import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
} from "./helpers/supabase";

const t = (s: string) => [{ type: "text", text: s, styles: {} }];
const TEACHER = {
  role: "teacher",
  teacher_status: "approved",
  teacher_school: "테스트학교",
  teacher_position: "교사",
  teacher_subject: "정보",
};
const aiBlock = (id: string, keywords = "") => ({
  id,
  type: "aiDiscussion",
  props: { keywords, level: "중등", count: 3, format: "찬반" },
  children: [],
});

/*
 * F-09 AI 토론 주제 화면·API(P7-3). Claude 대신 가짜 응답을 쓴다:
 *   AI_FAKE_RESPONSES=1 npx playwright test e2e/ai-discussion.spec.ts
 * (서버도 같은 환경변수로 떠야 한다. 이미 떠 있는 서버를 재사용하면 PORT를 바꿔 새로 띄운다.)
 * AI 설정(site_settings)을 잠시 켜므로 한 워커에서 차례로 돌고, 끝나면 원래 값으로 되돌린다.
 */
test.describe.serial("AI 토론 주제(F-09)", () => {
  test.skip(({ isMobile }) => isMobile || !hasSupabase, "데스크톱 + Supabase 환경에서만");
  test.skip(process.env.AI_FAKE_RESPONSES !== "1", "AI_FAKE_RESPONSES=1일 때만(가짜 AI 응답)");

  const slug = `e2e-${randomSuffix()}`;
  const title = `토론${slug.slice(-4)}`;
  let menuId: string;
  const postIds: string[] = [];
  const users: string[] = [];
  let saved: { key: string; value: unknown } | null = null;
  let teacher: { id: string; email: string };
  let student: { id: string; email: string };
  let admin: { id: string; email: string };
  const lessonPath = () => `/${slug}/lesson`;

  test.beforeAll(async ({ browser, baseURL }) => {
    const db = adminClient();
    menuId = await createMenuViaAdmin(browser, baseURL!, { slug, title });
    const { data, error } = await db
      .from("posts")
      .insert([
        {
          menu_id: menuId,
          title: "AI 윤리",
          slug: "lesson",
          lesson_no: 1,
          sort_order: 1,
          status: "published",
          content: [
            {
              id: "p",
              type: "paragraph",
              props: {},
              content: t("딥페이크와 저작권"),
              children: [],
            },
            aiBlock("ai-main"),
          ],
          content_text: "딥페이크와 저작권",
        },
        {
          menu_id: menuId,
          title: "빈 차시",
          slug: "empty",
          lesson_no: 2,
          sort_order: 2,
          status: "published",
          content: [aiBlock("ai-empty")],
          content_text: "",
        },
      ])
      .select("id");
    if (error) throw new Error(error.message);
    postIds.push(...data.map((p) => p.id));

    teacher = await createMember(TEACHER);
    student = await createMember();
    admin = await createMember({ role: "admin" });
    users.push(teacher.id, student.id, admin.id);

    saved = (
      await db.from("site_settings").select("key, value").eq("key", "ai_enabled").maybeSingle()
    ).data;
    await db.from("site_settings").upsert({ key: "ai_enabled", value: true });
  });

  test.afterAll(async ({ browser, baseURL }) => {
    const db = adminClient();
    // 가짜 응답도 비용(약 11원)이 기록되므로 월 예산에 남지 않게 지운다.
    if (postIds.length) await db.from("ai_generations").delete().in("post_id", postIds);
    await db.from("site_settings").upsert({ key: "ai_enabled", value: saved?.value ?? false });
    if (menuId) await deleteMenuViaAdmin(browser, baseURL!, { id: menuId, title });
    for (const id of users) await deleteTestUser(id);
  });

  async function signedIn(context: BrowserContext, email: string, baseURL: string) {
    await loginAs(context, email, baseURL);
    return context;
  }

  test("학생·비회원은 API를 직접 불러도 403, 다른 사이트에서 온 요청도 403", async ({
    browser,
    baseURL,
    playwright,
  }) => {
    const body = { postId: postIds[0], blockId: "ai-main" };
    const anon = await playwright.request.newContext({ baseURL });
    const anonRes = await anon.post("/api/ai/discussion", {
      data: body,
      headers: { origin: baseURL! },
    });
    expect(anonRes.status()).toBe(403);
    await anon.dispose();

    const studentContext = await signedIn(
      await browser.newContext({ baseURL }),
      student.email,
      baseURL!,
    );
    const res = await studentContext.request.post("/api/ai/discussion", {
      data: body,
      headers: { origin: baseURL! },
    });
    expect(res.status()).toBe(403);
    expect((await res.json()).message).toContain("승인된 교사와 관리자만");
    await studentContext.close();

    const teacherContext = await signedIn(
      await browser.newContext({ baseURL }),
      teacher.email,
      baseURL!,
    );
    const crossSite = await teacherContext.request.post("/api/ai/discussion", {
      data: body,
      headers: { origin: "https://evil.example" },
    });
    expect(crossSite.status()).toBe(403);
    await teacherContext.close();
  });

  test("본문·키워드가 모두 없으면 버튼이 비활성화된다", async ({ browser, baseURL }) => {
    const context = await signedIn(await browser.newContext({ baseURL }), teacher.email, baseURL!);
    const page = await context.newPage();
    await page.goto(`/${slug}/empty`);
    await expect(page.getByRole("button", { name: "토론 주제 만들기" })).toBeDisabled();
    await expect(page.getByText("차시 본문이나 키워드가 있어야 생성할 수 있습니다.")).toBeVisible();
    await context.close();
  });

  test("교사: 생성 → 카드 → 새로고침해도 유지 → 보관함 저장, 학생에게는 안 보인다", async ({
    browser,
    baseURL,
  }) => {
    const context = await signedIn(await browser.newContext({ baseURL }), teacher.email, baseURL!);
    const page = await context.newPage();
    await page.goto(lessonPath());
    const region = page.getByRole("region", { name: "AI 토론 주제" });
    await region.getByLabel("추가 요청 (선택)").fill("게임 사례로");
    await region.getByRole("button", { name: "토론 주제 만들기" }).click();
    await expect(region.getByText("가짜 토론 주제 3")).toBeVisible({ timeout: 30_000 });
    await expect(region.getByRole("button", { name: "대표 주제로 공개" })).toHaveCount(0);

    // 같은 요청 다시: 10분 안이라 재사용 안내
    await region.getByRole("button", { name: "다시 만들기" }).click();
    await expect(region.getByText(/10분 안에 같은 요청이 있어/)).toBeVisible({ timeout: 30_000 });

    await page.reload();
    await expect(region.getByText("가짜 토론 주제 1")).toBeVisible();
    // 모바일(390px)에서도 결과·버튼이 가로로 넘치지 않는다
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      390,
    );
    await page.setViewportSize({ width: 1280, height: 720 });
    await region.getByRole("button", { name: "내 보관함에 저장" }).click();
    await expect(region.getByRole("button", { name: "보관함에서 빼기" })).toBeVisible();
    const { data } = await adminClient()
      .from("ai_generations")
      .select("is_saved, status")
      .eq("user_id", teacher.id);
    expect(data).toEqual([{ is_saved: true, status: "success" }]);
    await context.close();

    // 대표 공개 전에는 학생에게 블록이 보이지 않는다
    const studentContext = await signedIn(
      await browser.newContext({ baseURL }),
      student.email,
      baseURL!,
    );
    const studentPage = await studentContext.newPage();
    await studentPage.goto(lessonPath());
    await expect(studentPage.getByText("딥페이크와 저작권")).toBeVisible();
    await expect(studentPage.getByRole("region", { name: "AI 토론 주제" })).toHaveCount(0);
    await studentContext.close();
  });

  test("관리자 대표 공개 → 비회원 화면에 표시, 발표 모드", async ({ browser, baseURL }) => {
    const context = await signedIn(await browser.newContext({ baseURL }), admin.email, baseURL!);
    const page = await context.newPage();
    await page.goto(lessonPath());
    const region = page.getByRole("region", { name: "AI 토론 주제" });
    await region.getByRole("button", { name: "토론 주제 만들기" }).click();
    await expect(region.getByText("가짜 토론 주제 1")).toBeVisible({ timeout: 30_000 });
    await region.getByRole("button", { name: "대표 주제로 공개" }).click();
    await expect(region.getByRole("button", { name: "대표 공개 해제" })).toBeVisible();
    await context.close();

    const anon = await browser.newContext({ baseURL });
    const anonPage = await anon.newPage();
    await anonPage.goto(lessonPath());
    const publicRegion = anonPage.getByRole("region", { name: "AI 토론 주제" });
    await expect(publicRegion.getByText("가짜 토론 주제 2")).toBeVisible();
    await expect(publicRegion.getByRole("button", { name: /토론 주제 만들기/ })).toHaveCount(0);

    await publicRegion.getByRole("button", { name: "수업 화면으로 크게 보기" }).click();
    const dialog = anonPage.getByRole("dialog", { name: "토론 주제 발표 화면" });
    await expect(dialog.getByRole("heading", { name: "가짜 토론 주제 1" })).toBeVisible();
    await dialog.getByRole("button", { name: "다음" }).click();
    await expect(dialog.getByRole("heading", { name: "가짜 토론 주제 2" })).toBeVisible();
    await dialog.getByRole("button", { name: "닫기" }).click();
    await expect(dialog).toHaveCount(0);
    await anon.close();
  });
});
