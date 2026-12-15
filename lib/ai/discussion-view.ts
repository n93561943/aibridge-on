import "server-only";

import { getCurrentUser } from "@/lib/auth/current-user";
import { type Block, findBlocksByType } from "@/lib/posts/content";
import type { Viewer } from "@/lib/posts/public";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import {
  blockSettingsSchema,
  type BlockSettings,
  discussionOutputSchema,
  type DiscussionTopic,
} from "./discussion-schema";
import { AI_SETTING_KEYS } from "./settings";

/*
 * 차시 화면의 AI 토론 주제 블록 상태(F-09 "화면 동작"). DB 읽기만 하고 Claude는 부르지 않는다.
 * - 대표 공개 주제: 모든 방문자. 서버가 service role로 읽되 주제 내용만 내보낸다(생성자·비용 제외).
 * - 내 마지막 결과: 교사·관리자 본인 세션(RLS)으로 읽는다. 새로고침해도 수업이 끊기지 않게.
 */

export type GeneratedSet = {
  generationId: string;
  topics: DiscussionTopic[];
  isSaved: boolean;
  isFeatured: boolean;
};

export type DiscussionBlockState = {
  blockId: string;
  /** 블록 설정이 잘못됐으면 null(생성 불가, 관리자에게 안내) */
  settings: BlockSettings | null;
  /** 본문 평문이나 키워드가 있어야 생성할 수 있다 */
  hasSource: boolean;
  featured: { generationId: string; topics: DiscussionTopic[] } | null;
  /** 보는 사람(교사 이상)이 이 블록에서 마지막으로 만든 결과 */
  mine: GeneratedSet | null;
};

export type DiscussionPageState = {
  postId: string;
  /** 교사·관리자(활동 중): 생성 버튼을 보여 준다 */
  canGenerate: boolean;
  isAdmin: boolean;
  aiEnabled: boolean;
  blocks: Record<string, DiscussionBlockState>;
};

function topicsOf(output: unknown): DiscussionTopic[] | null {
  const parsed = discussionOutputSchema.safeParse(output);
  return parsed.success && parsed.data.topics.length ? parsed.data.topics : null;
}

/** 본문에 AI 토론 주제 블록이 없으면 null(조회하지 않는다). */
export async function getDiscussionPageState(
  post: { id: string; content: Block[]; contentText: string },
  viewer: Viewer,
): Promise<DiscussionPageState | null> {
  const blockList = findBlocksByType(post.content, "aiDiscussion");
  if (!blockList.length) return null;
  const blockIds = blockList.map((b) => b.id);
  const canGenerate = viewer.canSeeTeacherOnly;
  const admin = createAdminClient();

  const [featuredRows, setting, mineRows] = await Promise.all([
    admin
      .from("ai_generations")
      .select("id, block_id, output")
      .eq("post_id", post.id)
      .eq("is_featured", true)
      .eq("status", "success")
      .in("block_id", blockIds)
      .then((r) => r.data ?? []),
    admin
      .from("site_settings")
      .select("value")
      .eq("key", AI_SETTING_KEYS.enabled)
      .maybeSingle()
      .then((r) => r.data?.value === true),
    canGenerate ? loadMine(post.id, blockIds) : Promise.resolve([]),
  ]);

  const blocks: Record<string, DiscussionBlockState> = {};
  for (const block of blockList) {
    const settings = blockSettingsSchema.safeParse(block.props);
    const featured = featuredRows.find((r) => r.block_id === block.id);
    const featuredTopics = featured ? topicsOf(featured.output) : null;
    const mine = mineRows.find((r) => r.block_id === block.id);
    const mineTopics = mine ? topicsOf(mine.output) : null;
    blocks[block.id] = {
      blockId: block.id,
      settings: settings.success ? settings.data : null,
      hasSource: Boolean(post.contentText.trim() || (settings.success && settings.data.keywords)),
      featured:
        featured && featuredTopics ? { generationId: featured.id, topics: featuredTopics } : null,
      mine:
        mine && mineTopics
          ? {
              generationId: mine.id,
              topics: mineTopics,
              isSaved: mine.is_saved,
              isFeatured: mine.is_featured,
            }
          : null,
    };
  }

  return { postId: post.id, canGenerate, isAdmin: viewer.isAdmin, aiEnabled: setting, blocks };
}

/** 블록마다 본인의 마지막 성공 결과(한 차시의 블록은 몇 개뿐이라 블록별로 1행씩 읽는다) */
async function loadMine(postId: string, blockIds: string[]) {
  const user = await getCurrentUser();
  if (!user) return [];
  const supabase = await createClient();
  const rows = await Promise.all(
    blockIds.map((blockId) =>
      supabase
        .from("ai_generations")
        .select("id, block_id, output, is_saved, is_featured")
        .eq("post_id", postId)
        .eq("user_id", user.id)
        .eq("block_id", blockId)
        .eq("status", "success")
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle()
        .then((r) => r.data),
    ),
  );
  return rows.filter((r) => r !== null);
}

/** 생성·재사용 직후 저장·공개 여부(본인 세션으로 읽는다) */
export async function getGenerationFlags(
  generationId: string,
): Promise<{ isSaved: boolean; isFeatured: boolean }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("ai_generations")
    .select("is_saved, is_featured")
    .eq("id", generationId)
    .maybeSingle();
  return { isSaved: data?.is_saved ?? false, isFeatured: data?.is_featured ?? false };
}
