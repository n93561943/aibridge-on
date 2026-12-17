import AxeBuilder from "@axe-core/playwright";
import { expect, type Page, test } from "@playwright/test";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  loginAs,
  randomSuffix,
  userClient,
} from "./helpers/supabase";

// 관리자 문제 관리(F-14, SPEC 12.5 J4).
// 업로드한 문제가 실제로 채점되는지는 워커를 띄우고 JUDGE_WORKER_E2E=1일 때 확인한다.
const workerRunning = process.env.JUDGE_WORKER_E2E === "1";

const FINAL = [
  "ACCEPTED",
  "WRONG_ANSWER",
  "TIME_LIMIT_EXCEEDED",
  "MEMORY_LIMIT_EXCEEDED",
  "RUNTIME_ERROR",
  "COMPILE_ERROR",
  "SYSTEM_ERROR",
];

test.describe("온라인 저지 관리자 문제 관리", () => {
  test.skip(!hasSupabase, "Supabase 환경변수가 필요합니다");
  test.setTimeout(120_000);

  const tag = `e2e-${randomSuffix()}`;
  const users: string[] = [];

  async function member(overrides: Record<string, unknown> = {}) {
    const user = await createMember(overrides);
    users.push(user.id);
    return user;
  }

  async function axe(page: Page) {
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations, JSON.stringify(results.violations, null, 2)).toEqual([]);
  }

  const dbProblem = (title: string) => ({
    title,
    description: "설명",
    input_format: "",
    output_format: "",
    time_limit_ms: 1000,
    memory_limit_kb: 131072,
    difficulty: 1,
    is_public: true,
  });

  test.afterAll(async () => {
    const db = adminClient();
    await db.from("judge_problems").delete().like("title", `${tag}%`);
    for (const id of users) await deleteTestUser(id);
  });

  test("일반 회원: 관리자 화면은 막히고, DB 함수·쓰기도 거부된다", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    const student = await member();
    await loginAs(page.context(), student.email, baseURL!);
    for (const path of [
      "/admin/judge",
      "/admin/judge/problems/new",
      "/admin/judge/problems/bulk",
    ]) {
      await page.goto(path);
      await expect(page, path).toHaveURL(new URL("/", baseURL!).toString());
    }
    test.skip(isMobile, "DB 권한 검사는 데스크톱에서만");

    const client = await userClient(student.email);
    const save = await client.rpc("judge_admin_save_problem", {
      p_id: null,
      p_problem: dbProblem(`${tag} 학생`),
      p_test_cases: [{ input: "1", expected_output: "1", is_sample: true }],
    });
    expect(save.error?.code).toBe("42501");

    const bulk = await client.rpc("judge_admin_bulk_create", {
      p_problems: [
        {
          ...dbProblem(`${tag} 학생`),
          test_cases: [{ input: "1", expected_output: "1", is_sample: true }],
        },
      ],
    });
    expect(bulk.error?.code).toBe("42501");

    const anon = await (
      await import("@supabase/supabase-js")
    )
      .createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        {
          auth: { persistSession: false },
        },
      )
      .rpc("judge_admin_save_problem", {
        p_id: null,
        p_problem: dbProblem(`${tag} 비회원`),
        p_test_cases: [{ input: "1", expected_output: "1", is_sample: true }],
      });
    expect(anon.error).not.toBeNull();

    const { count } = await adminClient()
      .from("judge_problems")
      .select("id", { count: "exact", head: true })
      .like("title", `${tag} 학생%`);
    expect(count).toBe(0);
  });

  test("관리자 DB 함수: 예제 없음 거부, 수정 시 테스트케이스 교체, 제출 있는 문제는 삭제 불가", async ({
    isMobile,
  }) => {
    test.skip(isMobile, "데스크톱에서만");
    const admin = await member({ role: "admin" });
    const client = await userClient(admin.email);

    const noSample = await client.rpc("judge_admin_save_problem", {
      p_id: null,
      p_problem: dbProblem(`${tag} 예제없음`),
      p_test_cases: [{ input: "1", expected_output: "1", is_sample: false }],
    });
    expect(noSample.error?.code).toBe("22023");

    const created = await client.rpc("judge_admin_save_problem", {
      p_id: null,
      p_problem: dbProblem(`${tag} 함수`),
      p_test_cases: [
        { input: "a", expected_output: "a", is_sample: true },
        { input: "b", expected_output: "b", is_sample: false },
      ],
    });
    expect(created.error).toBeNull();
    const id = created.data as number;

    const updated = await client.rpc("judge_admin_save_problem", {
      p_id: id,
      p_problem: { ...dbProblem(`${tag} 함수 수정`), is_public: false },
      p_test_cases: [{ input: "c", expected_output: "c", is_sample: true }],
    });
    expect(updated.data).toBe(id);
    const db = adminClient();
    const { data: cases } = await db
      .from("judge_test_cases")
      .select("input, sort_order")
      .eq("problem_id", id);
    expect(cases).toEqual([{ input: "c", sort_order: 0 }]);
    const { data: problem } = await db
      .from("judge_problems")
      .select("title, is_public, created_by")
      .eq("id", id)
      .single();
    expect(problem).toEqual({ title: `${tag} 함수 수정`, is_public: false, created_by: admin.id });

    // 제출이 있으면 삭제 거부(23503), 없으면 삭제
    const student = await member();
    await db
      .from("judge_submissions")
      .insert({ user_id: student.id, problem_id: id, source_code: "print(1)" });
    const blocked = await client.from("judge_problems").delete().eq("id", id).select("id");
    expect(blocked.error?.code).toBe("23503");

    const free = await client.rpc("judge_admin_save_problem", {
      p_id: null,
      p_problem: dbProblem(`${tag} 지울 문제`),
      p_test_cases: [{ input: "1", expected_output: "1", is_sample: true }],
    });
    const del = await client
      .from("judge_problems")
      .delete()
      .eq("id", free.data as number)
      .select("id");
    expect(del.data).toHaveLength(1);
  });

  test("관리자 화면: 문제 만들기·수정, 채점 서버 상태, 접근성", async ({ page, baseURL }) => {
    const admin = await member({ role: "admin" });
    await loginAs(page.context(), admin.email, baseURL!);

    await page.goto("/admin/judge");
    await expect(page.getByRole("heading", { name: "채점 대기열" })).toBeVisible();
    await expect(page.getByText(/채점 서버 (정상|연결 끊김)/)).toBeVisible();
    await axe(page);

    await page.goto("/admin/judge/problems/new");
    await axe(page);

    // 빈 칸으로 저장하면 화면에서 막는다
    await page.getByRole("button", { name: "문제 만들기" }).click();
    await expect(page.getByText("입력 내용을 확인해 주세요.")).toBeVisible();
    await expect(page.getByText("제목을 넣어 주세요.")).toBeVisible();

    const title = `${tag} 화면`;
    await page.getByLabel("제목", { exact: true }).fill(title);
    await page.getByLabel("문제 설명").fill("두 수를 **더하세요**.");
    await page.getByLabel("테스트케이스 1 입력").fill("1 2\n");
    await page.getByLabel("테스트케이스 1 기대 출력").fill("3\n");
    await page.getByLabel("테스트케이스 2 입력").fill("5 4\n");
    await page.getByLabel("테스트케이스 2 기대 출력").fill("9\n");
    await page.getByRole("button", { name: "문제 만들기" }).click();

    await expect(page).toHaveURL(/\/admin\/judge\/problems\/\d+\?created=1$/);
    const id = Number(new URL(page.url()).pathname.split("/").pop());
    await expect(page.getByText(`${id}번 문제를 만들었습니다.`)).toBeVisible();

    // 수정: 테스트케이스 추가 후 저장
    await page.getByRole("button", { name: "테스트케이스 추가" }).click();
    await page.getByLabel("테스트케이스 3 입력").fill("4242 4343\n");
    await page.getByLabel("테스트케이스 3 기대 출력").fill("8585\n");
    await page.getByRole("button", { name: "저장", exact: true }).click();
    await expect(page.getByRole("status").filter({ hasText: "저장했습니다." })).toBeVisible();
    const { count } = await adminClient()
      .from("judge_test_cases")
      .select("id", { count: "exact", head: true })
      .eq("problem_id", id);
    expect(count).toBe(3);

    // 사이트 문제 화면에는 예제만
    await page.goto(`/judge/problems/${id}`);
    await expect(page.getByRole("heading", { name: title })).toBeVisible();
    await expect(page.locator("strong", { hasText: "더하세요" })).toBeVisible();
    expect(await page.content()).not.toContain("4242 4343");

    // 목록에 나온다
    await page.goto("/admin/judge/problems");
    await expect(page.getByRole("link", { name: title })).toBeVisible();
    await axe(page);
  });

  test("JSON 일괄 업로드: 오류는 위치와 함께 알려 주고, 올린 문제는 채점된다", async ({
    page,
    baseURL,
    isMobile,
  }) => {
    test.skip(isMobile, "데스크톱에서만");
    const admin = await member({ role: "admin" });
    await loginAs(page.context(), admin.email, baseURL!);
    await page.goto("/admin/judge/problems/bulk");
    await axe(page);

    const fileInput = page.getByLabel("JSON 파일(4MB까지)");
    const upload = async (name: string, body: string) => {
      await fileInput.setInputFiles({
        name,
        mimeType: "application/json",
        buffer: Buffer.from(body),
      });
      await page.getByRole("button", { name: "올리기" }).click();
    };

    await upload("broken.json", "{ 이건 JSON이 아님");
    await expect(page.getByText("JSON 형식이 올바르지 않습니다.")).toBeVisible();

    await upload(
      "invalid.json",
      JSON.stringify([
        {
          title: `${tag} 업로드1`,
          description: "x",
          testCases: [{ input: "1", expectedOutput: "1", isSample: true }],
        },
        { title: `${tag} 업로드2`, description: "x", difficulty: 9, testCases: [] },
      ]),
    );
    await expect(
      page.getByText("문제 2번 (difficulty): 난이도: 1~5 사이의 정수로 넣어 주세요."),
    ).toBeVisible();
    await expect(
      page.getByText("문제 2번 (testCases): 테스트케이스를 1개 이상 넣어 주세요."),
    ).toBeVisible();
    const db = adminClient();
    const none = await db.from("judge_problems").select("id").like("title", `${tag} 업로드%`);
    expect(none.data, "하나라도 틀리면 아무것도 저장하지 않는다").toHaveLength(0);

    await upload(
      "ok.json",
      JSON.stringify([
        {
          title: `${tag} 업로드A`,
          description: "A+B",
          testCases: [
            { input: "1 2\n", expectedOutput: "3\n", isSample: true },
            { input: "5 4\n", expectedOutput: "9\n", isSample: false },
          ],
        },
        {
          title: `${tag} 업로드B`,
          description: "그대로",
          isPublic: false,
          memoryLimitMb: 256,
          testCases: [{ input: "x\n", expectedOutput: "x\n", isSample: true }],
        },
      ]),
    );
    await expect(page.getByText("문제 2개를 추가했습니다.")).toBeVisible();
    const { data: uploaded } = await db
      .from("judge_problems")
      .select("id, title, is_public, memory_limit_kb")
      .like("title", `${tag} 업로드%`)
      .order("id");
    expect(uploaded?.map((p) => [p.title, p.is_public, p.memory_limit_kb])).toEqual([
      [`${tag} 업로드A`, true, 131072],
      [`${tag} 업로드B`, false, 262144],
    ]);

    if (!workerRunning) return;
    // 올린 문제가 실제로 채점된다(워커 실행 중일 때)
    const student = await member();
    const { data: sub } = await db
      .from("judge_submissions")
      .insert({
        user_id: student.id,
        problem_id: uploaded![0].id,
        source_code: "a,b=map(int,input().split())\nprint(a+b)",
      })
      .select("id")
      .single();
    await expect
      .poll(
        async () => {
          const { data } = await db
            .from("judge_submissions")
            .select("status")
            .eq("id", sub!.id)
            .single();
          return FINAL.includes(data!.status) ? data!.status : "대기";
        },
        { timeout: 60_000, intervals: [1000] },
      )
      .toBe("ACCEPTED");
  });
});
