import type { Metadata } from "next";
import Link from "next/link";

import { ContestStatusBadge } from "@/components/judge/contest-status-badge";
import { buttonVariants } from "@/components/ui/button";
import { listAdminContests } from "@/lib/judge/admin-contests";
import { formatContestTime } from "@/lib/judge/contest";

export const metadata: Metadata = { title: "대회 관리" };

/** 관리자 대회 목록(F-16): 상태·공개·문제·참가자·제출 수 */
export default async function AdminContestsPage() {
  const contests = await listAdminContests();
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">전체 {contests.length}개 대회</p>
        <Link href="/admin/judge/contests/new" className={buttonVariants()}>
          새 대회
        </Link>
      </div>
      {contests.length === 0 ? (
        <p className="rounded-xl border border-dashed bg-background p-8 text-center text-muted-foreground">
          아직 대회가 없습니다.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-background">
          <table className="w-full min-w-[640px] text-sm">
            <caption className="sr-only">대회 목록(최근 시작 순)</caption>
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  제목
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  상태
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  공개
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  시작
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  문제
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  참가자
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  제출
                </th>
              </tr>
            </thead>
            <tbody>
              {contests.map((c) => (
                <tr key={c.id} className="border-t">
                  <td className="max-w-64 truncate px-3 py-2">
                    <Link
                      href={`/admin/judge/contests/${c.id}`}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {c.title}
                    </Link>
                  </td>
                  <td className="px-3 py-2">
                    <ContestStatusBadge status={c.status} />
                  </td>
                  <td className="px-3 py-2">{c.isPublic ? "공개" : "비공개"}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{formatContestTime(c.startAt)}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.problemCount}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.participantCount}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{c.submissionCount}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
