import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
  userClient,
} from "./helpers/supabase";

// J5 레벨·경험치·랭킹: 첫 정답만 경험치, 쓰기 거부(RLS), 공개 뷰 범위, 화면 표시
test.describe("온라인 저지 레벨·랭킹", () => {
  // 앞 테스트에서 쌓은 경험치를 뒤 테스트가 확인하므로 순서대로 실행한다.
  test.describe.configure({ mode: "serial" });
  test.skip(({ isMobile }) => isMobile || !hasSupabase, "데스크톱 + Supabase 환경에서만");

  const tag = `e2e-${randomSuffix()}`;
  let solver: { id: string; email: string };
  let other: { id: string; email: string };
  let pending: { id: string; email: string };
  let easyId: number;
  let hardId: number;
  let solverNickname: string;

  /** 워커 대신 서비스 역할로 제출을 만들고 결과를 바꾼다(트리거 동작만 검사). */
  async function submitAndJudge(userId: string, problemId: number, status: string) {
    const db = adminClient();
    const { data, error } = await db
      .from("judge_submissions")
      .insert({ user_id: userId, problem_id: problemId, source_code: "print(1)" })
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    const upd = await db
      .from("judge_submissions")
      .update({ status, judged_at: new Date().toISOString() })
      .eq("id", data.id);
    if (upd.error) throw new Error(upd.error.message);
    return data.id as string;
  }

  async function expectNoAxeViolations(page: Page) {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  }

  async function stats(userId: string) {
    const { data } = await adminClient()
      .from("judge_user_stats")
      .select("xp, solved_count, submit_count")
      .eq("user_id", userId)
      .maybeSingle();
    return data;
  }

  test.beforeAll(async ({}, testInfo) => {
    if (testInfo.project.name === "mobile" || !hasSupabase) return;
    solver = await createMember();
    other = await createMember();
    pending = await createMember({
      is_under_14: true,
      guardian_email: "guardian@example.com",
      status: "pending_guardian",
    });
    const db = adminClient();
    const { data: profile } = await db
      .from("profiles")
      .select("nickname")
      .eq("id", solver.id)
      .single();
    solverNickname = profile!.nickname!;
    const { data, error } = await db
      .from("judge_problems")
      .insert([
        { title: `${tag} 입문`, description: "x", difficulty: 1 },
        { title: `${tag} 도전`, description: "x", difficulty: 5 },
      ])
      .select("id, difficulty");
    if (error) throw new Error(error.message);
    easyId = data.find((p) => p.difficulty === 1)!.id;
    hardId = data.find((p) => p.difficulty === 5)!.id;
  });

  test.afterAll(async () => {
    for (const u of [solver, other, pending]) if (u) await deleteTestUser(u.id);
    if (easyId) await adminClient().from("judge_problems").delete().in("id", [easyId, hardId]);
  });

  test("첫 정답만 경험치를 주고, 다시 맞혀도 늘지 않는다", async () => {
    await submitAndJudge(solver.id, easyId, "WRONG_ANSWER");
    expect(await stats(solver.id)).toMatchObject({ xp: 0, solved_count: 0, submit_count: 1 });

    await submitAndJudge(solver.id, easyId, "ACCEPTED");
    expect(await stats(solver.id)).toMatchObject({ xp: 10, solved_count: 1, submit_count: 2 });

    // 같은 문제를 다시 맞힘 → 경험치·해결 수 그대로, 제출 수만 늘어남
    await submitAndJudge(solver.id, easyId, "ACCEPTED");
    expect(await stats(solver.id)).toMatchObject({ xp: 10, solved_count: 1, submit_count: 3 });

    await submitAndJudge(solver.id, hardId, "ACCEPTED");
    expect(await stats(solver.id)).toMatchObject({ xp: 110, solved_count: 2, submit_count: 4 });

    const { data: solves } = await adminClient()
      .from("judge_solves")
      .select("problem_id, xp_awarded")
      .eq("user_id", solver.id)
      .order("problem_id");
    expect(solves).toEqual([
      { problem_id: easyId, xp_awarded: 10 },
      { problem_id: hardId, xp_awarded: 100 },
    ]);
  });

  test("회원은 경험치·해결 기록을 직접 바꿀 수 없고, 남의 기록은 읽지 못한다", async () => {
    const client = await userClient(other.email);
    const ins = await client.from("judge_user_stats").insert({ user_id: other.id, xp: 99999 });
    expect(ins.error).not.toBeNull();
    const upd = await client
      .from("judge_user_stats")
      .update({ xp: 99999 })
      .eq("user_id", solver.id);
    expect(upd.error).not.toBeNull();
    const solve = await client
      .from("judge_solves")
      .insert({ user_id: other.id, problem_id: hardId, xp_awarded: 100 });
    expect(solve.error).not.toBeNull();

    const { data: theirs } = await client
      .from("judge_user_stats")
      .select("xp")
      .eq("user_id", solver.id);
    expect(theirs).toEqual([]);
    const { data: theirSolves } = await client
      .from("judge_solves")
      .select("problem_id")
      .eq("user_id", solver.id);
    expect(theirSolves).toEqual([]);
    expect((await stats(solver.id))?.xp).toBe(110);
  });

  test("랭킹 공개 뷰: 닉네임·숫자만, 보호자 동의 대기 회원은 빠진다", async () => {
    // 보호자 동의 대기 회원 기록(트리거는 상태와 상관없이 쌓지만 랭킹에는 안 보임)
    await submitAndJudge(pending.id, easyId, "ACCEPTED");

    const anon = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );
    const { data, error } = await anon.from("judge_ranking").select("*").limit(1000);
    expect(error).toBeNull();
    const mine = data!.find((r) => r.nickname === solverNickname);
    expect(mine).toMatchObject({ xp: 110, solved_count: 2, is_mine: false });
    // 아이디·이메일 등은 열 자체가 없다
    expect(Object.keys(mine!).sort()).toEqual(
      ["is_mine", "last_solved_at", "nickname", "rank", "solved_count", "xp"].sort(),
    );
    const { data: pendingProfile } = await adminClient()
      .from("profiles")
      .select("nickname")
      .eq("id", pending.id)
      .single();
    expect(data!.some((r) => r.nickname === pendingProfile!.nickname)).toBe(false);

    // 제출했지만 아직 못 푼 회원도 0 XP로 랭킹에 들어간다(SPEC F-15: 제출 0건만 제외)
    await submitAndJudge(other.id, easyId, "WRONG_ANSWER");
    const { data: otherProfile } = await adminClient()
      .from("profiles")
      .select("nickname")
      .eq("id", other.id)
      .single();
    const { data: after } = await anon
      .from("judge_ranking")
      .select("nickname, xp, solved_count")
      .eq("nickname", otherProfile!.nickname!);
    expect(after).toEqual([{ nickname: otherProfile!.nickname, xp: 0, solved_count: 0 }]);

    // 본인 세션이면 is_mine
    const client = await userClient(solver.email);
    const { data: me } = await client
      .from("judge_ranking")
      .select("rank, is_mine")
      .eq("is_mine", true);
    expect(me).toHaveLength(1);

    const { data: problemStats } = await anon
      .from("judge_problem_stats")
      .select("problem_id, solver_count")
      .eq("problem_id", easyId)
      .single();
    // 정답자 수는 해결 기록 기준(대기 회원 포함 2명)
    expect(problemStats?.solver_count).toBe(2);
  });

  test("화면: 저지 홈 레벨 카드, 랭킹 '나', 문제 목록 해결 표시, 헤더 레벨", async ({
    page,
    baseURL,
  }) => {
    await loginAs(page.context(), solver.email, baseURL!);

    await page.goto("/judge");
    await expect(page.getByRole("heading", { name: "내 레벨" })).toBeVisible();
    await expect(page.getByText("110 XP", { exact: true })).toBeVisible();
    // 기본 기준표 [0,30,80,160,…] → 110 XP는 Lv.3, 다음 레벨까지 50
    await expect(page.getByText("다음 레벨(Lv.4)까지 50 XP")).toBeVisible();
    await expectNoAxeViolations(page);

    await page.goto("/judge/ranking");
    const row = page.getByRole("row").filter({ hasText: solverNickname });
    await expect(row).toContainText("나");
    await expect(row).toContainText("110");
    await expectNoAxeViolations(page);

    await page.goto("/judge/problems");
    const item = page.getByRole("link", { name: new RegExp(`${tag} 입문`) });
    await expect(item).toContainText("해결함");
    await expectNoAxeViolations(page);

    await page.getByRole("button", { name: /내 계정/ }).click();
    await expect(page.getByRole("menuitem", { name: /온라인 저지 Lv\.3 · 110 XP/ })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/me");
    await expect(page.getByText("문제를 처음 맞힐 때마다 난이도에 따라")).toBeVisible();
    await expect(page.getByText("해결2문제")).toBeVisible();
    await expectNoAxeViolations(page);
  });

  test("관리자 설정: 잘못된 레벨 기준표는 거부된다", async ({ page, baseURL }) => {
    const admin = await createMember({ role: "admin" });
    try {
      await loginAs(page.context(), admin.email, baseURL!);
      await page.goto("/admin/settings");
      const input = page.getByLabel("레벨 기준표(누적 경험치)");
      await expect(input).toHaveValue("0, 30, 80, 160, 300, 500, 800, 1200, 1800, 2600");
      await input.fill("0, 50, 40");
      await page.getByRole("button", { name: "저장" }).click();
      await expect(page.getByText("경험치는 레벨이 오를수록 커져야 합니다.")).toBeVisible();
      // 저장되지 않았다
      const { data } = await adminClient()
        .from("site_settings")
        .select("value")
        .eq("key", "judge_level_thresholds")
        .single();
      expect(data?.value).toEqual([0, 30, 80, 160, 300, 500, 800, 1200, 1800, 2600]);
    } finally {
      await deleteTestUser(admin.id);
    }
  });
});
