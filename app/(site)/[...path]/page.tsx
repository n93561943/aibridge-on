import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";

import { getDiscussionPageState } from "@/lib/ai/discussion-view";
import { getPopularPosts, getRecentComments } from "@/lib/board/blog";
import { getBoardFeedPage, getBoardViewer } from "@/lib/board/feed";
import { parseFeedOrder } from "@/lib/board/format";
import {
  boardImagePrefix,
  getBoardComments,
  getBoardDetailViewer,
  getBoardPost,
} from "@/lib/board/post";
import { getActiveMember, getOwnBoardPost, getWriteAccess } from "@/lib/board/write";
import { getPublicMenuTree } from "@/lib/menus/queries";
import { menuHref, menuPath, resolveMenuPath } from "@/lib/menus/tree";
import {
  getPreviewPost,
  getPublishedPost,
  getViewer,
  listPublishedPosts,
  type PublicPost,
} from "@/lib/posts/public";
import { collectJudgeProblemIds } from "@/lib/judge/lesson-links";
import { getJudgeProblemInfo } from "@/lib/judge/progress";
import { getOnlineJudgeTemplate } from "@/lib/settings/queries";
import { getAiNewsCategories } from "@/lib/settings/queries";
import { ogImageUrl } from "@/lib/site";

import { BlogFeed } from "./blog-feed";
import { BlogPostView } from "./blog-post-view";
import { BoardFeed } from "./board-feed";
import { BoardPostView } from "./board-post-view";
import { BoardWritePage } from "./board-write-page";
import { PostView } from "./post-view";
import { SeriesList } from "./series-list";

/** 게시판 글쓰기 주소(/메뉴/submit). posts_slug_reserved 제약으로 글 주소에는 쓸 수 없다. */
const BOARD_SUBMIT_SLUG = "submit";

type Props = {
  params: Promise<{ path: string[] }>;
  searchParams: Promise<{ preview?: string; sort?: string; t?: string; category?: string }>;
};

/** 공개 주소 해석. 끝이 /edit인 게시판 글 주소는 본인 글 수정 화면이다. */
async function resolve(path: string[]) {
  const tree = await getPublicMenuTree();
  const segments = path.map(decodeURIComponent);
  const direct = resolveMenuPath(tree, segments);
  if (direct) return { ...direct, edit: false };
  if (segments.at(-1) !== "edit") return null;
  const target = resolveMenuPath(tree, segments.slice(0, -1));
  return target?.postSlug && target.menu.type === "board" ? { ...target, edit: true } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { path } = await params;
  const url = `/${path.map(encodeURIComponent).join("/")}`;
  const resolved = await resolve(path);
  if (!resolved) return {};
  if (!resolved.postSlug) {
    return {
      title: resolved.menu.title,
      openGraph: { title: resolved.menu.title, url, images: [ogImageUrl(resolved.menu.title)] },
    };
  }
  if (resolved.menu.type === "board") {
    if (resolved.edit) return { title: `글 수정 - ${resolved.menu.title}` };
    if (resolved.postSlug === BOARD_SUBMIT_SLUG)
      return { title: `글쓰기 - ${resolved.menu.title}` };
  }
  const post = await getPublishedPost(resolved.menu.id, resolved.postSlug, {
    canSeeTeacherOnly: false,
    isAdmin: false,
  });
  if (!post) return { title: resolved.menu.title };
  const title = `${post.title} - ${resolved.menu.title}`;
  // 교사 전용 블록은 평문에서 이미 빠져 있다.
  const description = post.summary ?? (post.contentText.slice(0, 150) || undefined);
  return {
    title,
    description,
    openGraph: {
      title: post.title,
      description,
      url,
      // 블로그 글은 사이트 Storage에 올린 대표 이미지를 공유 미리보기로 쓴다.
      images: [
        resolved.menu.type === "board" && post.coverImage?.startsWith(boardImagePrefix() ?? "\0")
          ? post.coverImage
          : ogImageUrl(post.title, resolved.menu.title),
      ],
      type: resolved.menu.type === "board" ? "article" : "website",
    },
  };
}

/**
 * 메뉴·글 공개 주소(F-07). /메뉴, /메뉴/글, /그룹/하위메뉴, /그룹/하위메뉴/글.
 * group은 첫 하위 메뉴로, link는 외부 주소로 보낸다. 게시판(board) 목록은 피드(F-08).
 */
export default async function MenuOrPostPage({ params, searchParams }: Props) {
  const [{ path }, { preview, sort, t, category }] = await Promise.all([params, searchParams]);
  const resolved = await resolve(path);
  if (!resolved) notFound();
  const { menu, parent, postSlug, edit } = resolved;

  if (menu.type === "group" || menu.type === "link") {
    if (postSlug) notFound();
    const target = menuHref(menu, parent);
    if (!target) notFound();
    redirect(target.href);
  }

  if (menu.type === "board") {
    const boardPath = menuPath(menu, parent)!;
    const blog = menu.board_layout === "blog";
    const loginFor = (next: string) => redirect(`/login?next=${encodeURIComponent(next)}`);

    if (postSlug === BOARD_SUBMIT_SLUG) {
      const access = await getWriteAccess(menu.id);
      if (!access.ok && access.reason === "login") loginFor(`${boardPath}/${BOARD_SUBMIT_SLUG}`);
      return (
        <BoardWritePage
          menu={menu}
          parent={parent}
          boardPath={boardPath}
          access={access}
          blogCategories={blog ? await getAiNewsCategories() : undefined}
        />
      );
    }
    if (edit && postSlug) {
      // 수정은 글쓰기 등급과 관계없이 작성자 본인이면 된다. 남의 글·없는 글은 404.
      const member = await getActiveMember();
      if (!member.ok && member.reason === "login") loginFor(`${boardPath}/${postSlug}/edit`);
      const post = member.ok ? await getOwnBoardPost(menu.id, postSlug, member.userId) : null;
      if (member.ok && !post) notFound();
      return (
        <BoardWritePage
          menu={menu}
          parent={parent}
          boardPath={boardPath}
          access={member}
          post={post ?? undefined}
          blogCategories={blog ? await getAiNewsCategories() : undefined}
        />
      );
    }
    if (postSlug) {
      const detailViewer = await getBoardDetailViewer();
      const post = await getBoardPost(menu, parent, postSlug, detailViewer);
      const imageUrlPrefix = boardImagePrefix();
      if (!post || !imageUrlPrefix) notFound();
      const comments = await getBoardComments(post.id, detailViewer);
      if (blog) {
        return (
          <BlogPostView
            menu={menu}
            parent={parent}
            post={post}
            comments={comments}
            viewer={detailViewer}
            imageUrlPrefix={imageUrlPrefix}
            popular={await getPopularPosts(menu, parent, 4)}
            now={Date.now()}
          />
        );
      }
      return (
        <BoardPostView
          menu={menu}
          parent={parent}
          post={post}
          comments={comments}
          viewer={detailViewer}
          imageUrlPrefix={imageUrlPrefix}
          now={Date.now()}
        />
      );
    }
    if (blog) {
      const categories = await getAiNewsCategories();
      // 목록에 없는 카테고리 값은 무시하고 전체를 보여 준다.
      const picked = category && categories.includes(category) ? category : null;
      const [page, viewer, popular, recentComments] = await Promise.all([
        getBoardFeedPage(menu, parent, parseFeedOrder("new", "all"), null, new Date(), picked),
        getBoardViewer(menu.id),
        getPopularPosts(menu, parent),
        menu.board_allow_comments ? getRecentComments(menu, parent) : Promise.resolve([]),
      ]);
      return (
        <BlogFeed
          menu={menu}
          parent={parent}
          categories={categories}
          category={picked}
          page={page}
          viewer={viewer}
          popular={popular}
          recentComments={recentComments}
        />
      );
    }
    const order = parseFeedOrder(sort, t);
    const now = new Date();
    const [page, viewer] = await Promise.all([
      getBoardFeedPage(menu, parent, order, null, now),
      getBoardViewer(menu.id),
    ]);
    return (
      <BoardFeed
        menu={menu}
        parent={parent}
        order={order}
        page={page}
        viewer={viewer}
        now={now.getTime()}
      />
    );
  }

  if (!postSlug)
    return <SeriesList menu={menu} parent={parent} posts={await listPublishedPosts(menu.id)} />;

  const viewer = await getViewer();
  const [published, lessons, judgeUrlTemplate] = await Promise.all([
    getPublishedPost(menu.id, postSlug, viewer),
    listPublishedPosts(menu.id),
    getOnlineJudgeTemplate(),
  ]);

  // 관리자 미리보기: ?preview=1이거나, 아직 공개되지 않은 글을 관리자가 열었을 때
  let post: PublicPost | null = published;
  let previewInfo: { status: "draft" | "published" } | null = null;
  if (viewer.isAdmin && (preview === "1" || !published)) {
    const draft = await getPreviewPost(menu.id, postSlug, viewer);
    if (draft) {
      post = draft;
      previewInfo = { status: draft.status };
    }
  }
  if (!post) notFound();
  const [discussion, judgeProblems] = await Promise.all([
    getDiscussionPageState(post, viewer),
    getJudgeProblemInfo(collectJudgeProblemIds(post.content, judgeUrlTemplate)),
  ]);

  return (
    <PostView
      menu={menu}
      parent={parent}
      post={post}
      lessons={lessons}
      judgeUrlTemplate={judgeUrlTemplate}
      judgeProblems={judgeProblems}
      preview={previewInfo}
      editHref={viewer.isAdmin ? `/admin/posts/${post.id}` : null}
      discussion={discussion}
    />
  );
}
