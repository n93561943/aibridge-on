"use server";

import { z } from "zod";

import { getActiveMember, type WriteAccess } from "@/lib/board/write";
import { isJudgeLanguage } from "@/lib/judge/language";
import { sourceCodeError } from "@/lib/judge/status";
import { createClient } from "@/lib/supabase/server";

/*
 * 코드 제출(F-13). 권한 3중 검사:
 *   화면(제출 폼은 활동 회원에게만) + 여기(활동 회원·입력 검사) + DB(RLS: 활동 회원·볼 수 있는 문제,
 *   트리거: 작성자·결과 컬럼 고정, 10초에 1번)
 * 제출은 PENDING으로 저장만 하고, 채점은 채점 서버(worker/)가 한다.
 * 대회 제출(contestId, F-16): 대회 시간 안·그 대회의 문제·접근 권한을 여기서 먼저 보고,
 * DB(RLS judge_can_submit_contest)가 다시 검사한다.
 */

export type SubmitResult = { ok: true; id: string } | { ok: false; message: string };

const submitAccessMessages: Record<Exclude<WriteAccess, { ok: true }>["reason"], string> = {
  login: "코드를 제출하려면 로그인해 주세요.",
  signup: "가입을 마치면 코드를 제출할 수 있습니다.",
  inactive: "보호자 동의를 기다리거나 이용이 정지된 계정은 코드를 제출할 수 없습니다.",
  role: "코드를 제출할 수 없습니다.",
};

const submitSchema = z.object({
  problemId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
  contestId: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  language: z.string(),
  sourceCode: z.string(),
});

export async function submitSolution(input: z.input<typeof submitSchema>): Promise<SubmitResult> {
  const parsed = submitSchema.safeParse(input);
  if (!parsed.success || !isJudgeLanguage(parsed.data.language)) {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  const { problemId, contestId, language, sourceCode } = parsed.data;

  const member = await getActiveMember();
  if (!member.ok) return { ok: false, message: submitAccessMessages[member.reason] };

  const codeProblem = sourceCodeError(sourceCode);
  if (codeProblem) return { ok: false, message: codeProblem };

  const supabase = await createClient();
  if (contestId !== undefined) {
    // 화면을 연 뒤 대회가 끝났거나 권한이 바뀐 경우를 먼저 알려 준다(최종 판단은 RLS).
    const { data: allowed } = await supabase.rpc("judge_can_submit_contest", {
      p_contest_id: contestId,
      p_problem_id: problemId,
    });
    if (allowed !== true) {
      return { ok: false, message: "대회 시간이 아니거나 이 대회에 제출할 수 없습니다." };
    }
  }
  // 회원은 problem_id·contest_id·language·source_code 컬럼만 넣을 수 있다(컬럼 권한).
  // user_id는 DB 트리거가 auth.uid()로 채우므로 보내지 않는다(생성 타입은 필수로 표시해서 좁혀 넘긴다).
  const row = {
    problem_id: problemId,
    contest_id: contestId ?? null,
    language,
    source_code: sourceCode,
  };
  const { data, error } = await supabase
    .from("judge_submissions")
    .insert(row as typeof row & { user_id: string })
    .select("id")
    .single();

  if (error || !data) {
    // 10초에 1번(P0429: guard_judge_submission_insert)
    if (error?.code === "P0429") return { ok: false, message: error.message };
    // RLS 거부(42501): 그사이 정지됐거나 볼 수 없는 문제
    if (error?.code === "42501") {
      return { ok: false, message: "이 문제에는 제출할 수 없습니다. 새로고침해 주세요." };
    }
    return { ok: false, message: "제출하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  return { ok: true, id: data.id };
}
