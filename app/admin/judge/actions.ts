"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/current-user";
import {
  ADMIN_UPLOAD_MAX_BYTES,
  bulkProblemsSchema,
  formatBulkErrors,
  problemInputSchema,
  toDbProblem,
} from "@/lib/judge/problem-schema";
import { createClient } from "@/lib/supabase/server";

/*
 * 관리자 문제 관리(F-14). 권한 3중 검사:
 *   화면(/admin 레이아웃 requireAdmin) + 여기(requireAdmin·zod) + DB(judge_admin_* 함수의 is_admin·RLS)
 * 저장은 DB 함수 한 번으로 문제·테스트케이스를 한 트랜잭션에 넣는다.
 */

const RETRY = "잠시 후 다시 시도해 주세요.";

export type SaveProblemResult =
  { ok: true; id: number } | { ok: false; message: string; errors?: Record<string, string> };

function dbErrorMessage(error: { code?: string; message: string }, fallback: string): string {
  // 함수가 직접 낸 오류(22023 입력·42501 권한·P0002 없음·23503 삭제 불가)와 check 제약(23514)은 그대로 보여 준다.
  if (["22023", "42501", "P0002", "23503"].includes(error.code ?? "")) return error.message;
  if (error.code === "23514") return "입력 값이 허용 범위를 벗어났습니다.";
  return `${fallback} ${RETRY}`;
}

function revalidateJudge(id?: number) {
  revalidatePath("/admin/judge/problems");
  revalidatePath("/judge/problems");
  if (id) {
    revalidatePath(`/admin/judge/problems/${id}`);
    revalidatePath(`/judge/problems/${id}`);
  }
}

/** 문제 저장. id가 없으면 새로 만든다. */
export async function saveProblem(id: number | null, input: unknown): Promise<SaveProblemResult> {
  await requireAdmin("/admin/judge/problems");
  if (id !== null && !(Number.isInteger(id) && id > 0)) {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  const parsed = problemInputSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) {
      const key = issue.path.map(String).join(".") || "form";
      errors[key] ??= issue.message;
    }
    return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
  }

  const { problem, testCases } = toDbProblem(parsed.data);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("judge_admin_save_problem", {
    p_id: id,
    p_problem: problem,
    p_test_cases: testCases,
  });
  if (error || typeof data !== "number") {
    return { ok: false, message: dbErrorMessage(error ?? { message: "" }, "저장하지 못했습니다.") };
  }
  revalidateJudge(data);
  return { ok: true, id: data };
}

/** 문제 삭제. 제출 기록이 있으면 DB가 거부한다(비공개로 바꾸도록 안내). */
export async function deleteProblem(id: number): Promise<{ ok: boolean; message: string }> {
  await requireAdmin("/admin/judge/problems");
  if (!z.number().int().positive().safeParse(id).success) {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase.from("judge_problems").delete().eq("id", id).select("id");
  if (error) return { ok: false, message: dbErrorMessage(error, "삭제하지 못했습니다.") };
  if (!data?.length) return { ok: false, message: "문제를 찾을 수 없습니다." };
  revalidateJudge(id);
  return { ok: true, message: `${id}번 문제를 삭제했습니다.` };
}

export type BulkUploadState = {
  ok?: boolean;
  message?: string;
  errors?: string[];
};

/** JSON 일괄 업로드(1~200개). 하나라도 틀리면 아무것도 저장하지 않는다. */
export async function bulkUploadProblems(
  _prev: BulkUploadState,
  formData: FormData,
): Promise<BulkUploadState> {
  await requireAdmin("/admin/judge/problems/bulk");
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { message: "JSON 파일을 골라 주세요." };
  if (file.size > ADMIN_UPLOAD_MAX_BYTES) {
    return { message: "파일은 4MB까지 올릴 수 있습니다. 문제를 나눠서 올려 주세요." };
  }

  let json: unknown;
  try {
    json = JSON.parse(await file.text());
  } catch {
    return { message: "JSON 형식이 올바르지 않습니다. 템플릿을 참고해 주세요." };
  }

  const parsed = bulkProblemsSchema.safeParse(json);
  if (!parsed.success) {
    return {
      message: `검사에서 오류가 ${parsed.error.issues.length}개 나왔습니다. 아무 문제도 저장하지 않았습니다.`,
      errors: formatBulkErrors(parsed.error.issues),
    };
  }

  const payload = parsed.data.map((item) => {
    const { problem, testCases } = toDbProblem(item);
    return { ...problem, test_cases: testCases };
  });
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("judge_admin_bulk_create", { p_problems: payload });
  if (error || typeof data !== "number") {
    return { message: dbErrorMessage(error ?? { message: "" }, "저장하지 못했습니다.") };
  }
  revalidateJudge();
  return { ok: true, message: `문제 ${data}개를 추가했습니다.` };
}
