"use server";

import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";

import { aiSettingsFormSchema, aiSettingsRows } from "@/lib/ai/settings";
import { requireAdmin } from "@/lib/auth/current-user";
import { JUDGE_LEVEL_SETTING_KEY, parseThresholdsInput, thresholdsError } from "@/lib/judge/level";
import { POSTS_CACHE_TAG } from "@/lib/posts/public";
import { AI_NEWS_CATEGORIES_SETTING_KEY, parseCategoriesInput } from "@/lib/settings/ai-news";
import { ONLINE_JUDGE_SETTING_KEY } from "@/lib/settings/online-judge";
import {
  BOARD_UPLOAD_LIMIT_SETTING_KEY,
  CONTACT_EMAIL_SETTING_KEY,
  HOME_HERO_SETTING_KEY,
} from "@/lib/settings/queries";
import { createClient } from "@/lib/supabase/server";

export type SettingsState = { ok?: boolean; message?: string; errors?: Record<string, string> };

const settingsSchema = z.object({
  homeHeroText: z.string().trim().max(200, "홈 문구는 200자 이하여야 합니다."),
  onlineJudgeUrl: z
    .string()
    .trim()
    .max(300, "주소가 너무 깁니다.")
    .refine(
      (v) =>
        v === "" || ((/^https?:\/\/\S+$/.test(v) || /^\/(?!\/)\S*$/.test(v)) && v.includes("{id}")),
      {
        message:
          "문제 번호 자리 {id}가 들어간 주소를 입력해 주세요. 예: /judge/problems/{id} 또는 https://judge.example.com/problem/{id}",
      },
    ),
  boardUploadLimit: z.coerce
    .number({ error: "0~1000 사이 정수를 입력해 주세요." })
    .int("0~1000 사이 정수를 입력해 주세요.")
    .min(0, "0~1000 사이 정수를 입력해 주세요.")
    .max(1000, "0~1000 사이 정수를 입력해 주세요."),
  contactEmail: z
    .string()
    .trim()
    .max(200, "이메일이 너무 깁니다.")
    .refine((v) => v === "" || z.email().safeParse(v).success, {
      message: "올바른 이메일 주소를 입력해 주세요.",
    }),
});

/** 사이트 설정 저장(/admin/settings). 비운 값은 설정을 지워 기본 동작(부제·"준비 중")으로 돌린다. */
export async function saveSettings(
  _prev: SettingsState,
  formData: FormData,
): Promise<SettingsState> {
  await requireAdmin("/admin/settings");
  const parsed = settingsSchema.safeParse({
    homeHeroText: formData.get("homeHeroText") ?? "",
    onlineJudgeUrl: formData.get("onlineJudgeUrl") ?? "",
    boardUploadLimit: formData.get("boardUploadLimit") || undefined,
    contactEmail: formData.get("contactEmail") ?? "",
  });
  // 레벨 기준표: "0, 30, 80, …" → 숫자 배열. 비우면 기본 기준표로 되돌린다(설정 삭제).
  const thresholdsText = String(formData.get("levelThresholds") ?? "").trim();
  const thresholds = thresholdsText ? parseThresholdsInput(thresholdsText) : null;
  const thresholdsMessage = thresholdsText
    ? thresholds
      ? thresholdsError(thresholds)
      : "쉼표로 나눈 0 이상의 정수로 넣어 주세요. 예: 0, 30, 80, 160"
    : null;
  const ai = aiSettingsFormSchema.safeParse({
    aiEnabled: formData.get("aiEnabled"),
    aiMonthlyBudgetKrw: formData.get("aiMonthlyBudgetKrw") || undefined,
    usdKrwRate: formData.get("usdKrwRate") || undefined,
    aiDailyLimitTeacher: formData.get("aiDailyLimitTeacher") || undefined,
    aiDailyLimitAdmin: formData.get("aiDailyLimitAdmin") || undefined,
  });
  // AI소식 카테고리: 한 줄에 하나. 비울 수 없다(글쓰기에 고를 목록이 있어야 한다).
  const categories = parseCategoriesInput(String(formData.get("aiNewsCategories") ?? ""));
  if (!parsed.success || !ai.success || thresholdsMessage || !categories.ok) {
    const errors: Record<string, string> = {};
    for (const issue of [...(parsed.error?.issues ?? []), ...(ai.error?.issues ?? [])]) {
      errors[String(issue.path[0])] ??= issue.message;
    }
    if (thresholdsMessage) errors.levelThresholds = thresholdsMessage;
    if (!categories.ok) errors.aiNewsCategories = categories.message;
    return { errors };
  }

  const supabase = await createClient();
  for (const [key, value] of [
    [HOME_HERO_SETTING_KEY, parsed.data.homeHeroText],
    [ONLINE_JUDGE_SETTING_KEY, parsed.data.onlineJudgeUrl],
    [CONTACT_EMAIL_SETTING_KEY, parsed.data.contactEmail],
  ] as const) {
    const { error } = value
      ? await supabase.from("site_settings").upsert({ key, value })
      : await supabase.from("site_settings").delete().eq("key", key);
    if (error) return { message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  }
  const { error: limitError } = await supabase
    .from("site_settings")
    .upsert({ key: BOARD_UPLOAD_LIMIT_SETTING_KEY, value: parsed.data.boardUploadLimit });
  if (limitError) return { message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  const { error: levelError } = thresholds
    ? await supabase
        .from("site_settings")
        .upsert({ key: JUDGE_LEVEL_SETTING_KEY, value: thresholds })
    : await supabase.from("site_settings").delete().eq("key", JUDGE_LEVEL_SETTING_KEY);
  if (levelError) return { message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  const { error: categoryError } = await supabase
    .from("site_settings")
    .upsert({ key: AI_NEWS_CATEGORIES_SETTING_KEY, value: categories.categories });
  if (categoryError) return { message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };
  const { error: aiError } = await supabase.from("site_settings").upsert(aiSettingsRows(ai.data));
  if (aiError) return { message: "저장하지 못했습니다. 잠시 후 다시 시도해 주세요." };

  revalidateTag(POSTS_CACHE_TAG);
  revalidatePath("/", "layout");
  return { ok: true, message: "설정을 저장했습니다. 사이트에 바로 반영됩니다." };
}
