"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireAdmin } from "@/lib/auth/current-user";
import { CONTEST_LABEL_PATTERN, contestInputSchema } from "@/lib/judge/contest";
import { createClient } from "@/lib/supabase/server";

/*
 * 관리자 대회 관리(F-16). 권한 3중 검사:
 *   화면(/admin 레이아웃 requireAdmin) + 여기(requireAdmin·zod) + DB(RLS 관리자 정책·삭제 보호 트리거)
 */

const RETRY = "잠시 후 다시 시도해 주세요.";
const PATH = "/admin/judge/contests";

export type ActionResult = { ok: true; message?: string } | { ok: false; message: string };
export type SaveContestResult =
  { ok: true; id: number } | { ok: false; message: string; errors?: Record<string, string> };

const idSchema = z.number().int().positive().max(Number.MAX_SAFE_INTEGER);

function dbErrorMessage(error: { code?: string; message: string }, fallback: string): string {
  // 트리거가 낸 한국어 오류(23503 삭제 불가)는 그대로, 겹침(23505)·범위(23514)는 풀어서 알려 준다.
  if (error.code === "23503" && /[가-힣]/.test(error.message)) return error.message;
  if (error.code === "23503") return "연결된 기록이 있어 처리할 수 없습니다.";
  if (error.code === "23505") return "이미 같은 라벨이나 같은 문제가 대회에 있습니다.";
  if (error.code === "23514") return "입력 값이 허용 범위를 벗어났습니다.";
  return `${fallback} ${RETRY}`;
}

function revalidateContest(id?: number) {
  revalidatePath(PATH);
  revalidatePath("/judge/contests");
  revalidatePath("/judge");
  if (id) {
    revalidatePath(`${PATH}/${id}`);
    revalidatePath(`/judge/contests/${id}`, "layout");
  }
}

/** 대회 저장. id가 없으면 새로 만든다. 시간은 한국 시간 datetime-local 값으로 받는다. */
export async function saveContest(id: number | null, input: unknown): Promise<SaveContestResult> {
  await requireAdmin(PATH);
  if (id !== null && !idSchema.safeParse(id).success) {
    return { ok: false, message: "잘못된 요청입니다." };
  }
  const parsed = contestInputSchema.safeParse(input);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues)
      errors[String(issue.path[0] ?? "form")] ??= issue.message;
    return { ok: false, message: "입력 내용을 확인해 주세요.", errors };
  }
  const row = {
    title: parsed.data.title,
    description: parsed.data.description,
    start_at: parsed.data.startAt,
    end_at: parsed.data.endAt,
    is_public: parsed.data.isPublic,
  };
  const supabase = await createClient();
  const { data, error } =
    id === null
      ? await supabase.from("judge_contests").insert(row).select("id").single()
      : await supabase.from("judge_contests").update(row).eq("id", id).select("id").maybeSingle();
  if (error) return { ok: false, message: dbErrorMessage(error, "저장하지 못했습니다.") };
  if (!data) return { ok: false, message: "대회를 찾을 수 없습니다." };
  revalidateContest(data.id);
  return { ok: true, id: data.id };
}

/** 대회 삭제. 제출 기록이 있으면 DB가 거부한다(비공개로 바꾸도록 안내). */
export async function deleteContest(id: number): Promise<ActionResult> {
  await requireAdmin(PATH);
  if (!idSchema.safeParse(id).success) return { ok: false, message: "잘못된 요청입니다." };
  const supabase = await createClient();
  const { data, error } = await supabase.from("judge_contests").delete().eq("id", id).select("id");
  if (error) return { ok: false, message: dbErrorMessage(error, "삭제하지 못했습니다.") };
  if (!data?.length) return { ok: false, message: "대회를 찾을 수 없습니다." };
  revalidateContest();
  return { ok: true };
}

const addProblemSchema = z.object({
  contestId: idSchema,
  problemId: idSchema,
  label: z
    .string()
    .trim()
    .toUpperCase()
    .regex(CONTEST_LABEL_PATTERN, "라벨은 A~Z(필요하면 숫자 한 자리, 예: A1)로 써 주세요."),
});

/** 대회에 문제 넣기. 대회 전용으로 쓰려면 문제를 비공개로 두면 된다. */
export async function addContestProblem(input: unknown): Promise<ActionResult> {
  await requireAdmin(PATH);
  const parsed = addProblemSchema.safeParse(input);
  if (!parsed.success) {
    const labelIssue = parsed.error.issues.find((i) => i.path[0] === "label");
    return { ok: false, message: labelIssue?.message ?? "문제 번호와 라벨을 확인해 주세요." };
  }
  const { contestId, problemId, label } = parsed.data;
  const supabase = await createClient();
  const [{ data: problem }, { data: last }] = await Promise.all([
    supabase.from("judge_problems").select("id").eq("id", problemId).maybeSingle(),
    supabase
      .from("judge_contest_problems")
      .select("sort_order")
      .eq("contest_id", contestId)
      .order("sort_order", { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  if (!problem) return { ok: false, message: `${problemId}번 문제가 없습니다.` };
  const { error } = await supabase.from("judge_contest_problems").insert({
    contest_id: contestId,
    problem_id: problemId,
    label,
    sort_order: (last?.sort_order ?? -1) + 1,
  });
  if (error) return { ok: false, message: dbErrorMessage(error, "문제를 넣지 못했습니다.") };
  revalidateContest(contestId);
  return { ok: true, message: `${label}번에 ${problemId}번 문제를 넣었습니다.` };
}

const labelRefSchema = z.object({
  contestId: idSchema,
  label: z.string().regex(CONTEST_LABEL_PATTERN),
});

/** 대회에서 문제 빼기. 그 대회에서 그 문제로 낸 제출이 있으면 DB가 거부한다. */
export async function removeContestProblem(input: unknown): Promise<ActionResult> {
  await requireAdmin(PATH);
  const parsed = labelRefSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "잘못된 요청입니다." };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("judge_contest_problems")
    .delete()
    .eq("contest_id", parsed.data.contestId)
    .eq("label", parsed.data.label)
    .select("label");
  if (error) return { ok: false, message: dbErrorMessage(error, "문제를 빼지 못했습니다.") };
  if (!data?.length) return { ok: false, message: "대회 문제를 찾을 수 없습니다." };
  revalidateContest(parsed.data.contestId);
  return { ok: true };
}

const reorderSchema = z.object({
  contestId: idSchema,
  labels: z.array(z.string().regex(CONTEST_LABEL_PATTERN)).min(1).max(100),
});

/** 대회 문제 순서 저장(라벨 목록 순서대로 sort_order = 0, 1, 2, …) */
export async function reorderContestProblems(input: unknown): Promise<ActionResult> {
  await requireAdmin(PATH);
  const parsed = reorderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "잘못된 요청입니다." };
  const { contestId, labels } = parsed.data;
  const supabase = await createClient();
  for (const [index, label] of labels.entries()) {
    const { error } = await supabase
      .from("judge_contest_problems")
      .update({ sort_order: index })
      .eq("contest_id", contestId)
      .eq("label", label);
    if (error) return { ok: false, message: dbErrorMessage(error, "순서를 저장하지 못했습니다.") };
  }
  revalidateContest(contestId);
  return { ok: true };
}

const addParticipantSchema = z.object({
  contestId: idSchema,
  query: z.string().trim().min(2, "닉네임이나 이메일을 입력해 주세요.").max(200),
});

/** 참가자 추가: 이메일(정확히) 또는 닉네임(정확히)으로 찾는다. 닉네임이 겹치면 이메일로 받는다. */
export async function addContestParticipant(input: unknown): Promise<ActionResult> {
  await requireAdmin(PATH);
  const parsed = addParticipantSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, message: parsed.error.issues[0]?.message ?? "잘못된 요청입니다." };
  }
  const { contestId, query } = parsed.data;
  const supabase = await createClient();
  const column = query.includes("@") ? "email" : "nickname";
  const { data: found, error: findError } = await supabase
    .from("profiles")
    .select("id, nickname")
    .eq(column, column === "email" ? query.toLowerCase() : query)
    .limit(2);
  if (findError) return { ok: false, message: `회원을 찾지 못했습니다. ${RETRY}` };
  if (!found?.length) {
    return {
      ok: false,
      message: `'${query}' ${column === "email" ? "이메일" : "닉네임"}의 회원이 없습니다.`,
    };
  }
  if (found.length > 1) {
    return { ok: false, message: "같은 닉네임의 회원이 여러 명입니다. 이메일로 추가해 주세요." };
  }
  const { error } = await supabase
    .from("judge_contest_participants")
    .insert({ contest_id: contestId, user_id: found[0].id });
  if (error?.code === "23505")
    return { ok: false, message: `${found[0].nickname} 님은 이미 참가자입니다.` };
  if (error) return { ok: false, message: dbErrorMessage(error, "참가자를 넣지 못했습니다.") };
  revalidateContest(contestId);
  return { ok: true, message: `${found[0].nickname} 님을 참가자로 넣었습니다.` };
}

const participantRefSchema = z.object({ contestId: idSchema, userId: z.uuid() });

/** 참가자 빼기(이미 낸 제출은 남는다) */
export async function removeContestParticipant(input: unknown): Promise<ActionResult> {
  await requireAdmin(PATH);
  const parsed = participantRefSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: "잘못된 요청입니다." };
  const supabase = await createClient();
  const { error } = await supabase
    .from("judge_contest_participants")
    .delete()
    .eq("contest_id", parsed.data.contestId)
    .eq("user_id", parsed.data.userId);
  if (error) return { ok: false, message: dbErrorMessage(error, "참가자를 빼지 못했습니다.") };
  revalidateContest(parsed.data.contestId);
  return { ok: true };
}
