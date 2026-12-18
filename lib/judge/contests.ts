import "server-only";

import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

import { contestStatus, type ContestStatus } from "./contest";
import { getProblem, type ProblemDetail } from "./problems";
import { buildScoreboard, type ScoreboardRow } from "./scoreboard";

/*
 * 대회 조회(F-16). 사용자 세션으로 읽어 RLS가 접근을 정한다:
 * - 대회: 공개 대회·참가자·관리자만 행이 보인다(나머지는 null → 화면 404)
 * - 대회 문제: 시작된 뒤에만(관리자는 언제나)
 * - 스코어보드: DB 함수 judge_contest_scoreboard(닉네임·라벨·결과·시각만)
 */

export type ContestSummary = {
  id: number;
  title: string;
  startAt: string;
  endAt: string;
  isPublic: boolean;
  status: ContestStatus;
};

export type ContestDetail = ContestSummary & { description: string };

export type ContestProblemItem = {
  label: string;
  problemId: number;
  title: string;
  sortOrder: number;
};

const CONTEST_COLUMNS = "id, title, description, start_at, end_at, is_public";

type ContestRow = {
  id: number;
  title: string;
  description: string;
  start_at: string;
  end_at: string;
  is_public: boolean;
};

function toDetail(c: ContestRow, now = new Date()): ContestDetail {
  return {
    id: c.id,
    title: c.title,
    description: c.description,
    startAt: c.start_at,
    endAt: c.end_at,
    isPublic: c.is_public,
    status: contestStatus(c.start_at, c.end_at, now),
  };
}

/** 볼 수 있는 대회 전체(진행 중 → 예정 → 종료, 각각 가까운 순). 대회 수는 많지 않다고 보고 한 번에 읽는다. */
export async function listContests(): Promise<ContestSummary[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("judge_contests")
    .select(CONTEST_COLUMNS)
    .order("start_at", { ascending: false })
    .limit(500);
  if (error) throw new Error(`대회 목록을 불러오지 못했습니다: ${error.message}`);
  const now = new Date();
  const contests = (data ?? []).map((c) => toDetail(c, now));
  const order: Record<ContestStatus, number> = { running: 0, upcoming: 1, ended: 2 };
  return contests.sort((a, b) => {
    if (a.status !== b.status) return order[a.status] - order[b.status];
    // 예정은 곧 시작할 것부터, 나머지는 최근 것부터
    return a.status === "upcoming"
      ? a.startAt.localeCompare(b.startAt)
      : b.startAt.localeCompare(a.startAt);
  });
}

/** 진행 중·곧 시작할 대회(온라인 저지 홈) */
export async function listActiveContests(limit = 3): Promise<ContestSummary[]> {
  return (await listContests()).filter((c) => c.status !== "ended").slice(0, limit);
}

export async function getContest(id: number): Promise<ContestDetail | null> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("judge_contests")
    .select(CONTEST_COLUMNS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(`대회를 불러오지 못했습니다: ${error.message}`);
  return data ? toDetail(data) : null;
}

/** 대회 문제(라벨 순). 시작 전이면 RLS가 빈 목록을 돌려준다(관리자 제외). */
export async function listContestProblems(contestId: number): Promise<ContestProblemItem[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("judge_contest_problems")
    .select("label, problem_id, sort_order, judge_problems(title)")
    .eq("contest_id", contestId)
    .order("sort_order")
    .order("label");
  if (error) throw new Error(`대회 문제를 불러오지 못했습니다: ${error.message}`);
  return (data ?? []).map((p) => ({
    label: p.label,
    problemId: p.problem_id,
    title: p.judge_problems?.title ?? "",
    sortOrder: p.sort_order,
  }));
}

/** 대회 문제 하나(라벨로). 볼 수 없으면 null */
export async function getContestProblem(
  contestId: number,
  label: string,
): Promise<{ item: ContestProblemItem; problem: ProblemDetail } | null> {
  const problems = await listContestProblems(contestId);
  const item = problems.find((p) => p.label === label);
  if (!item) return null;
  const problem = await getProblem(item.problemId);
  return problem ? { item, problem } : null;
}

/** 로그인한 회원이 이 대회 참가자인지(비공개 대회 안내용) */
export async function isContestParticipant(contestId: number): Promise<boolean> {
  const user = await getCurrentUser();
  if (!user) return false;
  const supabase = await createClient();
  const { data } = await supabase
    .from("judge_contest_participants")
    .select("user_id")
    .eq("contest_id", contestId)
    .eq("user_id", user.id)
    .maybeSingle();
  return Boolean(data);
}

/** 스코어보드(시작 전이거나 볼 수 없으면 빈 목록) */
export async function getScoreboard(
  contest: ContestDetail,
  labels: string[],
): Promise<ScoreboardRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("judge_contest_scoreboard", {
    p_contest_id: contest.id,
  });
  if (error) throw new Error(`스코어보드를 불러오지 못했습니다: ${error.message}`);
  return buildScoreboard(
    (data ?? []).map((r) => ({
      userKey: r.user_key,
      nickname: r.nickname,
      isMine: r.is_mine === true,
      label: r.label,
      status: r.status,
      submittedAt: r.submitted_at,
    })),
    labels,
    contest.startAt,
  );
}

/** URL의 대회 번호 */
export function parseContestId(value: string): number | null {
  if (!/^\d{1,15}$/.test(value)) return null;
  const n = Number(value);
  return n > 0 ? n : null;
}

/** URL의 라벨(대문자로 받는다) */
export function parseContestLabel(value: string): string | null {
  const v = decodeURIComponent(value).toUpperCase();
  return /^[A-Z][0-9]?$/.test(v) ? v : null;
}
