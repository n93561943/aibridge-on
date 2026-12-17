// judge_claim_next()가 돌려준 jsonb를 채점 작업으로 바꾼다. 모양이 다르면 Error를 던진다(→ SYSTEM_ERROR).

import { isJudgeLanguage } from "../../lib/judge/language";
import type { JudgeJob, JudgeTestCase } from "../../lib/judge/verdict";

export type ClaimedJob = JudgeJob & { id: string; problemId: number };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function positiveInt(value: unknown, name: string): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} 값이 올바르지 않습니다.`);
  }
  return value;
}

/** 제출 id만이라도 읽는다(나머지가 깨져 있어도 SYSTEM_ERROR로 끝낼 수 있게). */
export function claimedId(payload: unknown): string | null {
  if (isRecord(payload) && typeof payload.id === "string" && UUID.test(payload.id)) {
    return payload.id;
  }
  return null;
}

export function parseClaim(payload: unknown): ClaimedJob {
  if (!isRecord(payload)) throw new Error("채점 작업 형식이 올바르지 않습니다.");
  const id = claimedId(payload);
  if (!id) throw new Error("제출 id가 올바르지 않습니다.");
  if (!isJudgeLanguage(payload.language)) {
    throw new Error(`지원하지 않는 언어입니다: ${String(payload.language)}`);
  }
  if (typeof payload.source_code !== "string") throw new Error("소스 코드가 없습니다.");
  if (!Array.isArray(payload.test_cases)) throw new Error("테스트케이스 목록이 없습니다.");

  const testCases: JudgeTestCase[] = payload.test_cases.map((item, index) => {
    if (
      !isRecord(item) ||
      typeof item.input !== "string" ||
      typeof item.expected_output !== "string" ||
      typeof item.is_sample !== "boolean"
    ) {
      throw new Error(`테스트케이스 ${index + 1}의 형식이 올바르지 않습니다.`);
    }
    return { input: item.input, expected_output: item.expected_output, is_sample: item.is_sample };
  });

  return {
    id,
    problemId: positiveInt(payload.problem_id, "problem_id"),
    language: payload.language,
    sourceCode: payload.source_code,
    timeLimitMs: positiveInt(payload.time_limit_ms, "time_limit_ms"),
    memoryLimitKb: positiveInt(payload.memory_limit_kb, "memory_limit_kb"),
    testCases,
  };
}
