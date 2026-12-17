import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
} from "./helpers/supabase";

// 코드 제출·결과 화면(F-13, SPEC 12.5 J3).
// 채점 결과까지 보려면 워커를 띄우고 JUDGE_WORKER_E2E=1을 준다. 없으면 "채점 대기"까지만 확인한다.
const workerRunning = process.env.JUDGE_WORKER_E2E === "1";
const AC_CODE = "a,b=map(int,input().split());print(a+b)";

test.describe("온라인 저지 제출", () => {
  test.skip(!hasSupabase, "Supabase 환경변수가 필요합니다");
  test.setTimeout(90_000);

  const tag = `e2e-${randomSuffix()}`;
  let problemId: number;
  const users: string[] = [];

  async function login(page: Page, baseURL: string, overrides: Record<string, unknown> = {}) {
    const user = await createMember(overrides);
    users.push(user.id);
    await loginAs(page.context(), user.email, baseURL);
    return user;
  }

  async function axe(page: Page) {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  }

  /** 코드를 넣는다. 데스크톱은 CodeMirror에 직접 입력, 모바일(터치)은 일반 입력창 */
  async function typeCode(page: Page, code: string, isMobile: boolean) {
    if (isMobile) {
      await page.getByRole("textbox", { name: "소스 코드 (Python 3)" }).fill(code);
    } else {
      const editor = page.locator(".cm-content");
      await editor.click();
      await page.keyboard.type(code);
    }
  }

  test.beforeAll(async () => {
    if (!hasSupabase) return;
    const db = adminClient();
    const { data, error } = await db
      .from("judge_problems")
      .insert({ title: `${tag} 제출`, description: "두 수를 더하세요.", is_public: true })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    problemId = data.id;
    const cases = await db.from("judge_test_cases").insert([
      {
        problem_id: problemId,
        input: "1 2\n",
        expected_output: "3\n",
        is_sample: true,
        sort_order: 0,
      },
      {
        problem_id: problemId,
        input: "5 4\n",
        expected_output: "9\n",
        is_sample: false,
        sort_order: 1,
      },
    ]);
    if (cases.error) throw new Error(cases.error.message);
  });

  test.afterAll(async () => {
    if (problemId) await adminClient().from("judge_problems").delete().eq("id", problemId);
    for (const id of users) await deleteTestUser(id);
  });

  test("비회원에게는 로그인 안내만 보인다", async ({ page }) => {
    await page.goto(`/judge/problems/${problemId}`);
    const section = page.getByRole("region", { name: "코드 제출" });
    await expect(section.getByRole("link", { name: "로그인" })).toHaveAttribute(
      "href",
      `/login?next=${encodeURIComponent(`/judge/problems/${problemId}`)}`,
    );
    await expect(page.getByRole("button", { name: "제출" })).toHaveCount(0);
  });

  test("보호자 동의 대기 회원(만 14세 미만)에게는 제출 폼이 없다", async ({ page, baseURL }) => {
    await login(page, baseURL!, {
      is_under_14: true,
      guardian_email: "guardian@example.com",
      status: "pending_guardian",
    });
    await page.goto(`/judge/problems/${problemId}`);
    await expect(page.getByText("보호자 동의를 기다리거나 이용이 정지된 계정은")).toBeVisible();
    await expect(page.getByRole("button", { name: "제출" })).toHaveCount(0);
  });

  test("회원: 제출하면 결과 화면으로 가고, 10초 안에 다시 제출할 수 없다", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    const me = await login(page, baseURL!);
    await page.goto(`/judge/problems/${problemId}`);
    await axe(page);

    // 빈 코드는 화면에서 막는다
    await page.getByRole("button", { name: "제출" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "코드를 입력해 주세요." }),
    ).toBeVisible();

    await typeCode(page, AC_CODE, isMobile);
    await page.getByRole("button", { name: "제출" }).click();
    await expect(page).toHaveURL(/\/judge\/submissions\/[0-9a-f-]{36}$/);
    const submissionUrl = page.url();

    await expect(page.getByRole("heading", { name: "제출 결과" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "소스 코드" })).toBeVisible();
    await expect(page.locator("pre").filter({ hasText: AC_CODE })).toBeVisible();
    if (workerRunning) {
      // 채점 대기 → 채점 중 → 결과가 새로고침 없이 바뀐다
      await expect(page.getByText("맞았습니다")).toBeVisible({ timeout: 60_000 });
    } else {
      await expect(page.getByText(/채점 대기|채점 중|맞았습니다/)).toBeVisible();
    }
    await axe(page);

    // 10초 제한
    await page.goto(`/judge/problems/${problemId}`);
    await typeCode(page, "print(3)", isMobile);
    await page.getByRole("button", { name: "제출" }).click();
    await expect(page.getByText("제출은 10초에 1번만 할 수 있습니다.")).toBeVisible();

    // 제출 현황(내 제출)에 나온다. 소스 코드는 목록에 없다.
    await page.goto(`/judge/submissions?problem=${problemId}&mine=1`);
    const table = page.getByRole("table", { name: "제출 목록(최신순)" });
    await expect(table.getByRole("row")).toHaveCount(2);
    const { data: profile } = await adminClient()
      .from("profiles")
      .select("nickname")
      .eq("id", me.id)
      .single();
    await expect(table.getByText(profile!.nickname)).toBeVisible();
    await expect(page.getByText(AC_CODE)).toHaveCount(0);
    await axe(page);

    // 다른 회원은 결과만 보고 소스 코드는 못 본다
    await page.context().clearCookies();
    await login(page, baseURL!);
    await page.goto(submissionUrl);
    await expect(page.getByRole("heading", { name: "제출 결과" })).toBeVisible();
    await expect(page.getByText("소스 코드는 제출한 사람만 볼 수 있습니다.")).toBeVisible();
    await expect(page.getByText(AC_CODE)).toHaveCount(0);

    // 폴링 API도 소스 코드를 주지 않는다
    const api = await page.request.get(`/api/judge/submissions/${submissionUrl.split("/").pop()}`);
    expect(api.ok()).toBe(true);
    const body = await api.json();
    expect(body).not.toHaveProperty("sourceCode");
    expect(body.errorMessage).toBeNull();
  });

  test("없는 제출·잘못된 id는 404", async ({ page, request }) => {
    for (const path of [
      "/judge/submissions/00000000-0000-4000-8000-000000000000",
      "/judge/submissions/abc",
    ]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
    }
    const api = await request.get("/api/judge/submissions/abc");
    expect(api.status()).toBe(404);
  });
});
