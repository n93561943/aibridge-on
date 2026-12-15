import Link from "next/link";

import { siteConfig } from "@/lib/site";

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t print:hidden">
      <div className="container-site flex flex-col gap-1 py-8 text-sm text-muted-foreground">
        <p className="font-semibold text-foreground">{siteConfig.name}</p>
        <p>{siteConfig.tagline}</p>
        <nav aria-label="정책" className="flex gap-3">
          <Link href="/privacy" className="hover:text-foreground hover:underline">
            개인정보처리방침
          </Link>
          <Link href="/terms" className="hover:text-foreground hover:underline">
            이용약관
          </Link>
        </nav>
        <p>
          © {new Date().getFullYear()} {siteConfig.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}
