import type { Metadata } from "next";

import { requireAdmin } from "@/lib/auth/current-user";

import { JudgeAdminNav } from "./judge-admin-nav";

export const metadata: Metadata = {
  title: { default: "온라인 저지", template: "%s | 온라인 저지 | 관리자" },
};

/** 관리자 온라인 저지(F-14, SPEC 12.3 /admin/judge) */
export default async function JudgeAdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin("/admin/judge");
  return (
    <div className="container-site flex max-w-5xl flex-col gap-6 py-8">
      <div className="flex flex-col gap-3">
        <h1 className="text-2xl font-bold">온라인 저지</h1>
        <JudgeAdminNav />
      </div>
      {children}
    </div>
  );
}
