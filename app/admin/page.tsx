import type { Metadata } from "next";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { getDashboardCounts } from "@/lib/admin/users";
import { getAiCostSummary } from "@/lib/ai/cost-dashboard";
import { requireAdmin } from "@/lib/auth/current-user";
import { countOpenReportTargets } from "@/lib/board/reports-admin";
import { getJudgeServerStatus } from "@/lib/judge/admin";
import { getAiSettings } from "@/lib/settings/queries";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "대시보드" };

function Stat({
  label,
  value,
  href,
  alert,
  hint,
}: {
  label: string;
  value: number | string;
  href?: string;
  alert?: boolean;
  hint?: string;
}) {
  const body = (
    <>
      <span className="text-sm text-muted-foreground">{label}</span>
      <span
        className={cn("text-3xl font-bold tabular-nums", alert && "text-destructive")}
        data-testid={`stat-${label}`}
      >
        {value}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </>
  );
  const className = "flex flex-col gap-1 rounded-xl border bg-background p-4";
  return href ? (
    <Link href={href} className={cn(className, "transition-colors hover:bg-muted/50")}>
      {body}
    </Link>
  ) : (
    <div className={className}>{body}</div>
  );
}

/** 관리자 대시보드(SPEC 7장 /admin): 회원 수, 교사 승인 대기, 보호자 동의 대기, 신고, AI 비용(P7), 채점 서버(P10) */
export default async function AdminDashboardPage() {
  await requireAdmin("/admin");
  const [counts, openReports, aiCost, aiSettings, judge] = await Promise.all([
    getDashboardCounts(),
    countOpenReportTargets(),
    getAiCostSummary(),
    getAiSettings(),
    getJudgeServerStatus(),
  ]);
  const { members } = counts;
  const budgetPercent =
    aiSettings.monthlyBudgetKrw > 0
      ? Math.round((aiCost.monthCostKrw / aiSettings.monthlyBudgetKrw) * 100)
      : aiCost.monthCostKrw > 0
        ? 100
        : 0;

  return (
    <div className="container-site flex max-w-4xl flex-col gap-6 py-8">
      <h1 className="text-2xl font-bold">대시보드</h1>

      <section aria-labelledby="todo-heading" className="flex flex-col gap-3">
        <h2 id="todo-heading" className="font-semibold">
          처리할 일
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="교사 승인 대기"
            value={counts.pendingTeachers}
            href="/admin/users?tab=teachers"
            alert={counts.pendingTeachers > 0}
          />
          <Stat
            label="보호자 동의 대기"
            value={counts.pendingGuardians}
            href="/admin/users?tab=guardians"
            hint="7일 안에 동의가 없으면 자동 삭제"
          />
          <Stat
            label="처리 대기 신고"
            value={openReports}
            href="/admin/reports"
            alert={openReports > 0}
          />
        </div>
      </section>

      <section aria-labelledby="members-heading" className="flex flex-col gap-3">
        <h2 id="members-heading" className="font-semibold">
          회원
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <Stat label="전체" value={members.total} href="/admin/users" />
          <Stat label="학생" value={members.student} href="/admin/users?role=student" />
          <Stat label="교사" value={members.teacher} href="/admin/users?role=teacher" />
          <Stat label="관리자" value={members.admin} href="/admin/users?role=admin" />
          <Stat label="이용 정지" value={counts.suspended} href="/admin/users?status=suspended" />
        </div>
      </section>

      <section aria-labelledby="judge-heading" className="flex flex-col gap-3">
        <h2 id="judge-heading" className="font-semibold">
          온라인 저지
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat
            label="채점 서버"
            value={judge.online ? "정상" : "연결 끊김"}
            alert={!judge.online}
            href="/admin/judge"
          />
          <Stat
            label="채점 대기"
            value={judge.pending}
            alert={judge.staleJudging > 0}
            hint={judge.staleJudging > 0 ? `멈춘 채점 ${judge.staleJudging}건` : undefined}
            href="/admin/judge"
          />
        </div>
      </section>

      <section aria-labelledby="ai-heading" className="flex flex-col gap-3">
        <h2 id="ai-heading" className="font-semibold">
          AI 이번 달 비용
        </h2>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat
            label="이번 달 비용"
            value={`${aiCost.monthCostKrw.toLocaleString("ko-KR")}원`}
            hint={`예산 ${aiSettings.monthlyBudgetKrw.toLocaleString("ko-KR")}원 중 ${budgetPercent}%`}
            alert={budgetPercent >= 80}
            href="/admin/settings"
          />
          <Stat
            label="이번 달 생성 건수"
            value={aiCost.monthCount}
            hint={`오늘 ${aiCost.todayCount}건`}
          />
          <Stat
            label="AI 기능"
            value={aiSettings.enabled ? "켜짐" : "꺼짐"}
            href="/admin/settings"
          />
        </div>

        {budgetPercent >= 80 && (
          <Alert variant={budgetPercent >= 100 ? "destructive" : "warning"}>
            <AlertTitle>
              {budgetPercent >= 100
                ? "이번 달 AI 예산을 초과했습니다"
                : "이번 달 AI 예산의 80%를 넘었습니다"}
            </AlertTitle>
            <AlertDescription className="text-inherit">
              {budgetPercent >= 100
                ? "예산을 넘으면 새 생성 요청은 자동으로 막힙니다."
                : "곧 예산에 도달하면 새 생성 요청이 자동으로 막힙니다."}
            </AlertDescription>
          </Alert>
        )}

        {aiCost.topTeachers.length > 0 && (
          <div className="rounded-xl border bg-background p-4">
            <p className="mb-2 text-sm font-semibold">교사별 사용량(이번 달)</p>
            <ul className="flex flex-col divide-y text-sm">
              {aiCost.topTeachers.map((t) => (
                <li key={t.userId} className="flex items-center justify-between py-2">
                  <span>{t.nickname}</span>
                  <span className="text-muted-foreground tabular-nums">
                    {t.count}건 · {t.costKrw.toLocaleString("ko-KR")}원
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
