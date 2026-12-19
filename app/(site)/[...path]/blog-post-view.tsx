import { Breadcrumb } from "@/components/layout/breadcrumb";
import { PostContent } from "@/components/content/post-content";
import type { PopularPost } from "@/lib/board/blog";
import type { CommentNode } from "@/lib/board/comment-tree";
import type { BoardDetailViewer, BoardPostDetail } from "@/lib/board/post";
import { menuPath, type MenuNode } from "@/lib/menus/tree";

import { BoardPostActionsBar } from "./board-post-actions-bar";
import { CategoryChip } from "./blog-post-row";
import { PopularPostsCard } from "./blog-sidebar";
import { CommentSection } from "./comment-section";

/** 블로그형 게시판 글 상세(AI소식, F-18): 카테고리·제목·요약·대표 이미지·본문 + 추천·공유·관리 + 댓글 */
export function BlogPostView({
  menu,
  parent,
  post,
  comments,
  viewer,
  imageUrlPrefix,
  popular,
  now,
}: {
  menu: MenuNode;
  parent: MenuNode | null;
  post: BoardPostDetail;
  comments: CommentNode[];
  viewer: BoardDetailViewer;
  imageUrlPrefix: string;
  popular: PopularPost[];
  now: number;
}) {
  const boardPath = menuPath(menu, parent)!;
  const loginHref = `/login?next=${encodeURIComponent(post.href)}`;
  const cover =
    post.coverImage && post.coverImage.startsWith(imageUrlPrefix) ? post.coverImage : null;
  const others = popular.filter((p) => p.id !== post.id).slice(0, 3);

  return (
    <div className="container-site flex max-w-3xl flex-col gap-8 py-8 sm:py-12">
      <Breadcrumb
        items={[
          ...(parent ? [{ label: parent.title }] : []),
          { label: menu.title, href: boardPath },
        ]}
      />
      <article aria-labelledby="post-title" className="flex flex-col gap-6">
        <header className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {post.isPinned && (
              <span className="inline-flex items-center rounded-md bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
                공지
              </span>
            )}
            {post.category && <CategoryChip category={post.category} />}
          </div>
          <h1
            id="post-title"
            className="text-3xl leading-tight font-bold tracking-tight break-keep sm:text-4xl"
          >
            {post.title}
          </h1>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
            <span className="font-medium text-foreground">{post.author}</span>
            <span aria-hidden>·</span>
            <time dateTime={post.createdAt}>
              {new Date(post.createdAt).toLocaleDateString("ko-KR", {
                year: "numeric",
                month: "long",
                day: "numeric",
                timeZone: "Asia/Seoul",
              })}
            </time>
          </p>
          {post.summary && (
            <p className="text-lg leading-relaxed break-keep text-muted-foreground">
              {post.summary}
            </p>
          )}
        </header>

        {cover && (
          // 사이트 Storage에 올린 대표 이미지(주소 앞부분을 확인했다)
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt=""
            className="aspect-[16/10] w-full rounded-2xl border object-cover"
          />
        )}

        {post.content.length > 0 && (
          <PostContent
            blocks={post.content}
            judgeUrlTemplate={null}
            imageUrlPrefix={imageUrlPrefix}
          />
        )}

        <BoardPostActionsBar
          menuId={menu.id}
          post={post}
          allowVotes={menu.board_allow_votes}
          canVote={viewer.isActive}
          isAdmin={viewer.isAdmin}
          loginHref={loginHref}
        />
      </article>

      <hr />

      <CommentSection
        postId={post.id}
        comments={comments}
        commentCount={post.commentCount}
        allowComments={menu.board_allow_comments}
        allowVotes={menu.board_allow_votes}
        viewer={{
          isLoggedIn: viewer.userId !== null,
          isActive: viewer.isActive,
          isAdmin: viewer.isAdmin,
        }}
        loginHref={loginHref}
        now={now}
      />

      {others.length > 0 && <PopularPostsCard posts={others} title={`${menu.title} 인기 글`} />}
    </div>
  );
}
