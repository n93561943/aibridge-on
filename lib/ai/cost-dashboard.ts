import "server-only";

import { createClient } from "@/lib/supabase/server";

/** 이번 달 1일 0시(한국 시간)을 절대 시각(ISO)으로. DB ai_kst_month_start()와 같은 경계. */
export function kstMonthStartIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")!.value);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  return new Date(Date.UTC(year, month - 1, 1, 0, 0, 0) - 9 * 60 * 60 * 1000).toISOString();
}

/** 오늘 0시(한국 시간)을 절대 시각(ISO)으로. DB ai_kst_day_start()와 같은 경계. */
export function kstDayStartIso(now = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const year = Number(parts.find((p) => p.type === "year")!.value);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  const day = Number(parts.find((p) => p.type === "day")!.value);
  return new Date(Date.UTC(year, month - 1, day, 0, 0, 0) - 9 * 60 * 60 * 1000).toISOString();
}

export type UsageRow = { user_id: string | null; cost_krw: number; created_at: string };

export type MonthAggregate = {
  monthCostKrw: number;
  monthCount: number;
  todayCount: number;
  byUser: Map<string, { count: number; costKrw: number }>;
};

/** 순수 집계(테스트용). 이번 달 전체·오늘 건수·교사별 비용을 더한다. */
export function aggregateMonth(rows: UsageRow[], todayStartIso: string): MonthAggregate {
  const todayStartMs = new Date(todayStartIso).getTime();
  let monthCostKrw = 0;
  let todayCount = 0;
  const byUser = new Map<string, { count: number; costKrw: number }>();
  for (const row of rows) {
    monthCostKrw += row.cost_krw;
    if (new Date(row.created_at).getTime() >= todayStartMs) todayCount += 1;
    if (!row.user_id) continue;
    const entry = byUser.get(row.user_id) ?? { count: 0, costKrw: 0 };
    entry.count += 1;
    entry.costKrw += row.cost_krw;
    byUser.set(row.user_id, entry);
  }
  return {
    monthCostKrw: Math.round(monthCostKrw * 100) / 100,
    monthCount: rows.length,
    todayCount,
    byUser,
  };
}

export type TeacherUsage = { userId: string; nickname: string; count: number; costKrw: number };

export type AiCostSummary = {
  monthCostKrw: number;
  monthCount: number;
  todayCount: number;
  topTeachers: TeacherUsage[];
};

const TOP_TEACHERS = 5;

/**
 * 관리자 대시보드 "AI 이번 달 비용"(F-09 "비용 관리"): 월별 사용 횟수·비용·교사별 사용량.
 * 생성 기록·프로필 모두 관리자 세션으로 직접 읽는다(RLS "관리자 생성 기록 조회"·"관리자 전체
 * 프로필 조회"). 성공·실패 상관없이 호출 자체를 센다(실패도 Claude API 비용이 들 수 있어서).
 */
export async function getAiCostSummary(): Promise<AiCostSummary> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_generations")
    .select("user_id, cost_krw, created_at")
    .gte("created_at", kstMonthStartIso());
  if (error) throw new Error(`AI 사용 현황 조회 실패: ${error.message}`);

  const agg = aggregateMonth(data ?? [], kstDayStartIso());
  const userIds = [...agg.byUser.keys()];
  const { data: profiles } = userIds.length
    ? await supabase.from("profiles").select("id, nickname").in("id", userIds)
    : { data: [] as { id: string; nickname: string }[] };
  const nicknameById = new Map((profiles ?? []).map((p) => [p.id, p.nickname]));

  const topTeachers = [...agg.byUser.entries()]
    .map(([userId, v]) => ({
      userId,
      nickname: nicknameById.get(userId) ?? "(탈퇴한 회원)",
      count: v.count,
      costKrw: v.costKrw,
    }))
    .sort((a, b) => b.costKrw - a.costKrw)
    .slice(0, TOP_TEACHERS);

  return {
    monthCostKrw: agg.monthCostKrw,
    monthCount: agg.monthCount,
    todayCount: agg.todayCount,
    topTeachers,
  };
}
