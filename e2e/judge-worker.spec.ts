import { expect, test } from "@playwright/test";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  randomSuffix,
} from "./helpers/supabase";

// 채점 왕복 확인(SPEC 12.5 J2): 실제 채점 워커와 Piston이 떠 있어야 한다.
//   docker compose -f worker/docker-compose.yml up -d piston && npm run judge:worker
//   JUDGE_WORKER_E2E=1 npx playwright test e2e/judge-worker.spec.ts --project=desktop
// 제출은 J3 전이라 service role로 넣는다(웹 제출 흐름은 J3에서 검사).
const enabled = process.env.JUDGE_WORKER_E2E === "1";

const FINAL = new Set([
  "ACCEPTED",
  "WRONG_ANSWER",
  "TIME_LIMIT_EXCEEDED",
  "MEMORY_LIMIT_EXCEEDED",
  "RUNTIME_ERROR",
  "COMPILE_ERROR",
  "SYSTEM_ERROR",
]);

test.describe("채점 워커 왕복", () => {
  test.skip(
    ({ isMobile }) => isMobile || !hasSupabase || !enabled,
    "JUDGE_WORKER_E2E=1 + 워커 실행 중일 때 데스크톱에서만",
  );
  test.setTimeout(120_000);

  let student: { id: string; email: string };
  let problemId: number;

  test.beforeAll(async ({}, testInfo) => {
    if (testInfo.project.name === "mobile" || !hasSupabase || !enabled) return;
    student = await createMember();
    const db = adminClient();
    const { data, error } = await db
      .from("judge_problems")
      .insert({ title: `e2e-${randomSuffix()} A+B`, description: "채점 왕복", is_public: false })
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
    if (student) await deleteTestUser(student.id);
  });

  test("워커 하트비트가 60초 안에 갱신되어 있다", async () => {
    const { data } = await adminClient()
      .from("judge_worker_heartbeat")
      .select("last_seen_at")
      .single();
    expect(data, "워커가 한 번도 하트비트를 보내지 않음").not.toBeNull();
    expect(Date.now() - new Date(data!.last_seen_at).getTime()).toBeLessThan(60_000);
  });

  test("PENDING 제출이 채점되어 기대 판정으로 바뀐다", async () => {
    const sources = {
      ACCEPTED: "a, b = map(int, input().split())\nprint(a + b)",
      WRONG_ANSWER: "print(3)",
      RUNTIME_ERROR:
        "a, b = map(int, input().split())\nif a == 5:\n    raise ValueError(input)\nprint(a + b)",
      TIME_LIMIT_EXCEEDED: "while True:\n    pass",
    } as const;

    const db = adminClient();
    const { data: inserted, error } = await db
      .from("judge_submissions")
      .insert(
        Object.values(sources).map((source_code) => ({
          user_id: student.id,
          problem_id: problemId,
          source_code,
        })),
      )
      .select("id, source_code");
    if (error) throw new Error(error.message);

    const ids = inserted.map((s) => s.id);
    let rows: {
      id: string;
      source_code: string;
      status: string;
      error_message: string | null;
      time_ms: number | null;
      judged_at: string | null;
    }[] = [];
    await expect
      .poll(
        async () => {
          const { data } = await db
            .from("judge_submissions")
            .select("id, source_code, status, error_message, time_ms, judged_at")
            .in("id", ids);
          rows = data ?? [];
          return rows.filter((r) => FINAL.has(r.status)).length;
        },
        { timeout: 90_000, intervals: [1000] },
      )
      .toBe(ids.length);

    for (const [expected, source] of Object.entries(sources)) {
      const row = rows.find((r) => r.source_code === source)!;
      expect(row.status, source).toBe(expected);
      expect(row.judged_at).not.toBeNull();
    }
    const runtime = rows.find((r) => r.source_code === sources.RUNTIME_ERROR)!;
    // 히든 케이스 오류는 stderr 대신 예외 이름만
    expect(runtime.error_message).toBe("숨겨진 테스트케이스에서 오류가 발생했습니다 (ValueError).");
    expect(rows.find((r) => r.source_code === sources.ACCEPTED)!.time_ms).not.toBeNull();
  });
});
