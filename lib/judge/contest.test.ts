import { describe, expect, it } from "vitest";

import {
  contestInputSchema,
  contestStatus,
  formatDuration,
  nextContestLabel,
  parseKstInputValue,
  toKstInputValue,
} from "./contest";

describe("contestStatus", () => {
  const start = "2026-12-18T01:00:00Z";
  const end = "2026-12-18T03:00:00Z";
  it("시작 전·시작 순간·종료 직전·종료 순간", () => {
    expect(contestStatus(start, end, new Date("2026-12-18T00:59:59Z"))).toBe("upcoming");
    expect(contestStatus(start, end, new Date(start))).toBe("running");
    expect(contestStatus(start, end, new Date("2026-12-18T02:59:59Z"))).toBe("running");
    expect(contestStatus(start, end, new Date(end))).toBe("ended");
  });
});

describe("한국 시간 입력 변환", () => {
  it("datetime-local(한국 시간) ↔ UTC", () => {
    expect(parseKstInputValue("2026-12-18T10:00")).toBe("2026-12-18T01:00:00.000Z");
    expect(parseKstInputValue("2026-01-01T08:30")).toBe("2025-12-31T23:30:00.000Z");
    expect(toKstInputValue("2026-12-18T01:00:00Z")).toBe("2026-12-18T10:00");
  });

  it("틀린 형식·없는 날짜는 null", () => {
    expect(parseKstInputValue("")).toBeNull();
    expect(parseKstInputValue("2026-02-30T10:00")).toBeNull();
    expect(parseKstInputValue("2026-12-18 10:00")).toBeNull();
    expect(parseKstInputValue("2026-12-18T24:00")).toBeNull();
  });
});

describe("contestInputSchema", () => {
  const base = { title: "겨울 대회", description: "", isPublic: true };

  it("올바른 입력은 UTC ISO로 바꾼다", () => {
    const r = contestInputSchema.safeParse({
      ...base,
      startAt: "2026-12-20T10:00",
      endAt: "2026-12-20T12:00",
    });
    expect(r.success && r.data).toMatchObject({
      startAt: "2026-12-20T01:00:00.000Z",
      endAt: "2026-12-20T03:00:00.000Z",
    });
  });

  it("종료가 시작보다 앞서거나 같으면, 31일을 넘으면 거부", () => {
    const same = contestInputSchema.safeParse({
      ...base,
      startAt: "2026-12-20T10:00",
      endAt: "2026-12-20T10:00",
    });
    expect(same.success).toBe(false);
    expect(same.error?.issues[0]).toMatchObject({
      path: ["endAt"],
      message: "종료: 시작보다 뒤여야 합니다.",
    });
    const long = contestInputSchema.safeParse({
      ...base,
      startAt: "2026-12-01T10:00",
      endAt: "2027-01-02T10:00",
    });
    expect(long.error?.issues[0].message).toMatch(/31일/);
  });

  it("빈 제목·빈 시각", () => {
    const r = contestInputSchema.safeParse({ ...base, title: " ", startAt: "", endAt: "" });
    const paths = r.error?.issues.map((i) => i.path[0]);
    expect(paths).toContain("title");
  });
});

describe("기타", () => {
  it("formatDuration", () => {
    expect(formatDuration("2026-12-18T01:00:00Z", "2026-12-18T03:30:00Z")).toBe("2시간 30분");
    expect(formatDuration("2026-12-18T01:00:00Z", "2026-12-20T01:00:00Z")).toBe("2일");
  });

  it("nextContestLabel", () => {
    expect(nextContestLabel([])).toBe("A");
    expect(nextContestLabel(["A", "C"])).toBe("B");
  });
});
