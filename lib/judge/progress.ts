import "server-only";

import { cache } from "react";

import { getCurrentUser } from "@/lib/auth/current-user";
import { createClient } from "@/lib/supabase/server";

import { JUDGE_LEVEL_SETTING_KEY, levelForXp, parseThresholds, type LevelInfo } from "./level";

/*
 * 레벨·경험치·랭킹 조회(J5). 사용자 세션으로 읽는다:
 * - 내 경험치(judge_user_stats)·해결 기록(judge_solves): RLS로 본인 것만
 * - 랭킹(judge_ranking)·정답자 수(judge_problem_stats): 닉네임·숫자만 있는 공개 뷰
 */

export const RANKING_PAGE_SIZE = 50;

/** 레벨 기준표(공개 설정). 요청당 한 번만 읽는다. */
export const getLevelThresholds = cache(async (): Promise<number[]> => {
  const supabase = await createClient();
  const { data } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", JUDGE_LEVEL_SETTING_KEY)
    .maybeSingle();
  return parseThresholds(data?.value);
});

export type MyJudgeStats = {
  xp: number;
  solvedCount: number;
  submitCount: number;
  level: LevelInfo;
};

/** 로그인한 회원의 경험치·레벨. 비회원·가입 전이면 null, 기록이 없으면 0으로. 요청당 한 번만 읽는다. */
export const getMyJudgeStats = cache(async (): Promise<MyJudgeStats | null> => {
  const user = await getCurrentUser();
  if (!user?.profile) return null;
  const supabase = await createClient();
  const [{ data }, thresholds] = await Promise.all([
    supabase
      .from("judge_user_stats")
      .select("xp, solved_count, submit_count")
      .eq("user_id", user.id)
      .maybeSingle(),
    getLevelThresholds(),
  ]);
  const xp = data?.xp ?? 0;
  return {
    xp,
    solvedCount: data?.solved_count ?? 0,
    submitCount: data?.submit_count ?? 0,
    level: levelForXp(xp, thresholds),
  };
});

export type RankingRow = {
  rank: number;
  nickname: string;
  xp: number;
  solvedCount: number;
  level: number;
  isMine: boolean;
};

function toRankingRow(
  r: {
    rank: number | null;
    nickname: string | null;
    xp: number | null;
    solved_count: number | null;
    is_mine: boolean | null;
  },
  thresholds: number[],
): RankingRow {
  return {
    rank: r.rank ?? 0,
    nickname: r.nickname ?? "",
    xp: r.xp ?? 0,
    solvedCount: r.solved_count ?? 0,
    level: levelForXp(r.xp ?? 0, thresholds).level,
    isMine: r.is_mine === true,
  };
}

/** 경험치 랭킹(제출 1건 이상, 50명씩). 다음 쪽이 있는지는 한 명 더 읽어서 안다. */
export async function listRanking(page: number): Promise<{ rows: RankingRow[]; hasMore: boolean }> {
  const supabase = await createClient();
  const from = (page - 1) * RANKING_PAGE_SIZE;
  const [{ data, error }, thresholds] = await Promise.all([
    supabase
      .from("judge_ranking")
      .select("rank, nickname, xp, solved_count, is_mine")
      .order("rank", { ascending: true })
      .order("nickname", { ascending: true })
      .range(from, from + RANKING_PAGE_SIZE),
    getLevelThresholds(),
  ]);
  if (error) throw new Error(`랭킹을 불러오지 못했습니다: ${error.message}`);
  const rows = (data ?? []).map((r) => toRankingRow(r, thresholds));
  return { rows: rows.slice(0, RANKING_PAGE_SIZE), hasMore: rows.length > RANKING_PAGE_SIZE };
}

/** 내 순위(랭킹에 없으면 null: 아직 푼 문제가 없거나 활동 회원이 아님) */
export async function getMyRank(): Promise<RankingRow | null> {
  const user = await getCurrentUser();
  if (!user?.profile) return null;
  const supabase = await createClient();
  const [{ data }, thresholds] = await Promise.all([
    supabase
      .from("judge_ranking")
      .select("rank, nickname, xp, solved_count, is_mine")
      .eq("is_mine", true)
      .maybeSingle(),
    getLevelThresholds(),
  ]);
  return data ? toRankingRow(data, thresholds) : null;
}

/** 문제 목록에 붙일 정답자 수와 내 해결 여부 */
export async function getProblemProgress(
  problemIds: number[],
): Promise<{ solvers: Map<number, number>; solvedByMe: Set<number> }> {
  if (problemIds.length === 0) return { solvers: new Map(), solvedByMe: new Set() };
  const supabase = await createClient();
  const user = await getCurrentUser();
  const [{ data: stats }, mine] = await Promise.all([
    supabase
      .from("judge_problem_stats")
      .select("problem_id, solver_count")
      .in("problem_id", problemIds),
    user
      ? supabase
          .from("judge_solves")
          .select("problem_id")
          .eq("user_id", user.id)
          .in("problem_id", problemIds)
      : Promise.resolve({ data: [] as { problem_id: number }[] }),
  ]);
  return {
    solvers: new Map((stats ?? []).map((s) => [s.problem_id!, s.solver_count ?? 0])),
    solvedByMe: new Set((mine.data ?? []).map((s) => s.problem_id)),
  };
}

/**
 * 차시 문서의 저지 링크 블록에 붙일 문제 제목·내 해결 여부(F-17).
 * 공개 문제만(일반 문제 화면과 같은 기준), 해결 여부는 로그인 회원 본인 것만(RLS).
 */
export async function getJudgeProblemInfo(
  problemIds: number[],
): Promise<Record<string, { title: string; solved: boolean }>> {
  if (problemIds.length === 0) return {};
  const supabase = await createClient();
  const user = await getCurrentUser();
  const [{ data: problems }, { data: solves }] = await Promise.all([
    supabase.from("judge_problems").select("id, title").in("id", problemIds).eq("is_public", true),
    user?.profile
      ? supabase
          .from("judge_solves")
          .select("problem_id")
          .eq("user_id", user.id)
          .in("problem_id", problemIds)
      : Promise.resolve({ data: [] as { problem_id: number }[] }),
  ]);
  const solved = new Set((solves ?? []).map((s) => s.problem_id));
  return Object.fromEntries(
    (problems ?? []).map((p) => [String(p.id), { title: p.title, solved: solved.has(p.id) }]),
  );
}
