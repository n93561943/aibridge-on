import Link from "next/link";
import { PenSquare } from "lucide-react";

import { Breadcrumb } from "@/components/layout/breadcrumb";
import { Button } from "@/components/ui/button";
import type { PopularPost, RecentComment } from "@/lib/board/blog";
import type { BoardFeedPage, BoardViewer } from "@/lib/board/feed";
import { menuPath, type MenuNode } from "@/lib/menus/tree";
import { cn } from "@/lib/utils";

import { BlogFeedList } from "./blog-feed-list";
import { PopularPostsCard, RecentCommentsCard } from "./blog-sidebar";

/**
 * 블로그형 게시판 목록(AI소식, F-18): 카테고리 칩 필터 + 글 목록(최신순) + 사이드바(인기 글·최신 댓글).
 * 관리자가 고정한 글은 "공지"로 맨 위에 둔다.
 */
export function BlogFeed({
  menu,
  parent,
  categories,
  category,
  page,
  viewer,
  popular,
  recentComments,
}: {
  menu: MenuNode;
  parent: MenuNode | null;
  categories: string[];
  category: string | null;
  page: BoardFeedPage;
  viewer: BoardViewer;
  popular: PopularPost[];
  recentComments: RecentComment[];
}) {
  const basePath = menuPath(menu, parent)!;
  const chipClass = (active: boolean) =>
    cn(
      "inline-flex rounded-full border px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors",
      active
        ? "border-foreground bg-foreground text-background"
        : "text-muted-foreground hover:bg-muted",
    );

  return (
    <div className="container-site flex max-w-6xl flex-col gap-6 py-8 sm:py-12">
      <Breadcrumb items={[...(parent ? [{ label: parent.title }] : []), { label: menu.title }]} />
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="text-2xl font-bold break-keep sm:text-3xl">{menu.title}</h1>
          <p className="text-sm break-keep text-muted-foreground">
            학생이 알아 두면 좋은 AI 트렌드와 소식
          </p>
        </div>
        {viewer.canWrite && (
          <Button asChild size="lg" className="shrink-0">
            <Link href={`${basePath}/submit`} prefetch={false}>
              <PenSquare aria-hidden />
              글쓰기
            </Link>
          </Button>
        )}
      </header>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-2">
          <nav aria-label="카테고리" className="-mx-4 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
            <ul className="flex gap-2 sm:flex-wrap">
              <li>
                <Link
                  href={basePath}
                  aria-current={category === null ? "page" : undefined}
                  className={chipClass(category === null)}
                  scroll={false}
                >
                  전체
                </Link>
              </li>
              {categories.map((name) => (
                <li key={name}>
                  <Link
                    href={`${basePath}?category=${encodeURIComponent(name)}`}
                    aria-current={category === name ? "page" : undefined}
                    className={chipClass(category === name)}
                    scroll={false}
                  >
                    {name}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <BlogFeedList
            // 카테고리가 바뀌면 목록 상태(불러온 글·커서)를 새로 시작한다.
            key={category ?? ""}
            menuId={menu.id}
            menuTitle={menu.title}
            category={category}
            initialPage={page}
          />
        </div>

        <aside
          aria-label="사이드바"
          className="flex flex-col gap-5 lg:sticky lg:top-20 lg:self-start"
        >
          <PopularPostsCard posts={popular} />
          {menu.board_allow_comments && <RecentCommentsCard comments={recentComments} />}
        </aside>
      </div>
    </div>
  );
}
