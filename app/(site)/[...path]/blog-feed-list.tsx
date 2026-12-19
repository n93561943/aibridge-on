"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { BoardFeedPage } from "@/lib/board/feed";

import { loadMoreBoardPosts } from "./board-actions";
import { BlogPostRow } from "./blog-post-row";

/** 블로그 목록 + 무한 스크롤(최신순). "더 보기" 버튼도 둔다(키보드·보조기기). */
export function BlogFeedList({
  menuId,
  menuTitle,
  category,
  initialPage,
}: {
  menuId: string;
  menuTitle: string;
  category: string | null;
  initialPage: BoardFeedPage;
}) {
  const [posts, setPosts] = useState(initialPage.posts);
  const [cursor, setCursor] = useState(initialPage.nextCursor);
  const [failed, setFailed] = useState(false);
  const [loading, startLoading] = useTransition();
  const sentinel = useRef<HTMLDivElement>(null);
  const inFlight = useRef(false);

  const loadMore = useCallback(() => {
    if (!cursor || inFlight.current) return;
    inFlight.current = true;
    setFailed(false);
    startLoading(async () => {
      try {
        const next = await loadMoreBoardPosts({
          menuId,
          sort: "new",
          period: "all",
          cursor,
          category,
        });
        setPosts((prev) => {
          const seen = new Set(prev.map((p) => p.id));
          return [...prev, ...next.posts.filter((p) => !seen.has(p.id))];
        });
        setCursor(next.nextCursor);
      } catch {
        setFailed(true);
      } finally {
        inFlight.current = false;
      }
    });
  }, [category, cursor, menuId]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !cursor || failed) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) loadMore();
      },
      { rootMargin: "400px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [cursor, failed, loadMore]);

  if (posts.length === 0) {
    return (
      <p className="rounded-xl border border-dashed p-8 text-center text-muted-foreground">
        {category ? "이 카테고리에는 아직 글이 없습니다." : "아직 글이 없습니다."}
      </p>
    );
  }

  return (
    <div className="flex flex-col">
      <ul aria-label={`${menuTitle} 글 목록`} className="flex flex-col divide-y">
        {posts.map((post) => (
          <li key={post.id}>
            <BlogPostRow post={post} />
          </li>
        ))}
      </ul>
      {cursor && (
        <div ref={sentinel} className="flex justify-center py-4">
          <Button variant="outline" onClick={loadMore} disabled={loading}>
            {loading ? "불러오는 중…" : failed ? "다시 불러오기" : "더 보기"}
          </Button>
        </div>
      )}
      {failed && (
        <p role="alert" className="text-center text-sm text-destructive">
          글을 더 불러오지 못했습니다.
        </p>
      )}
    </div>
  );
}
