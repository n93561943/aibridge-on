import "server-only";

import { getPublicMenuTree } from "@/lib/menus/queries";
import { findMenuById, postPath } from "@/lib/menus/tree";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

import {
  type BlockSettings,
  discussionOutputSchema,
  FORMATS,
  LEVELS,
  type DiscussionTopic,
} from "./discussion-schema";

export type SavedDiscussionItem = {
  generationId: string;
  createdAt: string;
  format: BlockSettings["format"] | null;
  level: BlockSettings["level"] | null;
  topics: DiscussionTopic[];
};

export type SavedDiscussionGroup = {
  postId: string | null;
  postTitle: string;
  /** 공개 화면 주소(글이 지금도 공개 상태일 때만) */
  href: string | null;
  items: SavedDiscussionItem[];
};

const FORMAT_SET = new Set<string>(FORMATS);
const LEVEL_SET = new Set<string>(LEVELS);

/**
 * /me/discussions(F-09 "화면 동작"): 교사가 저장한(is_saved) 토론 주제를 차시별로 모아 본다.
 * 생성 기록은 본인 세션으로 읽고(RLS "본인 생성 기록 조회"), 글 제목·주소는 지워진 글도 제목이
 * 보이도록 service role로 따로 읽는다(글이 사라져도 보관함 기록은 남는다 - FK는 set null).
 */
export async function listSavedDiscussionGroups(userId: string): Promise<SavedDiscussionGroup[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("ai_generations")
    .select("id, post_id, input, output, created_at")
    .eq("user_id", userId)
    .eq("is_saved", true)
    .eq("status", "success")
    .order("created_at", { ascending: false });
  if (error) throw new Error(`보관함 조회 실패: ${error.message}`);

  const postIds = [...new Set(data.flatMap((d) => (d.post_id ? [d.post_id] : [])))];
  const [{ data: posts }, tree] = await Promise.all([
    postIds.length
      ? createAdminClient()
          .from("posts")
          .select("id, menu_id, title, slug, status, hidden_at, deleted_at")
          .in("id", postIds)
      : Promise.resolve({ data: [] as never[] }),
    getPublicMenuTree(),
  ]);
  const postById = new Map((posts ?? []).map((p) => [p.id, p]));

  // data는 이미 최신순 → 그룹을 처음 만나는 순서대로 쌓으면 그룹 순서도 최근 활동순이 된다.
  const groups = new Map<string, SavedDiscussionGroup>();
  for (const row of data) {
    const key = row.post_id ?? "none";
    if (!groups.has(key)) {
      const post = row.post_id ? postById.get(row.post_id) : undefined;
      const visible = Boolean(
        post && post.status === "published" && !post.hidden_at && !post.deleted_at && post.menu_id,
      );
      const found = visible && post?.menu_id ? findMenuById(tree, post.menu_id) : null;
      groups.set(key, {
        postId: row.post_id,
        postTitle: post?.title ?? "(삭제된 차시)",
        href: found && post ? postPath(found.menu, found.parent, post.slug) : null,
        items: [],
      });
    }
    const input = (row.input ?? {}) as Record<string, unknown>;
    const format = typeof input.format === "string" && FORMAT_SET.has(input.format)
      ? (input.format as BlockSettings["format"])
      : null;
    const level = typeof input.level === "string" && LEVEL_SET.has(input.level)
      ? (input.level as BlockSettings["level"])
      : null;
    const parsedOutput = discussionOutputSchema.safeParse(row.output);
    groups.get(key)!.items.push({
      generationId: row.id,
      createdAt: row.created_at,
      format,
      level,
      topics: parsedOutput.success ? parsedOutput.data.topics : [],
    });
  }
  return [...groups.values()];
}
