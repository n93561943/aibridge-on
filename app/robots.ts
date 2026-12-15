import type { MetadataRoute } from "next";

import { absoluteUrl } from "@/lib/site";

/** robots.txt(SPEC 8장 SEO). 로그인·관리자·API·내 정보 화면은 크롤링할 가치가 없어 막는다. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/admin", "/api", "/me", "/login", "/signup", "/guardian"],
    },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
