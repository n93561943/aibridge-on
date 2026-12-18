import "server-only";

import { requireAdmin } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

import { contestStatus, type ContestStatus } from "./contest";

/*
 * 관리자 대회 조회(F-16, /admin/judge/contests). 관리자 세션으로 읽는다(RLS: 관리자는 모든 대회·참가자).
 * 각 함수가 requireAdmin을 다시 부른다.
 */

export type AdminContestSummary = {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  isPublic: boolean;
  status: ContestStatus;
  problemCount: number;
  participantCount: number;
  submissionCount: number;
};

export async function listAdminContests(): Promise<AdminContestSummary[]> {
  await requireAdmin("/admin/judge/contests");
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("judge_contests")
    .select(
      "id, title, start_at, end_at, is_public, judge_contest_problems(count), judge_contest_participants(count), judge_submissions(count)",
    )
    .order("start_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`대회 목록을 불러오지 못했습니다: ${error.message}`);
  const now = new Date();
  return (data ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    startAt: c.start_at,
    endAt: c.end_at,
    isPublic: c.is_public,
    status: contestStatus(c.start_at, c.end_at, now),
    problemCount: c.judge_contest_problems[0]?.count ?? 0,
    participantCount: c.judge_contest_participants[0]?.count ?? 0,
    submissionCount: c.judge_submissions[0]?.count ?? 0,
  }));
}

export type AdminContestProblem = {
  label: string;
  problemId: number;
  title: string;
  isPublic: boolean;
  sortOrder: number;
  submissionCount: number;
};

export type AdminContestParticipant = {
  userId: string;
  nickname: string;
  email: string | null;
  addedAt: string;
};

export type AdminContest = {
  id: number;
  title: string;
  description: string;
  startAt: string;
  endAt: string;
  isPublic: boolean;
  status: ContestStatus;
  submissionCount: number;
  problems: AdminContestProblem[];
  participants: AdminContestParticipant[];
};

export async function getAdminContest(id: number): Promise<AdminContest | null> {
  await requireAdmin("/admin/judge/contests");
  const supabase = await createClient();
  const { data: c, error } = await supabase
    .from("judge_contests")
    .select("id, title, description, start_at, end_at, is_public")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`대회를 불러오지 못했습니다: ${error.message}`);
  if (!c) return null;

  const [problems, participants, submissions] = await Promise.all([
    supabase
      .from("judge_contest_problems")
      .select("label, problem_id, sort_order, judge_problems(title, is_public)")
      .eq("contest_id", id)
      .order("sort_order")
      .order("label"),
    supabase
      .from("judge_contest_participants")
      .select("user_id, added_at, profiles(nickname, email)")
      .eq("contest_id", id)
      .order("added_at"),
    supabase.from("judge_submissions").select("problem_id").eq("contest_id", id),
  ]);
  if (problems.error || participants.error || submissions.error) {
    throw new Error("대회 정보를 불러오지 못했습니다.");
  }

  const perProblem = new Map<number, number>();
  for (const s of submissions.data ?? []) {
    perProblem.set(s.problem_id, (perProblem.get(s.problem_id) ?? 0) + 1);
  }

  return {
    id: c.id,
    title: c.title,
    description: c.description,
    startAt: c.start_at,
    endAt: c.end_at,
    isPublic: c.is_public,
    status: contestStatus(c.start_at, c.end_at),
    submissionCount: submissions.data?.length ?? 0,
    problems: (problems.data ?? []).map((p) => ({
      label: p.label,
      problemId: p.problem_id,
      title: p.judge_problems?.title ?? "",
      isPublic: p.judge_problems?.is_public ?? false,
      sortOrder: p.sort_order,
      submissionCount: perProblem.get(p.problem_id) ?? 0,
    })),
    participants: (participants.data ?? []).map((p) => ({
      userId: p.user_id,
      nickname: p.profiles?.nickname ?? "(알 수 없음)",
      email: p.profiles?.email ?? null,
      addedAt: p.added_at,
    })),
  };
}
