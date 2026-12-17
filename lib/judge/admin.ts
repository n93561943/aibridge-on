import "server-only";

import { requireAdmin } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

import { PROBLEMS_PAGE_SIZE } from "./constants";
import type { ProblemInput } from "./problem-schema";
import { isWorkerOnline } from "./status";

/*
 * 관리자 온라인 저지 조회(F-14, /admin/judge). 관리자 세션으로 읽는다(RLS: 관리자는 비공개 문제·히든 케이스·모든 제출).
 * 각 함수가 requireAdmin을 다시 불러 페이지 밖에서 잘못 쓰여도 새지 않게 한다.
 */

/** 이만큼 넘게 JUDGING이면 워커가 채점 중에 멈춘 것으로 본다(judge_requeue_stale 기본값과 같음) */
const STALE_JUDGING_MS = 5 * 60 * 1000;

export type JudgeServerStatus = {
  online: boolean;
  lastSeenAt: string | null;
  version: string | null;
  pending: number;
  judging: number;
  staleJudging: number;
  /** 가장 오래 기다린 PENDING 제출 시각 */
  oldestPendingAt: string | null;
  /** 최근 24시간 SYSTEM_ERROR 건수 */
  systemErrors24h: number;
};

export async function getJudgeServerStatus(): Promise<JudgeServerStatus> {
  await requireAdmin("/admin/judge");
  const supabase = await createClient();
  const since24h = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const staleBefore = new Date(Date.now() - STALE_JUDGING_MS).toISOString();
  const count = { count: "exact" as const, head: true };

  const [heartbeat, pending, judging, stale, oldest, systemErrors] = await Promise.all([
    supabase
      .from("judge_worker_heartbeat")
      .select("last_seen_at, version")
      .eq("id", 1)
      .maybeSingle(),
    supabase.from("judge_submissions").select("id", count).eq("status", "PENDING"),
    supabase.from("judge_submissions").select("id", count).eq("status", "JUDGING"),
    supabase
      .from("judge_submissions")
      .select("id", count)
      .eq("status", "JUDGING")
      .lt("claimed_at", staleBefore),
    supabase
      .from("judge_submissions")
      .select("created_at")
      .eq("status", "PENDING")
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("judge_submissions")
      .select("id", count)
      .eq("status", "SYSTEM_ERROR")
      .gt("judged_at", since24h),
  ]);

  const lastSeenAt = heartbeat.data?.last_seen_at ?? null;
  return {
    online: isWorkerOnline(lastSeenAt),
    lastSeenAt,
    version: heartbeat.data?.version || null,
    pending: pending.count ?? 0,
    judging: judging.count ?? 0,
    staleJudging: stale.count ?? 0,
    oldestPendingAt: oldest.data?.created_at ?? null,
    systemErrors24h: systemErrors.count ?? 0,
  };
}

export type AdminProblemRow = {
  id: number;
  title: string;
  difficulty: number;
  isPublic: boolean;
  testCaseCount: number;
  sampleCount: number;
  submissionCount: number;
  updatedAt: string;
};

/** 관리자 문제 목록(번호 내림차순: 최근 추가한 문제 먼저) */
export async function listAdminProblems(
  page: number,
): Promise<{ problems: AdminProblemRow[]; total: number }> {
  await requireAdmin("/admin/judge/problems");
  const supabase = await createClient();
  const from = (page - 1) * PROBLEMS_PAGE_SIZE;
  const { data, count, error } = await supabase
    .from("judge_problems")
    .select(
      "id, title, difficulty, is_public, updated_at, judge_test_cases(is_sample), judge_submissions(count)",
      { count: "exact" },
    )
    .order("id", { ascending: false })
    .range(from, from + PROBLEMS_PAGE_SIZE - 1);
  if (error) throw new Error(`문제 목록을 불러오지 못했습니다: ${error.message}`);

  return {
    total: count ?? 0,
    problems: (data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      difficulty: p.difficulty,
      isPublic: p.is_public,
      testCaseCount: p.judge_test_cases.length,
      sampleCount: p.judge_test_cases.filter((c) => c.is_sample).length,
      submissionCount: p.judge_submissions[0]?.count ?? 0,
      updatedAt: p.updated_at,
    })),
  };
}

export type AdminProblem = {
  id: number;
  submissionCount: number;
  input: Required<ProblemInput>;
};

/** 수정 화면용 문제 전체(히든 테스트케이스 포함). 없으면 null */
export async function getAdminProblem(id: number): Promise<AdminProblem | null> {
  await requireAdmin(`/admin/judge/problems/${id}`);
  const supabase = await createClient();
  const [{ data: problem }, { data: cases }, { count }] = await Promise.all([
    supabase.from("judge_problems").select("*").eq("id", id).maybeSingle(),
    supabase
      .from("judge_test_cases")
      .select("input, expected_output, is_sample")
      .eq("problem_id", id)
      .order("sort_order")
      .order("id"),
    supabase
      .from("judge_submissions")
      .select("id", { count: "exact", head: true })
      .eq("problem_id", id),
  ]);
  if (!problem) return null;

  return {
    id: problem.id,
    submissionCount: count ?? 0,
    input: {
      title: problem.title,
      description: problem.description,
      inputFormat: problem.input_format,
      outputFormat: problem.output_format,
      timeLimitMs: problem.time_limit_ms,
      memoryLimitMb: Math.round(problem.memory_limit_kb / 1024),
      difficulty: problem.difficulty,
      isPublic: problem.is_public,
      testCases: (cases ?? []).map((c) => ({
        input: c.input,
        expectedOutput: c.expected_output,
        isSample: c.is_sample,
      })),
    },
  };
}
