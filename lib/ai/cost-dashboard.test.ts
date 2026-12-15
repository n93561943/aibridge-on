import { describe, expect, it } from "vitest";

import { aggregateMonth, kstDayStartIso, kstMonthStartIso } from "./cost-dashboard";

describe("AI 비용 대시보드", () => {
  it("월 시작(KST): UTC로 날짜가 넘어가는 경계도 한국 시간 기준 1일 0시", () => {
    // 2026-12-15 10:00 UTC = 2026-12-15 19:00 KST → 이번 달은 12월
    expect(kstMonthStartIso(new Date("2026-12-15T10:00:00Z"))).toBe(
      new Date("2026-11-30T15:00:00Z").toISOString(),
    );
    // 2026-01-01 00:30 UTC = 2026-01-01 09:30 KST → 1월 1일 0시(KST)는 전년도 12/31 15:00 UTC
    expect(kstMonthStartIso(new Date("2026-01-01T00:30:00Z"))).toBe(
      new Date("2025-12-31T15:00:00Z").toISOString(),
    );
  });

  it("일 시작(KST): UTC 날짜와 KST 날짜가 어긋나는 밤 시간대도 KST 기준 0시", () => {
    // 2026-12-14 16:00 UTC = 2026-12-15 01:00 KST → 그 날(12/15) 0시(KST)는 12/14 15:00 UTC
    expect(kstDayStartIso(new Date("2026-12-14T16:00:00Z"))).toBe(
      new Date("2026-12-14T15:00:00Z").toISOString(),
    );
  });

  it("집계: 이번 달 비용 합계·건수, 오늘 건수, 교사별 비용", () => {
    const todayStart = "2026-12-15T00:00:00.000Z";
    const rows = [
      { user_id: "t1", cost_krw: 10, created_at: "2026-12-01T00:00:00+00:00" },
      { user_id: "t1", cost_krw: 15, created_at: "2026-12-15T05:00:00+00:00" },
      { user_id: "t2", cost_krw: 20, created_at: "2026-12-15T06:00:00+00:00" },
      { user_id: null, cost_krw: 5, created_at: "2026-12-10T00:00:00+00:00" },
    ];
    const result = aggregateMonth(rows, todayStart);
    expect(result.monthCostKrw).toBe(50);
    expect(result.monthCount).toBe(4);
    expect(result.todayCount).toBe(2);
    expect(result.byUser.get("t1")).toEqual({ count: 2, costKrw: 25 });
    expect(result.byUser.get("t2")).toEqual({ count: 1, costKrw: 20 });
    expect(result.byUser.has("null")).toBe(false);
  });

  it("집계: 행이 없으면 모두 0", () => {
    const result = aggregateMonth([], kstDayStartIso());
    expect(result).toMatchObject({ monthCostKrw: 0, monthCount: 0, todayCount: 0 });
    expect(result.byUser.size).toBe(0);
  });
});
