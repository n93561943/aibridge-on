import { expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";

import {
  adminClient,
  createMember,
  deleteTestUser,
  hasSupabase,
  randomSuffix,
  userClient,
} from "./helpers/supabase";

// DB 권한만 검사하므로 데스크톱 프로젝트에서만 실행한다(SPEC 12.2).
test.describe("RLS: 온라인 저지 문제·테스트케이스·제출", () => {
  test.skip(({ isMobile }) => isMobile || !hasSupabase, "데스크톱 + Supabase 환경에서만");

  const tag = `e2e-${randomSuffix()}`;
  let student: { id: string; email: string };
  let other: { id: string; email: string };
  let admin: { id: string; email: string };
  let publicId: number;
  let privateId: number;
  let mySubmissionId: string;

  test.beforeAll(async ({}, testInfo) => {
    if (testInfo.project.name === "mobile" || !hasSupabase) return;
    student = await createMember();
    other = await createMember();
    admin = await createMember({ role: "admin" });

    const db = adminClient();
    const { data: problems, error } = await db
      .from("judge_problems")
      .insert([
        { title: `${tag} 공개`, description: "공개 문제", is_public: true },
        { title: `${tag} 비공개`, description: "대회 전용", is_public: false },
      ])
      .select("id, is_public");
    if (error) throw new Error(error.message);
    publicId = problems.find((p) => p.is_public)!.id;
    privateId = problems.find((p) => !p.is_public)!.id;

    const cases = await db.from("judge_test_cases").insert([
      { problem_id: publicId, input: "1 2", expected_output: "3", is_sample: true },
      { problem_id: publicId, input: "히든", expected_output: "히든", is_sample: false },
      { problem_id: privateId, input: "비공개 예제", expected_output: "x", is_sample: true },
    ]);
    if (cases.error) throw new Error(cases.error.message);

    const subs = await db
      .from("judge_submissions")
      .insert([
        { user_id: student.id, problem_id: publicId, source_code: "print(3)" },
        { user_id: other.id, problem_id: publicId, source_code: "print('남의 코드')" },
      ])
      .select("id, user_id");
    if (subs.error) throw new Error(subs.error.message);
    mySubmissionId = subs.data.find((s) => s.user_id === student.id)!.id;
  });

  test.afterAll(async () => {
    const db = adminClient();
    if (publicId) await db.from("judge_problems").delete().in("id", [publicId, privateId]);
    for (const u of [student, other, admin]) if (u) await deleteTestUser(u.id);
  });

  function anonClient() {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      { auth: { persistSession: false } },
    );
  }

  test("비회원·학생은 공개 문제와 그 예제만 읽는다(히든·비공개 0행)", async () => {
    for (const client of [anonClient(), await userClient(student.email)]) {
      const { data: problems } = await client
        .from("judge_problems")
        .select("id")
        .in("id", [publicId, privateId]);
      expect(problems?.map((p) => p.id)).toEqual([publicId]);

      const { data: cases } = await client
        .from("judge_test_cases")
        .select("input, is_sample")
        .in("problem_id", [publicId, privateId]);
      expect(cases).toEqual([{ input: "1 2", is_sample: true }]);

      // 조건을 걸어 히든 케이스만 노려도 0행
      const { data: hidden } = await client
        .from("judge_test_cases")
        .select("id")
        .eq("problem_id", publicId)
        .eq("is_sample", false);
      expect(hidden ?? []).toHaveLength(0);
    }
  });

  test("학생은 문제·테스트케이스를 바꿀 수 없다", async () => {
    const client = await userClient(student.email);
    const insert = await client.from("judge_problems").insert({ title: "x", description: "x" });
    expect(insert.error).not.toBeNull();

    const update = await client
      .from("judge_problems")
      .update({ title: "바뀜" })
      .eq("id", publicId)
      .select("id");
    expect(update.data ?? []).toHaveLength(0);

    const del = await client.from("judge_problems").delete().eq("id", publicId).select("id");
    expect(del.data ?? []).toHaveLength(0);

    const caseInsert = await client
      .from("judge_test_cases")
      .insert({ problem_id: publicId, input: "x", expected_output: "x", is_sample: true });
    expect(caseInsert.error).not.toBeNull();
  });

  test("제출은 본인 것만 읽고, 아직(J3 전) 직접 제출할 수 없다", async () => {
    const client = await userClient(student.email);
    const { data: subs } = await client
      .from("judge_submissions")
      .select("id, source_code")
      .eq("problem_id", publicId);
    expect(subs?.map((s) => s.id)).toEqual([mySubmissionId]);

    const anonSubs = await anonClient().from("judge_submissions").select("id");
    expect(anonSubs.data ?? []).toHaveLength(0);

    const insert = await client
      .from("judge_submissions")
      .insert({ user_id: student.id, problem_id: publicId, source_code: "print(1)" });
    expect(insert.error).not.toBeNull();
  });

  test("채점 워커 함수는 비회원·학생·관리자·service role 누구도 부를 수 없다(judge_worker 전용)", async () => {
    const clients = {
      anon: anonClient(),
      student: await userClient(student.email),
      admin: await userClient(admin.email),
      service: adminClient(),
    };
    for (const [who, client] of Object.entries(clients)) {
      const claim = await client.rpc("judge_claim_next");
      expect(claim.error, `${who} claim`).not.toBeNull();
      expect(claim.data, `${who} claim`).toBeNull();

      const finish = await client.rpc("judge_finish", {
        p_id: mySubmissionId,
        p_status: "ACCEPTED",
        p_time_ms: 1,
        p_memory_kb: 1,
        p_error_message: "",
      });
      expect(finish.error, `${who} finish`).not.toBeNull();

      const heartbeat = await client.rpc("judge_heartbeat", { p_version: "가짜" });
      expect(heartbeat.error, `${who} heartbeat`).not.toBeNull();

      const requeue = await client.rpc("judge_requeue_stale", { p_minutes: 1 });
      expect(requeue.error, `${who} requeue`).not.toBeNull();
    }

    // 학생은 자기 제출의 결과를 직접 바꿀 수 없다
    const update = await clients.student
      .from("judge_submissions")
      .update({ status: "ACCEPTED" })
      .eq("id", mySubmissionId)
      .select("id");
    expect(update.data ?? []).toHaveLength(0);
    const { data: row } = await adminClient()
      .from("judge_submissions")
      .select("status")
      .eq("id", mySubmissionId)
      .single();
    expect(row?.status).not.toBe("ACCEPTED");
  });

  test("채점 서버 상태(하트비트)는 누구나 읽지만 쓸 수 없다", async () => {
    const anon = anonClient();
    const read = await anon.from("judge_worker_heartbeat").select("last_seen_at");
    expect(read.error).toBeNull();

    const student_ = await userClient(student.email);
    const write = await student_
      .from("judge_worker_heartbeat")
      .upsert({ id: 1, last_seen_at: new Date().toISOString(), version: "가짜" })
      .select("id");
    expect(write.error).not.toBeNull();
  });

  test("관리자는 비공개 문제·히든 케이스·모든 제출을 읽는다", async () => {
    const client = await userClient(admin.email);
    const { data: problems } = await client
      .from("judge_problems")
      .select("id")
      .in("id", [publicId, privateId]);
    expect(problems).toHaveLength(2);

    const { data: cases } = await client
      .from("judge_test_cases")
      .select("id")
      .in("problem_id", [publicId, privateId]);
    expect(cases).toHaveLength(3);

    const { data: subs } = await client
      .from("judge_submissions")
      .select("id")
      .eq("problem_id", publicId);
    expect(subs).toHaveLength(2);
  });

  test("메뉴: judge slug는 예약, 사이트 밖으로 가는 주소는 거부", async () => {
    const db = adminClient();
    const reserved = await db.from("menus").insert({ slug: "judge", title: "x", type: "series" });
    expect(reserved.error).not.toBeNull();
    for (const url of ["//evil.example.com", "javascript:alert(1)"]) {
      const bad = await db.from("menus").insert({
        slug: `${tag}-${randomSuffix()}`,
        title: "x",
        type: "link",
        external_url: url,
        is_active: false,
      });
      expect(bad.error, url).not.toBeNull();
    }
  });
});
