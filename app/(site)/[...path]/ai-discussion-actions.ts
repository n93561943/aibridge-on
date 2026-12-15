"use server";

import { z } from "zod";

import { getCurrentUser } from "@/lib/auth/current-user";
import { toUserRole } from "@/lib/auth/roles";
import { createClient } from "@/lib/supabase/server";

/*
 * AI 토론 주제 결과 관리(F-09): 내 보관함 저장(교사 이상, 본인 결과)과 대표 공개(관리자).
 * 권한: 화면(버튼 노출) + 여기(활동 중인 교사·관리자) + DB(RLS: 본인 성공 결과의 is_saved만,
 * ai_set_featured: 관리자만·블록당 1세트 교체).
 */

export type DiscussionActionResult = { ok: true } | { ok: false; message: string };

const idSchema = z.uuid();

async function activeRole() {
  const user = await getCurrentUser();
  if (!user?.profile || user.profile.status !== "active") return null;
  return toUserRole(user.profile.role);
}

/** 내 보관함에 저장·빼기 */
export async function setDiscussionSaved(
  generationId: string,
  saved: boolean,
): Promise<DiscussionActionResult> {
  if (!idSchema.safeParse(generationId).success)
    return { ok: false, message: "잘못된 요청입니다." };
  const role = await activeRole();
  if (role !== "teacher" && role !== "admin") {
    return { ok: false, message: "승인된 교사와 관리자만 저장할 수 있습니다." };
  }
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_generations")
    .update({ is_saved: saved === true })
    .eq("id", generationId)
    .select("id");
  if (error || !data?.length) {
    return { ok: false, message: "저장하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요." };
  }
  return { ok: true };
}

/** 대표 주제로 공개·공개 해제(관리자). 공개하면 그 블록의 이전 대표 주제는 내려간다. */
export async function setDiscussionFeatured(
  generationId: string,
  featured: boolean,
): Promise<DiscussionActionResult> {
  if (!idSchema.safeParse(generationId).success)
    return { ok: false, message: "잘못된 요청입니다." };
  if ((await activeRole()) !== "admin") {
    return { ok: false, message: "관리자만 대표 주제를 공개할 수 있습니다." };
  }
  const supabase = await createClient();
  const { error } = await supabase.rpc("ai_set_featured", {
    p_id: generationId,
    p_featured: featured === true,
  });
  if (error) {
    return {
      ok: false,
      message:
        error.code === "42501" || error.code === "P0002"
          ? error.message
          : "처리하지 못했습니다. 잠시 후 다시 시도해 주세요.",
    };
  }
  return { ok: true };
}
