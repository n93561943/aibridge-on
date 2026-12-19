import {
  ArrowRightIcon,
  BookOpenIcon,
  ExternalLinkIcon,
  FolderIcon,
  MegaphoneIcon,
} from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { type BoardPostCard, getBoardFeedPage } from "@/lib/board/feed";
import { parseFeedOrder } from "@/lib/board/format";
import { getPublicMenuTree } from "@/lib/menus/queries";
import { menuHref, type MenuNode, postPath } from "@/lib/menus/tree";
import { listRecentPublished, type RecentPost } from "@/lib/posts/public";
import { getHomeHeroText } from "@/lib/settings/queries";
import { bridgeStages, type BridgeStageKey, siteConfig } from "@/lib/site";
import { cn } from "@/lib/utils";

import { BlogThumbnail, CategoryChip } from "./[...path]/blog-post-row";

const stageColor: Record<BridgeStageKey, string> = {
  literacy: "bg-stage-literacy text-stage-literacy-foreground",
  usage: "bg-stage-usage text-stage-usage-foreground",
  coding: "bg-stage-coding text-stage-coding-foreground",
  project: "bg-stage-project text-stage-project-foreground",
};

const RECENT_LESSONS = 6;
const RECENT_NEWS = 3;
/** listRecentPublished에 주는 조회 개수. 통계 수치가 이 값에 닿으면 "+"를 붙인다(정확한 전체 집계는 아님). */
const RECENT_FETCH_LIMIT = 60;

/** 홈 히어로의 간단 통계 한 칸 */
function Stat({ value, label }: { value: string | number; label: string }) {
  return (
    <div className="flex flex-col">
      <dt className="order-2 text-sm text-muted-foreground">{label}</dt>
      <dd className="order-1 text-2xl font-bold tabular-nums">{value}</dd>
    </div>
  );
}

function dateLabel(iso: string | null) {
  return iso
    ? new Date(iso).toLocaleDateString("ko-KR", {
        month: "long",
        day: "numeric",
        timeZone: "Asia/Seoul",
      })
    : "";
}

/** 홈(F-11): 로고·부제, AI Bridge 모델, 메뉴 바로가기, 최근 공개 자료 6개, 최근 AI소식 3개(F-18) */
export default async function HomePage() {
  const [tree, recent, heroText] = await Promise.all([
    getPublicMenuTree(),
    listRecentPublished(RECENT_FETCH_LIMIT).catch(() => [] as RecentPost[]),
    getHomeHeroText(),
  ]);

  // 공개 메뉴(상위 그룹까지 활성)의 글만, 메뉴 종류별로 나눈다.
  const menus = new Map<string, { menu: MenuNode; parent: MenuNode | null }>();
  for (const node of tree) {
    menus.set(node.id, { menu: node, parent: null });
    for (const child of node.children)
      if (child.is_active) menus.set(child.id, { menu: child, parent: node });
  }
  const withMenu = recent.flatMap((post) => {
    const m = menus.get(post.menuId);
    return m ? [{ post, ...m }] : [];
  });
  const lessonsAll = withMenu.filter((x) => x.menu.type === "series");
  const lessons = lessonsAll.slice(0, RECENT_LESSONS);
  // 블로그형 게시판(AI소식)의 최근 글. 블로그형 게시판이 없으면 영역을 숨긴다.
  const blogMenu = [...menus.values()].find(
    (m) => m.menu.type === "board" && m.menu.board_layout === "blog",
  );
  const newsAll = blogMenu ? withMenu.filter((x) => x.menu.id === blogMenu.menu.id) : [];
  const news: BoardPostCard[] = blogMenu
    ? await getBoardFeedPage(blogMenu.menu, blogMenu.parent, parseFeedOrder("new", "all"), null)
        .then((page) => page.posts.filter((p) => !p.isPinned).slice(0, RECENT_NEWS))
        .catch(() => [])
    : [];

  const cards = tree.flatMap((node) => {
    const target = menuHref(node);
    return target ? [{ node, ...target }] : [];
  });
  const heroCta = cards.find((c) => !c.external);
  const countLabel = (n: number) => (n >= RECENT_FETCH_LIMIT ? `${n}+` : `${n}`);

  return (
    <div className="container-site flex flex-col gap-14 py-12 sm:py-20">
      <section className="relative -mx-4 overflow-hidden rounded-3xl border bg-gradient-to-br from-brand/12 via-background to-stage-coding/10 px-6 py-12 sm:mx-0 sm:px-12 sm:py-20">
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 -z-10 size-full [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)] opacity-[0.07]"
        >
          <pattern id="home-hero-dots" width="24" height="24" patternUnits="userSpaceOnUse">
            <circle cx="2" cy="2" r="2" className="fill-brand" />
          </pattern>
          <rect width="100%" height="100%" fill="url(#home-hero-dots)" />
        </svg>
        <div className="relative flex flex-col gap-5">
          <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">
            AI Bridge<span className="text-brand">:ON</span>
          </h1>
          <p className="max-w-2xl text-lg break-keep whitespace-pre-line text-muted-foreground sm:text-xl">
            {heroText ?? siteConfig.tagline}
          </p>
          {heroCta && (
            <div className="flex flex-wrap gap-3 pt-1">
              <Button asChild size="lg">
                <Link href={heroCta.href}>
                  자료 보러가기
                  <ArrowRightIcon aria-hidden />
                </Link>
              </Button>
            </div>
          )}
          <dl className="mt-4 flex flex-wrap gap-x-8 gap-y-3">
            <Stat value={cards.length} label="학습 메뉴" />
            <Stat value={countLabel(lessonsAll.length)} label="공개 차시" />
            {blogMenu && <Stat value={countLabel(newsAll.length)} label={blogMenu.menu.title} />}
          </dl>
        </div>
      </section>

      <section aria-labelledby="model-heading" className="flex flex-col gap-4">
        <h2 id="model-heading" className="text-xl font-semibold">
          AI Bridge 교육 모델
        </h2>
        <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {bridgeStages.map((stage, index) => (
            <li
              key={stage.key}
              className={cn("flex flex-col gap-1 rounded-xl p-4", stageColor[stage.key])}
            >
              <span className="text-xs font-medium">
                {index + 1}단계 · {stage.english}
              </span>
              <span className="text-lg font-bold">{stage.label}</span>
            </li>
          ))}
        </ol>
      </section>

      {cards.length > 0 && (
        <section aria-labelledby="menus-heading" className="flex flex-col gap-4">
          <h2 id="menus-heading" className="text-xl font-semibold">
            메뉴 바로가기
          </h2>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {cards.map(({ node, href, external }) => {
              const Icon =
                node.type === "group"
                  ? FolderIcon
                  : node.type === "board"
                    ? MegaphoneIcon
                    : node.type === "link"
                      ? ExternalLinkIcon
                      : BookOpenIcon;
              const children =
                node.type === "group"
                  ? node.children.filter(
                      (c) => c.is_active && (c.type !== "link" || c.external_url),
                    )
                  : [];
              return (
                <li key={node.id}>
                  <Link
                    href={href}
                    {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="group flex h-full flex-col gap-2 rounded-xl border bg-card p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md"
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <Icon className="size-4 text-brand" aria-hidden />
                      {node.title}
                      <ArrowRightIcon
                        className="ml-auto size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                        aria-hidden
                      />
                    </span>
                    {children.length > 0 && (
                      <span className="text-sm break-keep text-muted-foreground">
                        {children.map((c) => c.title).join(" · ")}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <section aria-labelledby="recent-heading" className="flex flex-col gap-4">
        <h2 id="recent-heading" className="text-xl font-semibold">
          최근 공개 자료
        </h2>
        {lessons.length === 0 ? (
          <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
            곧 수업 자료가 올라옵니다.
          </p>
        ) : (
          <ul aria-label="최근 공개 자료" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {lessons.map(({ post, menu, parent }) => (
              <li key={post.id}>
                <Link
                  href={postPath(menu, parent, post.slug)}
                  className="flex h-full flex-col gap-1 rounded-xl border bg-card p-4 shadow-xs transition-all hover:-translate-y-0.5 hover:border-brand/40 hover:shadow-md"
                >
                  <span className="text-xs text-muted-foreground">
                    {menu.title}
                    {post.lessonNo !== null && ` · ${post.lessonNo}차시`}
                  </span>
                  <span className="font-semibold break-keep">{post.title}</span>
                  {post.summary && (
                    <span className="line-clamp-2 text-sm text-muted-foreground">
                      {post.summary}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {blogMenu && news.length > 0 && (
        <section aria-labelledby="news-heading" className="flex flex-col gap-4">
          <div className="flex items-end justify-between gap-3">
            <h2 id="news-heading" className="text-xl font-semibold">
              최근 {blogMenu.menu.title}
            </h2>
            <Link
              href={menuHref(blogMenu.menu, blogMenu.parent)?.href ?? "/"}
              className="inline-flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground"
            >
              전체 보기
              <ArrowRightIcon aria-hidden className="size-4" />
            </Link>
          </div>
          <ul aria-label={`최근 ${blogMenu.menu.title}`} className="grid gap-5 sm:grid-cols-3">
            {news.map((post) => (
              <li key={post.id}>
                <Link href={post.href} className="group flex flex-col gap-3">
                  <BlogThumbnail url={post.thumbnailUrl} category={post.category} />
                  <span className="flex flex-col gap-1.5">
                    {post.category && (
                      <CategoryChip category={post.category} className="self-start" />
                    )}
                    <span className="line-clamp-2 font-semibold break-keep group-hover:text-primary">
                      {post.title}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {post.author} · {dateLabel(post.createdAt)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
