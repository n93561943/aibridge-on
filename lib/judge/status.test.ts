import { describe, expect, it } from "vitest";

import {
  byteLength,
  formatCodeBytes,
  isPendingStatus,
  isWorkerOnline,
  parseSubmissionId,
  sourceCodeError,
  SOURCE_CODE_MAX_BYTES,
  statusLabels,
  SUBMISSION_STATUSES,
  toSubmissionStatus,
  WORKER_STALE_MS,
} from "./status";

describe("제출 상태", () => {
  it("모든 상태에 한국어 이름이 있다", () => {
    for (const s of SUBMISSION_STATUSES) expect(statusLabels[s]).toBeTruthy();
  });

  it("알 수 없는 값은 채점 오류로 본다", () => {
    expect(toSubmissionStatus("ACCEPTED")).toBe("ACCEPTED");
    expect(toSubmissionStatus("HACKED")).toBe("SYSTEM_ERROR");
    expect(toSubmissionStatus(null)).toBe("SYSTEM_ERROR");
  });

  it("대기·채점 중만 자동 갱신 대상", () => {
    expect(isPendingStatus("PENDING")).toBe(true);
    expect(isPendingStatus("JUDGING")).toBe(true);
    expect(isPendingStatus("ACCEPTED")).toBe(false);
    expect(isPendingStatus("SYSTEM_ERROR")).toBe(false);
  });
});

describe("isWorkerOnline", () => {
  const now = Date.parse("2026-12-17T10:00:00Z");

  it("60초 안의 하트비트면 정상", () => {
    expect(isWorkerOnline(new Date(now - 30_000).toISOString(), now)).toBe(true);
    expect(isWorkerOnline(new Date(now - WORKER_STALE_MS).toISOString(), now)).toBe(true);
  });

  it("60초 넘게 끊기거나 기록이 없으면 점검 중", () => {
    expect(isWorkerOnline(new Date(now - WORKER_STALE_MS - 1).toISOString(), now)).toBe(false);
    expect(isWorkerOnline(null, now)).toBe(false);
    expect(isWorkerOnline("잘못된 값", now)).toBe(false);
  });
});

describe("sourceCodeError", () => {
  it("빈 코드·공백만 있는 코드는 거부", () => {
    expect(sourceCodeError("")).toBe("코드를 입력해 주세요.");
    expect(sourceCodeError("  \n\t")).toBe("코드를 입력해 주세요.");
  });

  it("64KB(바이트 기준)를 넘으면 거부 — 한글은 3바이트", () => {
    expect(sourceCodeError("a".repeat(SOURCE_CODE_MAX_BYTES))).toBeNull();
    expect(sourceCodeError("a".repeat(SOURCE_CODE_MAX_BYTES + 1))).toMatch(/64KB/);
    expect(byteLength("가")).toBe(3);
    expect(sourceCodeError("가".repeat(21846))).toMatch(/64KB/);
  });
});

describe("표시용 함수", () => {
  it("코드 길이", () => {
    expect(formatCodeBytes(512)).toBe("512 B");
    expect(formatCodeBytes(1024)).toBe("1 KB");
    expect(formatCodeBytes(1536)).toBe("1.5 KB");
  });

  it("제출 id는 uuid만", () => {
    expect(parseSubmissionId("0B8F7C2E-1D3A-4C5B-9E6F-7A8B9C0D1E2F")).toBe(
      "0b8f7c2e-1d3a-4c5b-9e6f-7a8b9c0d1e2f",
    );
    expect(parseSubmissionId("1")).toBeNull();
    expect(parseSubmissionId("../x")).toBeNull();
  });
});
