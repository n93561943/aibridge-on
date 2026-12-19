import Link from "next/link";

import type { BoardPostCard } from "@/lib/board/feed";
import { categoryChipClass, categoryPlaceholderClass } from "@/lib/settings/ai-news";
import { cn } from "@/lib/utils";

/** 카테고리 칩(블로그형 게시판) */
export function CategoryChip({ category, className }: { category: string; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold",
        categoryChipClass(category),
        className,
      )}
    >
      {category}
    </span>
  );
}

/** 썸네일: 이미지가 없으면 카테고리 색 자리표시 */
export function BlogThumbnail({
  url,
  category,
  className,
}: {
  url: string | null;
  category: string | null;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "aspect-[16/10] overflow-hidden rounded-xl bg-gradient-to-br",
        categoryPlaceholderClass(category),
        className,
      )}
    >
      {url ? (
        // Storage 공개 주소의 이미지. 크기를 미리 알 수 없어 next/image 대신 img를 쓴다.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          loading="lazy"
          decoding="async"
          className="size-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      ) : (
        <div className="flex size-full items-center justify-center" aria-hidden>
          <span className="text-2xl font-black tracking-tight text-foreground/15 sm:text-3xl">
            AI
          </span>
        </div>
      )}
    </div>
  );
}

/**
 * 블로그 목록 한 줄(F-18, 참고: 기술 블로그 목록).
 * 왼쪽: 카테고리·작성자 칩, 제목, 요약 2줄 / 오른쪽: 썸네일. 390px에서는 썸네일이 위로 올라간다.
 */
export function BlogPostRow({ post }: { post: BoardPostCard }) {
  return (
    <article className="group relative flex flex-col-reverse gap-3 py-6 sm:flex-row sm:items-center sm:gap-6">
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {post.isPinned && (
            <span className="inline-flex items-center rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
              공지
            </span>
          )}
          {post.category && <CategoryChip category={post.category} />}
          <span className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-medium text-neutral-700 dark:text-neutral-300">
            {post.author}
          </span>
        </div>
        <h2 className="line-clamp-2 text-lg font-bold break-keep sm:text-xl">
          <Link
            href={post.href}
            className="group-hover:text-primary after:absolute after:inset-0 focus-visible:outline-none"
          >
            {post.title}
          </Link>
        </h2>
        {post.summary && (
          <p className="line-clamp-2 text-sm leading-relaxed break-keep text-muted-foreground sm:text-[15px]">
            {post.summary}
          </p>
        )}
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <time dateTime={post.createdAt}>
            {new Date(post.createdAt).toLocaleDateString("ko-KR", {
              year: "numeric",
              month: "long",
              day: "numeric",
              timeZone: "Asia/Seoul",
            })}
          </time>
          {post.commentCount > 0 && (
            <>
              <span aria-hidden>·</span>
              <span>댓글 {post.commentCount}</span>
            </>
          )}
        </p>
      </div>
      <BlogThumbnail
        url={post.thumbnailUrl}
        category={post.category}
        className="w-full shrink-0 sm:w-56 lg:w-60"
      />
    </article>
  );
}
