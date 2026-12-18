import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
  userClient,
} from "./helpers/supabase";

/*
 * J6 대회(SPEC F-16): 비공개 대회 접근(RLS·404), 시작 전 문제 숨김, 대회 시간 밖 제출 거부,
 * 진행 중 제출 숨김·종료 후 공개, 삭제 보호, 스코어보드 원자료, 관리자 화면.
 * 데이터는 서비스 역할로 만들고 회원 세션으로 권한을 확인한다(로그인 횟수 제한 때문에 세션은 한 번씩만 만든다).
 */
test.describe("온라인 저지 대회", () => {
  test.skip(({ isMobile }) => isMobile || !hasSupabase, "데스크톱 + Supabase 환경에서만");
  test.describe.configure({ mode: "serial" });

  const tag = `e2e-${randomSuffix()}`;
  const HOUR = 60 * 60 * 1000;
  const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString();

  let student: { id: string; email: string };
  let participant: { id: string; email: string };
  let admin: { id: string; email: string };
  let studentDb: SupabaseClient;
  let participantDb: SupabaseClient;
  let adminDb: SupabaseClient;
  let participantNickname: string;

  let publicProblem: number; // 공개 문제
  let secretProblem: number; // 대회 전용(비공개) 문제
  let otherProblem: number; // 어느 대회에도 없는 공개 문제
  let running: number; // 진행 중 공개 대회 (A: 공개 문제, B: 비공개 문제)
  let privateRunning: number; // 진행 중 비공개 대회 (A: 비공개 문제), 참가자만
  let upcoming: number; // 시작 전 공개 대회
  let ended: number; // 끝난 공개 대회
  let endedSubmission: string;

  function anon() {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );
  }

  async function expectNoAxeViolations(page: Page) {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  }

  test.beforeAll(async ({}, testInfo) => {
    if (testInfo.project.name === "mobile" || !hasSupabase) return;
    [student, participant, admin] = await Promise.all([
      createMember(),
      createMember(),
      createMember({ role: "admin" }),
    ]);
    const db = adminClient();
    participantNickname = (
      await db.from("profiles").select("nickname").eq("id", participant.id).single()
    ).data!.nickname;

    const { data: problems, error } = await db
      .from("judge_problems")
      .insert([
        { title: `${tag} 공개`, description: "공개 문제", is_public: true },
        { title: `${tag} 대회전용`, description: "비밀 본문", is_public: false },
        { title: `${tag} 기타`, description: "x", is_public: true },
      ])
      .select("id, title");
    if (error) throw new Error(error.message);
    const byTitle = (t: string) => problems.find((p) => p.title === `${tag} ${t}`)!.id;
    publicProblem = byTitle("공개");
    secretProblem = byTitle("대회전용");
    otherProblem = byTitle("기타");
    await db.from("judge_test_cases").insert([
      { problem_id: secretProblem, input: "예제", expected_output: "x", is_sample: true },
      { problem_id: secretProblem, input: "히든", expected_output: "x", is_sample: false },
    ]);

    const { data: contests, error: cErr } = await db
      .from("judge_contests")
      .insert([
        { title: `${tag} 진행`, start_at: iso(-HOUR), end_at: iso(HOUR), is_public: true },
        { title: `${tag} 비공개`, start_at: iso(-HOUR), end_at: iso(HOUR), is_public: false },
        { title: `${tag} 예정`, start_at: iso(HOUR), end_at: iso(2 * HOUR), is_public: true },
        { title: `${tag} 종료`, start_at: iso(-3 * HOUR), end_at: iso(-HOUR), is_public: true },
      ])
      .select("id, title");
    if (cErr) throw new Error(cErr.message);
    const contest = (t: string) => contests.find((c) => c.title === `${tag} ${t}`)!.id;
    running = contest("진행");
    privateRunning = contest("비공개");
    upcoming = contest("예정");
    ended = contest("종료");

    const cp = await db.from("judge_contest_problems").insert([
      { contest_id: running, problem_id: publicProblem, label: "A", sort_order: 0 },
      { contest_id: running, problem_id: secretProblem, label: "B", sort_order: 1 },
      { contest_id: privateRunning, problem_id: secretProblem, label: "A", sort_order: 0 },
      { contest_id: upcoming, problem_id: publicProblem, label: "A", sort_order: 0 },
      { contest_id: ended, problem_id: publicProblem, label: "A", sort_order: 0 },
    ]);
    if (cp.error) throw new Error(cp.error.message);
    await db.from("judge_contest_participants").insert({
      contest_id: privateRunning,
      user_id: participant.id,
    });

    // 끝난 대회의 제출(서비스 역할로 대회 시간 안에 넣는다): 종료 후 제출 현황에 공개돼야 한다
    const { data: endedSub } = await db
      .from("judge_submissions")
      .insert({
        user_id: participant.id,
        problem_id: publicProblem,
        contest_id: ended,
        source_code: "print(1)",
        status: "ACCEPTED",
        created_at: iso(-2 * HOUR),
      })
      .select("id")
      .single();
    endedSubmission = endedSub!.id;

    [studentDb, participantDb, adminDb] = await Promise.all([
      userClient(student.email),
      userClient(participant.email),
      userClient(admin.email),
    ]);
  });

  test.afterAll(async () => {
    const db = adminClient();
    for (const u of [student, participant, admin]) if (u) await deleteTestUser(u.id);
    // 회원 삭제로 제출이 지워진 뒤에 대회(→ 대회 문제), 그다음 문제를 지운다
    if (running) {
      await db.from("judge_contests").delete().in("id", [running, privateRunning, upcoming, ended]);
    }
    if (publicProblem) {
      await db
        .from("judge_problems")
        .delete()
        .in("id", [publicProblem, secretProblem, otherProblem]);
    }
  });

  test("비공개 대회는 참가자·관리자만 보고, 대회 전용 문제는 볼 수 있는 대회를 통해서만 보인다", async () => {
    for (const client of [anon(), studentDb]) {
      const { data: contests } = await client
        .from("judge_contests")
        .select("id")
        .in("id", [running, privateRunning]);
      expect(contests?.map((c) => c.id)).toEqual([running]);
      const { data: cps } = await client
        .from("judge_contest_problems")
        .select("label")
        .eq("contest_id", privateRunning);
      expect(cps).toEqual([]);
      const { data: board } = await client.rpc("judge_contest_scoreboard", {
        p_contest_id: privateRunning,
      });
      expect(board).toEqual([]);
    }
    // 진행 중 공개 대회에 들어 있으니 대회 전용 문제의 본문·예제는 보이고, 히든 케이스는 안 보인다
    const { data: cases } = await studentDb
      .from("judge_test_cases")
      .select("input")
      .eq("problem_id", secretProblem);
    expect(cases).toEqual([{ input: "예제" }]);

    for (const client of [participantDb, adminDb]) {
      const { data } = await client.from("judge_contests").select("id").eq("id", privateRunning);
      expect(data).toHaveLength(1);
    }
    const { data: participantCps } = await participantDb
      .from("judge_contest_problems")
      .select("label")
      .eq("contest_id", privateRunning);
    expect(participantCps).toEqual([{ label: "A" }]);
  });

  test("시작 전 대회의 문제 목록은 관리자만 본다", async () => {
    const { data: forStudent } = await studentDb
      .from("judge_contest_problems")
      .select("label")
      .eq("contest_id", upcoming);
    expect(forStudent).toEqual([]);
    const { data: forAdmin } = await adminDb
      .from("judge_contest_problems")
      .select("label")
      .eq("contest_id", upcoming);
    expect(forAdmin).toEqual([{ label: "A" }]);
  });

  test("대회 제출: 시간 밖·대회에 없는 문제·비참가자는 거부, 진행 중 공개 대회·참가자는 허용", async () => {
    const insert = (client: SupabaseClient, contestId: number, problemId: number) =>
      client
        .from("judge_submissions")
        .insert({ problem_id: problemId, contest_id: contestId, source_code: "print(1)" } as never)
        .select("id")
        .single();

    // 거부되는 시도(행이 생기지 않으므로 10초 제한에 걸리지 않는다)
    expect((await insert(studentDb, upcoming, publicProblem)).error).not.toBeNull();
    expect((await insert(studentDb, ended, publicProblem)).error).not.toBeNull();
    expect((await insert(studentDb, running, otherProblem)).error).not.toBeNull();
    expect((await insert(studentDb, privateRunning, secretProblem)).error).not.toBeNull();
    // 대회 전용 문제를 대회 밖(contest_id 없이)으로 내는 것도 거부
    const outside = await studentDb
      .from("judge_submissions")
      .insert({ problem_id: secretProblem, source_code: "print(1)" } as never);
    expect(outside.error).not.toBeNull();

    const ok1 = await insert(studentDb, running, secretProblem);
    expect(ok1.error).toBeNull();
    const ok2 = await insert(participantDb, privateRunning, secretProblem);
    expect(ok2.error).toBeNull();

    const { count } = await adminClient()
      .from("judge_submissions")
      .select("id", { count: "exact", head: true })
      .eq("user_id", student.id);
    expect(count).toBe(1);
  });

  test("제출 현황: 진행 중 대회 제출은 본인만 보고, 끝난 공개 대회 제출은 누구나 본다", async () => {
    const { data: mine } = await studentDb
      .from("judge_submissions_public")
      .select("contest_id")
      .eq("contest_id", running);
    expect(mine).toHaveLength(1);
    for (const client of [anon(), participantDb]) {
      const { data } = await client
        .from("judge_submissions_public")
        .select("id")
        .in("contest_id", [running, privateRunning])
        .neq("nickname", participantNickname);
      expect(data).toEqual([]);
    }
    const { data: endedRows } = await anon()
      .from("judge_submissions_public")
      .select("id, contest_id")
      .eq("id", endedSubmission);
    expect(endedRows).toEqual([{ id: endedSubmission, contest_id: ended }]);
  });

  test("스코어보드 원자료에는 회원 id·소스가 없고, 진행 중 공개 대회는 누구나 본다", async () => {
    const { data, error } = await anon().rpc("judge_contest_scoreboard", { p_contest_id: running });
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(Object.keys(data![0]).sort()).toEqual(
      ["is_mine", "label", "nickname", "status", "submitted_at", "user_key"].sort(),
    );
    // 채점 서버가 켜져 있으면 이미 채점됐을 수 있어 상태 값은 보지 않는다
    expect(data![0]).toMatchObject({ label: "B", is_mine: false });
    expect(data![0].user_key).not.toContain(student.id);

    // 비공개 대회: 참가자는 제출 0건이어도… 여기서는 참가자 1명(제출 1건)
    const { data: privateBoard } = await participantDb.rpc("judge_contest_scoreboard", {
      p_contest_id: privateRunning,
    });
    expect(privateBoard).toHaveLength(1);
    expect(privateBoard![0]).toMatchObject({ nickname: participantNickname, is_mine: true });
  });

  test("삭제 보호: 대회의 문제·제출 있는 대회·제출 있는 대회 문제는 관리자도 지울 수 없다", async () => {
    const problem = await adminDb
      .from("judge_problems")
      .delete()
      .eq("id", otherProblem)
      .select("id");
    expect(problem.error).toBeNull(); // 대회에 없는 문제는 지워진다
    otherProblem = 0;

    const inContest = await adminDb.from("judge_problems").delete().eq("id", publicProblem);
    expect(inContest.error?.message).toContain("대회에 들어 있는 문제는 삭제할 수 없습니다");

    const contest = await adminDb.from("judge_contests").delete().eq("id", running);
    expect(contest.error?.message).toContain("제출 기록이 있는 대회는 삭제할 수 없습니다");

    const cp = await adminDb
      .from("judge_contest_problems")
      .delete()
      .eq("contest_id", running)
      .eq("label", "B");
    expect(cp.error?.message).toContain("제출 기록이 있는 문제는 뺄 수 없습니다");

    // 학생은 대회를 바꿀 수 없다
    const edit = await studentDb
      .from("judge_contests")
      .update({ title: "바꿈" })
      .eq("id", running)
      .select("id");
    expect(edit.data ?? []).toEqual([]);
    const join = await studentDb
      .from("judge_contest_participants")
      .insert({ contest_id: privateRunning, user_id: student.id });
    expect(join.error).not.toBeNull();
  });

  test("화면: 비공개 대회는 404, 진행 중 대회 문제·제출·스코어보드", async ({ page, baseURL }) => {
    await loginAs(page.context(), student.email, baseURL!);

    const hidden = await page.goto(`/judge/contests/${privateRunning}`);
    expect(hidden?.status()).toBe(404);
    const hiddenBoard = await page.goto(`/judge/contests/${privateRunning}/scoreboard`);
    expect(hiddenBoard?.status()).toBe(404);
    // 대회 전용 문제는 일반 문제 화면에서는 보이지 않는다
    const direct = await page.goto(`/judge/problems/${secretProblem}`);
    expect(direct?.status()).toBe(404);

    await page.goto("/judge/contests");
    await expect(page.getByRole("link", { name: new RegExp(`${tag} 진행`) })).toContainText(
      "진행 중",
    );
    await expect(page.getByRole("link", { name: new RegExp(`${tag} 비공개`) })).toHaveCount(0);
    await expectNoAxeViolations(page);

    await page.goto(`/judge/contests/${upcoming}`);
    await expect(page.getByText("문제는 대회가 시작되면")).toBeVisible();

    await page.goto(`/judge/contests/${running}`);
    await page.getByRole("link", { name: /B\s+.*대회전용/ }).click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("대회전용");
    await expect(page.getByText("비밀 본문")).toBeVisible();
    await expect(page.getByRole("button", { name: "제출" })).toBeVisible();
    await expectNoAxeViolations(page);

    await page.goto(`/judge/contests/${ended}/problems/A`);
    await expect(page.getByText("대회가 끝나 더 이상 제출할 수 없습니다.")).toBeVisible();
    await expect(page.getByRole("button", { name: "제출" })).toHaveCount(0);

    await page.goto(`/judge/contests/${running}/scoreboard`);
    const row = page.getByRole("row").filter({ hasText: "나" });
    // 채점 전이면 "?", 채점 서버가 켜져 있으면 오답 "-1"(예제 출력과 다름)
    await expect(row).toContainText(/\?|-1/);
    await expectNoAxeViolations(page);
  });

  test("관리자 화면: 대회 만들기 → 문제·참가자 넣기, 학생은 관리자 화면에 못 들어간다", async ({
    page,
    baseURL,
  }) => {
    // 제출이 없는 새 문제(대회에 넣은 뒤 삭제가 막히는지 화면에서 본다)
    const { data: fresh } = await adminClient()
      .from("judge_problems")
      .insert({ title: `${tag} 관리자용`, description: "x" })
      .select("id")
      .single();
    const freshProblem = fresh!.id;

    await loginAs(page.context(), admin.email, baseURL!);
    await page.goto("/admin/judge/contests/new");
    await page.getByLabel("제목").fill(`${tag} 관리자 대회`);
    await page.getByLabel("시작(한국 시간)").fill("2030-01-01T10:00");
    await page.getByLabel("종료(한국 시간)").fill("2030-01-01T09:00");
    await page.getByRole("button", { name: "대회 만들기" }).click();
    await expect(page.getByText("종료: 시작보다 뒤여야 합니다.")).toBeVisible();
    await page.getByLabel("종료(한국 시간)").fill("2030-01-01T12:00");
    await page.getByLabel("공개 대회").uncheck();
    await page.getByRole("button", { name: "대회 만들기" }).click();
    await expect(page).toHaveURL(/\/admin\/judge\/contests\/\d+\?created=1/);
    const createdId = Number(/contests\/(\d+)/.exec(page.url())![1]);

    try {
      const { data: saved } = await adminClient()
        .from("judge_contests")
        .select("start_at, end_at, is_public")
        .eq("id", createdId)
        .single();
      // 한국 시간 10:00 → UTC 01:00
      expect(saved).toMatchObject({ is_public: false });
      expect(new Date(saved!.start_at).toISOString()).toBe("2030-01-01T01:00:00.000Z");

      await page.getByLabel("문제 번호").fill(String(freshProblem));
      await page.getByRole("button", { name: "문제 넣기" }).click();
      await expect(page.getByText(`A번에 ${freshProblem}번 문제를 넣었습니다.`)).toBeVisible();
      await page.getByLabel("닉네임 또는 이메일").fill(participant.email);
      await page.getByRole("button", { name: "참가자 넣기" }).click();
      await expect(
        page.getByText(`${participantNickname} 님을 참가자로 넣었습니다.`),
      ).toBeVisible();
      await expect(page.getByText("참가자 1명")).toBeVisible();
      await expectNoAxeViolations(page);

      // 대회에 든 문제는 문제 관리에서도 지울 수 없다(한국어 안내)
      await page.goto(`/admin/judge/problems/${freshProblem}`);
      page.once("dialog", (d) => d.accept());
      await page.getByRole("button", { name: "문제 삭제" }).click();
      await expect(page.getByText("대회에 들어 있는 문제는 삭제할 수 없습니다")).toBeVisible();

      // 학생은 관리자 화면에 못 들어간다
      await page.context().clearCookies();
      await loginAs(page.context(), student.email, baseURL!);
      await page.goto("/admin/judge/contests");
      await expect(page).not.toHaveURL(/\/admin/);
    } finally {
      await adminClient().from("judge_contests").delete().eq("id", createdId);
      await adminClient().from("judge_problems").delete().eq("id", freshProblem);
    }
  });
});
