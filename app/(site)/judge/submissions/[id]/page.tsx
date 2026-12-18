import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Breadcrumb } from "@/components/layout/breadcrumb";
import { JUDGE_LANGUAGES } from "@/lib/judge/language";
import {
  formatCodeBytes,
  parseSubmissionId,
  shortSubmissionId,
  submissionDateTime,
} from "@/lib/judge/status";
import { getSubmission, getWorkerStatus } from "@/lib/judge/submissions";

import { SubmissionLive } from "./submission-live";

type Props = { params: Promise<{ id: string }> };

export const metadata: Metadata = { title: "제출 결과", robots: { index: false } };

/** 제출 상세(F-13): 결과는 누구나, 소스 코드·오류 메시지는 본인·관리자만. */
export default async function SubmissionPage({ params }: Props) {
  const id = parseSubmissionId((await params).id);
  const submission = id ? await getSubmission(id) : null;
  if (!submission) notFound();
  const worker = await getWorkerStatus();

  return (
    <article className="container-site flex max-w-3xl flex-col gap-6 py-10 sm:py-14">
      <div className="flex flex-col gap-3">
        <Breadcrumb
          items={[
            { label: "온라인 저지", href: "/judge" },
            { label: "제출 현황", href: "/judge/submissions" },
            { label: shortSubmissionId(submission.id) },
          ]}
        />
        <header className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold break-keep sm:text-3xl">제출 결과</h1>
          <p className="text-sm text-muted-foreground">
            <Link
              href={submission.problemHref}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {submission.contestLabel
                ? `대회 ${submission.contestLabel}. ${submission.problemTitle}`
                : `${submission.problemId}번 ${submission.problemTitle}`}
            </Link>
            {submission.nickname && <> · {submission.nickname}</>}
          </p>
        </header>
      </div>

      <SubmissionLive
        id={submission.id}
        initial={{
          status: submission.status,
          timeMs: submission.timeMs,
          memoryKb: submission.memoryKb,
          errorMessage: submission.errorMessage,
          workerOnline: worker.online,
        }}
      />

      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-3">
        <div className="flex gap-2">
          <dt className="text-muted-foreground">언어</dt>
          <dd>{JUDGE_LANGUAGES.python.label}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">코드 길이</dt>
          <dd>{formatCodeBytes(submission.codeBytes)}</dd>
        </div>
        <div className="flex gap-2">
          <dt className="text-muted-foreground">제출 시각</dt>
          <dd>
            <time dateTime={submission.createdAt}>
              {submissionDateTime.format(new Date(submission.createdAt))}
            </time>
          </dd>
        </div>
      </dl>

      {submission.canViewSource && submission.sourceCode !== null ? (
        <section aria-labelledby="source" className="flex flex-col gap-2">
          <h2 id="source" className="text-lg font-semibold">
            소스 코드
          </h2>
          <pre className="max-h-[480px] overflow-auto rounded-lg border bg-muted/50 p-3 font-mono text-sm whitespace-pre">
            {submission.sourceCode}
          </pre>
        </section>
      ) : (
        <p className="text-sm text-muted-foreground">소스 코드는 제출한 사람만 볼 수 있습니다.</p>
      )}

      <div className="flex flex-wrap gap-2">
        <Link
          href={submission.problemHref}
          className="inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium hover:bg-muted"
        >
          문제로 돌아가기
        </Link>
        {submission.isMine && (
          <Link
            href={`/judge/submissions?problem=${submission.problemId}&mine=1`}
            className="inline-flex h-10 items-center rounded-md border px-4 text-sm font-medium hover:bg-muted"
          >
            이 문제의 내 제출
          </Link>
        )}
      </div>
    </article>
  );
}
