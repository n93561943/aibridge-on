import type { Metadata } from "next";
import Link from "next/link";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { adminDateTime } from "@/lib/admin/labels";
import { getJudgeServerStatus } from "@/lib/judge/admin";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "채점 서버" };
export const dynamic = "force-dynamic";

function Stat({
  label,
  value,
  hint,
  alert,
}: {
  label: string;
  value: string | number;
  hint?: string;
  alert?: boolean;
}) {
  return (
    <div className="flex flex-col gap-1 rounded-xl border bg-background p-4">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn("text-2xl font-bold tabular-nums", alert && "text-destructive")}>
        {value}
      </span>
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </div>
  );
}

/** 채점 서버 상태(SPEC 12.1): 하트비트, 대기·채점 중 건수, 멈춘 채점, 최근 채점 오류 */
export default async function JudgeServerPage() {
  const s = await getJudgeServerStatus();
  const waitedMin = s.oldestPendingAt
    ? Math.floor((Date.now() - new Date(s.oldestPendingAt).getTime()) / 60000)
    : null;

  return (
    <div className="flex flex-col gap-6">
      {!s.online ? (
        <Alert variant="destructive">
          <AlertTitle>채점 서버 연결 끊김</AlertTitle>
          <AlertDescription>
            {s.lastSeenAt
              ? `마지막 신호: ${adminDateTime.format(new Date(s.lastSeenAt))}. `
              : "채점 서버가 한 번도 연결되지 않았습니다. "}
            회원에게는 &lsquo;채점 서버 점검 중&rsquo;이 보이고, 제출은 대기 상태로 쌓입니다.
            서버에서 <code>docker compose -f worker/docker-compose.yml logs worker</code>로 원인을
            확인하세요.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <AlertTitle>채점 서버 정상</AlertTitle>
          <AlertDescription>
            마지막 신호: {adminDateTime.format(new Date(s.lastSeenAt!))}
            {s.version && ` · 워커 버전 ${s.version}`}
          </AlertDescription>
        </Alert>
      )}

      <section aria-labelledby="queue-heading" className="flex flex-col gap-3">
        <h2 id="queue-heading" className="font-semibold">
          채점 대기열
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat
            label="채점 대기"
            value={s.pending}
            hint={waitedMin !== null ? `가장 오래 기다린 제출 ${waitedMin}분` : undefined}
            alert={waitedMin !== null && waitedMin >= 5}
          />
          <Stat label="채점 중" value={s.judging} />
          <Stat
            label="멈춘 채점"
            value={s.staleJudging}
            hint="5분 넘게 채점 중(워커가 자동으로 다시 대기열에 넣음)"
            alert={s.staleJudging > 0}
          />
          <Stat
            label="채점 오류(24시간)"
            value={s.systemErrors24h}
            hint="워커 로그의 detail에서 원인 확인"
            alert={s.systemErrors24h > 0}
          />
        </div>
      </section>

      <p className="text-sm text-muted-foreground">
        채점 서버 설치·설정은 저장소의 <code>worker/README.md</code>를 보세요.{" "}
        <Link href="/admin/judge/problems" className="underline underline-offset-4">
          문제 관리로 가기
        </Link>
      </p>
    </div>
  );
}
