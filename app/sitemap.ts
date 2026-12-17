import type { MetadataRoute } from "next";

import { getPublicMenuTree } from "@/lib/menus/queries";
import { menuPath, postPath, type MenuNode } from "@/lib/menus/tree";
import { listPublishedPosts } from "@/lib/posts/public";
import { absoluteUrl } from "@/lib/site";

/**
 * sitemap.xml(SPEC 8장 SEO). 메뉴 주소(series·board)와 차시(series) 게시물만 싣는다.
 * link 메뉴는 외부 주소라 빼고, group은 그 자체 페이지가 없어 빼되 하위 메뉴는 계속 돈다.
 * 게시판(board) 글은 회원이 올리고 신고로 숨겨질 수 있어 목록에 넣지 않는다(검색은 /search로 충분).
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const tree = await getPublicMenuTree();
  const entries: MetadataRoute.Sitemap = [
    { url: absoluteUrl("/"), changeFrequency: "daily", priority: 1 },
    { url: absoluteUrl("/search"), changeFrequency: "weekly", priority: 0.3 },
    { url: absoluteUrl("/judge"), changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/judge/problems"), changeFrequency: "weekly", priority: 0.6 },
    { url: absoluteUrl("/privacy"), changeFrequency: "yearly", priority: 0.2 },
    { url: absoluteUrl("/terms"), changeFrequency: "yearly", priority: 0.2 },
  ];

  async function walk(nodes: MenuNode[], parent: MenuNode | null) {
    for (const node of nodes) {
      const path = menuPath(node, parent);
      if (path) {
        entries.push({
          url: absoluteUrl(path),
          changeFrequency: node.type === "board" ? "daily" : "weekly",
          priority: 0.7,
        });
        if (node.type === "series") {
          const posts = await listPublishedPosts(node.id);
          for (const post of posts) {
            entries.push({
              url: absoluteUrl(postPath(node, parent, post.slug)),
              lastModified: post.publishedAt ?? undefined,
              changeFrequency: "monthly",
              priority: 0.5,
            });
          }
        }
      }
      if (node.children.length) await walk(node.children, node);
    }
  }
  await walk(tree, null);

  return entries;
}
