"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

const ITEMS = [
  { href: "/admin/judge", label: "채점 서버", match: (p: string) => p === "/admin/judge" },
  {
    href: "/admin/judge/problems",
    label: "문제",
    match: (p: string) => p.startsWith("/admin/judge/problems") && !p.endsWith("/bulk"),
  },
  {
    href: "/admin/judge/problems/bulk",
    label: "JSON 일괄 업로드",
    match: (p: string) => p === "/admin/judge/problems/bulk",
  },
  {
    href: "/admin/judge/contests",
    label: "대회",
    match: (p: string) => p.startsWith("/admin/judge/contests"),
  },
];

/** 관리자 온라인 저지 하위 메뉴 */
export function JudgeAdminNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="온라인 저지 관리" className="flex gap-1 overflow-x-auto border-b">
      {ITEMS.map((item) => {
        const active = item.match(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={cn(
              "inline-flex h-10 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap",
              active
                ? "border-primary text-foreground"
                : "border-transparent text-muted-foreground hover:text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
