import "server-only";

import { cache } from "react";

import { postPath, type MenuNode } from "@/lib/menus/tree";
import { createAdminClient } from "@/lib/supabase/admin";

import { rankPopular } from "./popular";

/*
 * 블로그형 게시판(AI소식, F-18) 사이드바: 인기 있는 글·최신 댓글.
 * feed.ts와 같이 service role로 읽되 공개 조건(게시·휴지통 아님·숨김 아님)을 직접 건다.
 * 화면에 내보내는 것은 제목·닉네임·댓글 앞부분뿐이다.
 */

export type PopularPost = {
  id: string;
  title: string;
  href: string;
  author: string;
};

export type RecentComment = {
  id: string;
  author: string;
  body: string;
  postTitle: string;
  href: string;
  createdAt: string;
};

const POPULAR_DAYS = 30;
const CANDIDATES = 50;
const COMMENT_PREVIEW = 80;

async function nicknames(ids: (string | null)[]): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((v): v is string => !!v))];
  if (unique.length === 0) return new Map();
  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("id, nickname")
    .in("id", unique);
  if (error) throw new Error(`작성자 조회 실패: ${error.message}`);
  return new Map(data.map((p) => [p.id, p.nickname]));
}

function publicPosts(menuId: string) {
  return createAdminClient()
    .from("posts")
    .select("id, title, slug, author_id, score, comment_count, created_at")
    .eq("menu_id", menuId)
    .eq("status", "published")
    .is("deleted_at", null)
    .is("hidden_at", null);
}

/** 인기 있는 글: 최근 30일 글을 추천 점수 + 댓글 수 순으로, 모자라면 전체 기간에서 채운다. */
export const getPopularPosts = cache(
  async (menu: MenuNode, parent: MenuNode | null, limit = 5): Promise<PopularPost[]> => {
    const since = new Date(Date.now() - POPULAR_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const [recent, older] = await Promise.all([
      publicPosts(menu.id)
        .gte("created_at", since)
        .order("score", { ascending: false })
        .limit(CANDIDATES),
      publicPosts(menu.id)
        .order("score", { ascending: false })
        .order("comment_count", { ascending: false })
        .limit(CANDIDATES),
    ]);
    if (recent.error) throw new Error(`인기 글 조회 실패: ${recent.error.message}`);
    if (older.error) throw new Error(`인기 글 조회 실패: ${older.error.message}`);
    const toCandidate = (r: (typeof recent.data)[number]) => ({
      ...r,
      commentCount: r.comment_count,
      createdAt: r.created_at,
    });
    const ranked = rankPopular(recent.data.map(toCandidate), older.data.map(toCandidate), limit);
    const authors = await nicknames(ranked.map((r) => r.author_id));
    return ranked.map((r) => ({
      id: r.id,
      title: r.title,
      href: postPath(menu, parent, r.slug),
      author: (r.author_id && authors.get(r.author_id)) || "탈퇴한 회원",
    }));
  },
);

type CommentWithPost = {
  id: string;
  body: string;
  author_id: string | null;
  created_at: string;
  post: { title: string; slug: string } | null;
};

/** 최신 댓글: 보이는 글에 달린 보이는 댓글(숨김·삭제 제외) 최근 5개 */
export const getRecentComments = cache(
  async (menu: MenuNode, parent: MenuNode | null, limit = 5): Promise<RecentComment[]> => {
    const { data, error } = await createAdminClient()
      .from("comments")
      .select(
        "id, body, author_id, created_at, post:posts!inner(title, slug, menu_id, status, deleted_at, hidden_at)",
      )
      .eq("post.menu_id", menu.id)
      .eq("post.status", "published")
      .is("post.deleted_at", null)
      .is("post.hidden_at", null)
      .is("deleted_at", null)
      .is("hidden_at", null)
      .order("created_at", { ascending: false })
      .limit(limit);
    if (error) throw new Error(`최신 댓글 조회 실패: ${error.message}`);
    const rows = data as unknown as CommentWithPost[];
    const authors = await nicknames(rows.map((r) => r.author_id));
    return rows.flatMap((r) => {
      if (!r.post) return [];
      const flat = r.body.replace(/\s+/g, " ").trim();
      return [
        {
          id: r.id,
          author: (r.author_id && authors.get(r.author_id)) || "탈퇴한 회원",
          body: flat.length > COMMENT_PREVIEW ? `${flat.slice(0, COMMENT_PREVIEW)}…` : flat,
          postTitle: r.post.title,
          href: `${postPath(menu, parent, r.post.slug)}#comments`,
          createdAt: r.created_at,
        },
      ];
    });
  },
);
