import "server-only";

import { getCurrentUser } from "@/lib/auth/current-user";
import { toUserRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

import { PROBLEMS_PAGE_SIZE } from "./constants";

/*
 * 문제 조회는 사용자 세션의 Supabase 클라이언트로 한다(RLS 적용).
 * 비공개 문제·히든 테스트케이스는 RLS가 관리자에게만 돌려주므로, 여기서 service role을 쓰지 않는다.
 */

export type ProblemSummary = {
  id: number;
  title: string;
  difficulty: number;
  isPublic: boolean;
};

export type ProblemSample = { input: string; output: string };

export type ProblemDetail = ProblemSummary & {
  description: string;
  inputFormat: string;
  outputFormat: string;
  timeLimitMs: number;
  memoryLimitKb: number;
  samples: ProblemSample[];
};

/**
 * 문제 목록(번호순). 관리자에게는 비공개 문제도 함께 보인다.
 * 시작된 대회의 비공개 문제는 RLS상 참가자도 읽을 수 있지만(대회 화면용), 목록에는 공개 문제만 싣는다.
 */
export async function listProblems(
  page: number,
): Promise<{ problems: ProblemSummary[]; total: number }> {
  const [supabase, user] = await Promise.all([createClient(), getCurrentUser()]);
  const isAdmin = toUserRole(user?.profile?.role) === "admin";
  const from = (page - 1) * PROBLEMS_PAGE_SIZE;
  let query = supabase
    .from("judge_problems")
    .select("id, title, difficulty, is_public", { count: "exact" });
  if (!isAdmin) query = query.eq("is_public", true);
  const { data, count, error } = await query
    .order("id", { ascending: true })
    .range(from, from + PROBLEMS_PAGE_SIZE - 1);
  if (error) throw new Error(`문제 목록을 불러오지 못했습니다: ${error.message}`);
  return {
    problems: (data ?? []).map((p) => ({
      id: p.id,
      title: p.title,
      difficulty: p.difficulty,
      isPublic: p.is_public,
    })),
    total: count ?? 0,
  };
}

/** 최근에 추가된 공개 문제(온라인 저지 홈) */
export async function listRecentProblems(limit: number): Promise<ProblemSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("judge_problems")
    .select("id, title, difficulty, is_public")
    .eq("is_public", true)
    .order("created_at", { ascending: false })
    .limit(limit);
  if (error) throw new Error(`문제 목록을 불러오지 못했습니다: ${error.message}`);
  return (data ?? []).map((p) => ({
    id: p.id,
    title: p.title,
    difficulty: p.difficulty,
    isPublic: p.is_public,
  }));
}

/** 문제 상세 + 예제. 볼 수 없는 문제면 null. 예제는 is_sample만 고른다(관리자도 화면에는 예제만). */
export async function getProblem(id: number): Promise<ProblemDetail | null> {
  const supabase = await createClient();
  const { data: p, error } = await supabase
    .from("judge_problems")
    .select(
      "id, title, difficulty, is_public, description, input_format, output_format, time_limit_ms, memory_limit_kb",
    )
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`문제를 불러오지 못했습니다: ${error.message}`);
  if (!p) return null;

  const { data: samples, error: sampleError } = await supabase
    .from("judge_test_cases")
    .select("input, expected_output")
    .eq("problem_id", id)
    .eq("is_sample", true)
    .order("sort_order")
    .order("id");
  if (sampleError) throw new Error(`예제를 불러오지 못했습니다: ${sampleError.message}`);

  return {
    id: p.id,
    title: p.title,
    difficulty: p.difficulty,
    isPublic: p.is_public,
    description: p.description,
    inputFormat: p.input_format,
    outputFormat: p.output_format,
    timeLimitMs: p.time_limit_ms,
    memoryLimitKb: p.memory_limit_kb,
    samples: (samples ?? []).map((s) => ({ input: s.input, output: s.expected_output })),
  };
}
