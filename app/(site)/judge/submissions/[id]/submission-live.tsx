"use client";

import { useEffect, useRef, useState } from "react";

import { StatusBadge } from "@/components/judge/status-badge";
import { WorkerNotice } from "@/components/judge/worker-notice";
import { isPendingStatus, toSubmissionStatus, type SubmissionStatus } from "@/lib/judge/status";

export type LiveResult = {
  status: SubmissionStatus;
  timeMs: number | null;
  memoryKb: number | null;
  errorMessage: string | null;
  workerOnline: boolean;
};

const FAST_MS = 1000;
const SLOW_MS = 5000;
/** 1분 넘게 결과가 안 나오면(채점 서버 점검 등) 5초 간격으로 늦춘다 */
const SLOW_AFTER_MS = 60_000;

/**
 * 채점 결과(F-13). 최종 결과가 나올 때까지 1초마다 /api/judge/submissions/[id]를 불러 갱신한다.
 * 결과가 바뀌면 화면 읽기 프로그램에도 알린다(aria-live).
 */
export function SubmissionLive({ id, initial }: { id: string; initial: LiveResult }) {
  const [result, setResult] = useState(initial);
  const startedAt = useRef(Date.now());
  const pending = isPendingStatus(result.status);

  useEffect(() => {
    if (!pending) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;

    async function poll() {
      try {
        const res = await fetch(`/api/judge/submissions/${id}`, { cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as LiveResult;
          if (!cancelled) setResult({ ...data, status: toSubmissionStatus(data.status) });
        }
      } catch {
        // 네트워크가 잠깐 끊겨도 다음 주기에 다시 시도한다.
      }
      if (cancelled) return;
      const slow = Date.now() - startedAt.current > SLOW_AFTER_MS;
      timer = setTimeout(poll, slow ? SLOW_MS : FAST_MS);
    }

    timer = setTimeout(poll, FAST_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [id, pending]);

  return (
    <div className="flex flex-col gap-4">
      {pending && !result.workerOnline && <WorkerNotice context="result" />}
      <dl className="grid grid-cols-2 gap-3 rounded-xl border p-4 sm:grid-cols-3">
        <div className="col-span-2 flex flex-col gap-1 sm:col-span-1">
          <dt className="text-xs text-muted-foreground">결과</dt>
          <dd aria-live="polite" className="text-lg">
            <StatusBadge status={result.status} />
          </dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">실행 시간</dt>
          <dd className="font-mono">{result.timeMs !== null ? `${result.timeMs} ms` : "-"}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-xs text-muted-foreground">메모리</dt>
          <dd className="font-mono">
            {result.memoryKb !== null ? `${result.memoryKb.toLocaleString("ko-KR")} KB` : "-"}
          </dd>
        </div>
      </dl>
      {result.errorMessage && (
        <section aria-labelledby="error-message" className="flex flex-col gap-2">
          <h2 id="error-message" className="text-sm font-semibold">
            오류 메시지
          </h2>
          <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-xs whitespace-pre">
            {result.errorMessage}
          </pre>
        </section>
      )}
    </div>
  );
}
