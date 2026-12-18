"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { cn } from "@/lib/utils";

/** 온라인 저지 하위 메뉴 */
const ITEMS = [
  { href: "/judge", label: "홈", exact: true },
  { href: "/judge/problems", label: "문제" },
  { href: "/judge/contests", label: "대회" },
  { href: "/judge/submissions", label: "제출 현황" },
  { href: "/judge/ranking", label: "랭킹" },
] as const;

export function JudgeNav() {
  const pathname = usePathname();
  return (
    <nav aria-label="온라인 저지 메뉴" className="border-b">
      <ul className="container-site flex gap-1 overflow-x-auto">
        {ITEMS.map((item) => {
          const active =
            "exact" in item && item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <li key={item.href}>
              <Link
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "inline-flex h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors",
                  active
                    ? "border-primary text-foreground"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
