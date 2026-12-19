import Link from "next/link";

import type { PopularPost, RecentComment } from "@/lib/board/blog";
import { cn } from "@/lib/utils";

/** 사이드바 카드: 인기 있는 글(번호 순위) */
export function PopularPostsCard({
  posts,
  title = "인기 있는 글",
  className,
}: {
  posts: PopularPost[];
  title?: string;
  className?: string;
}) {
  return (
    <section
      aria-labelledby="popular-heading"
      className={cn("rounded-2xl border bg-card p-5", className)}
    >
      <h2 id="popular-heading" className="mb-3 text-base font-bold">
        {title}
      </h2>
      {posts.length === 0 ? (
        <p className="text-sm text-muted-foreground">아직 글이 없습니다.</p>
      ) : (
        <ol className="flex flex-col gap-1">
          {posts.map((post, i) => (
            <li key={post.id}>
              <Link
                href={post.href}
                className="group -mx-2 flex items-start gap-3 rounded-lg p-2 hover:bg-muted"
              >
                <span
                  aria-hidden
                  className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary"
                >
                  {i + 1}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="line-clamp-2 text-sm font-semibold break-keep group-hover:text-primary">
                    <span className="sr-only">{i + 1}위. </span>
                    {post.title}
                  </span>
                  <span className="text-xs text-muted-foreground">{post.author}</span>
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

/** 사이드바 카드: 최신 댓글 */
export function RecentCommentsCard({ comments }: { comments: RecentComment[] }) {
  return (
    <section aria-labelledby="recent-comments-heading" className="rounded-2xl border bg-card p-5">
      <h2 id="recent-comments-heading" className="mb-3 text-base font-bold">
        최신 댓글
      </h2>
      {comments.length === 0 ? (
        <p className="text-sm text-muted-foreground">아직 댓글이 없습니다.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {comments.map((comment) => (
            <li key={comment.id}>
              <Link
                href={comment.href}
                className="group -mx-2 flex items-start gap-3 rounded-lg p-2 hover:bg-muted"
              >
                <span
                  aria-hidden
                  className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-bold text-muted-foreground group-hover:bg-background"
                >
                  {Array.from(comment.author)[0] ?? "?"}
                </span>
                <span className="flex min-w-0 flex-col gap-0.5">
                  <span className="text-xs font-semibold">{comment.author}</span>
                  <span className="line-clamp-2 text-sm break-keep">{comment.body}</span>
                  <span className="line-clamp-1 text-xs text-muted-foreground">
                    <span className="sr-only">댓글 단 글: </span>
                    {comment.postTitle}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
