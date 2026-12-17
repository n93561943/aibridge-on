import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DifficultyBadge } from "@/components/judge/difficulty-badge";
import { JudgeMarkdown } from "@/components/judge/markdown";
import { WorkerNotice } from "@/components/judge/worker-notice";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { formatMemoryLimit, formatTimeLimit, parseProblemId } from "@/lib/judge/constants";
import { getActiveMember } from "@/lib/board/write";
import { getProblem } from "@/lib/judge/problems";
import { getWorkerStatus } from "@/lib/judge/submissions";

import { SubmitForm } from "./submit-form";

type Props = { params: Promise<{ id: string }> };

async function loadProblem(params: Props["params"]) {
  const id = parseProblemId((await params).id);
  return id === null ? null : getProblem(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const problem = await loadProblem(params);
  return problem ? { title: `${problem.id}번: ${problem.title}` } : {};
}

function SampleBlock({ title, text }: { title: string; text: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <h3 className="text-sm font-semibold">{title}</h3>
      <pre className="overflow-x-auto rounded-lg border bg-muted/50 p-3 font-mono text-sm whitespace-pre">
        {text}
      </pre>
    </div>
  );
}

/** 제출 영역: 활동 회원에게만 폼을 보여 준다(권한 3중 검사 중 화면 단계). */
async function SubmitSection({ problemId }: { problemId: number }) {
  const [member, worker] = await Promise.all([getActiveMember(), getWorkerStatus()]);
  const here = `/judge/problems/${problemId}`;

  let body: React.ReactNode;
  if (member.ok) {
    body = (
      <>
        {!worker.online && <WorkerNotice />}
        <SubmitForm problemId={problemId} />
      </>
    );
  } else {
    const notice = {
      login: (
        <>
          코드를 제출하려면{" "}
          <Link
            href={`/login?next=${encodeURIComponent(here)}`}
            className="font-medium underline underline-offset-4"
          >
            로그인
          </Link>
          해 주세요.
        </>
      ),
      signup: (
        <>
          <Link href="/signup" className="font-medium underline underline-offset-4">
            가입
          </Link>
          을 마치면 코드를 제출할 수 있습니다.
        </>
      ),
      inactive: "보호자 동의를 기다리거나 이용이 정지된 계정은 코드를 제출할 수 없습니다.",
      role: "코드를 제출할 수 없습니다.",
    }[member.reason];
    body = (
      <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
        {notice}
      </p>
    );
  }

  return (
    <section aria-labelledby="submit" className="flex flex-col gap-4 border-t pt-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="submit" className="text-lg font-semibold">
          코드 제출
        </h2>
        <Link
          href={`/judge/submissions?problem=${problemId}${member.ok ? "&mine=1" : ""}`}
          className="text-sm text-muted-foreground underline-offset-4 hover:underline"
        >
          {member.ok ? "이 문제의 내 제출" : "이 문제의 제출 현황"}
        </Link>
      </div>
      {body}
    </section>
  );
}

/** 문제 상세(F-12·F-13): 설명·입출력 형식·제한·예제(is_sample만)·제출 폼. */
export default async function ProblemPage({ params }: Props) {
  const problem = await loadProblem(params);
  if (!problem) notFound();

  return (
    <article className="container-site flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
      <div className="flex flex-col gap-3">
        <Breadcrumb
          items={[
            { label: "온라인 저지", href: "/judge" },
            { label: "문제", href: "/judge/problems" },
            { label: `${problem.id}번` },
          ]}
        />
        <header className="flex flex-col gap-3">
          <h1 className="text-2xl font-bold break-keep sm:text-3xl">
            <span className="mr-2 font-mono text-muted-foreground">{problem.id}</span>
            {problem.title}
          </h1>
          <dl className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            <div className="flex items-center gap-1">
              <dt className="sr-only">난이도</dt>
              <dd>
                <DifficultyBadge value={problem.difficulty} />
              </dd>
            </div>
            <div className="flex gap-1">
              <dt>시간 제한</dt>
              <dd className="text-foreground">{formatTimeLimit(problem.timeLimitMs)}</dd>
            </div>
            <div className="flex gap-1">
              <dt>메모리 제한</dt>
              <dd className="text-foreground">{formatMemoryLimit(problem.memoryLimitKb)}</dd>
            </div>
            <div className="flex gap-1">
              <dt>언어</dt>
              <dd className="text-foreground">Python 3</dd>
            </div>
            {!problem.isPublic && (
              <div>
                <dt className="sr-only">공개 여부</dt>
                <dd className="rounded bg-muted px-1.5 py-0.5 text-xs">비공개</dd>
              </div>
            )}
          </dl>
        </header>
      </div>

      <section aria-labelledby="desc" className="flex flex-col gap-2">
        <h2 id="desc" className="border-b pb-2 text-lg font-semibold">
          문제
        </h2>
        <JudgeMarkdown>{problem.description}</JudgeMarkdown>
      </section>

      {problem.inputFormat && (
        <section aria-labelledby="input" className="flex flex-col gap-2">
          <h2 id="input" className="border-b pb-2 text-lg font-semibold">
            입력
          </h2>
          <JudgeMarkdown>{problem.inputFormat}</JudgeMarkdown>
        </section>
      )}

      {problem.outputFormat && (
        <section aria-labelledby="output" className="flex flex-col gap-2">
          <h2 id="output" className="border-b pb-2 text-lg font-semibold">
            출력
          </h2>
          <JudgeMarkdown>{problem.outputFormat}</JudgeMarkdown>
        </section>
      )}

      {problem.samples.map((sample, i) => (
        <section key={i} aria-label={`예제 ${i + 1}`} className="grid gap-4 sm:grid-cols-2">
          <SampleBlock title={`예제 입력 ${i + 1}`} text={sample.input} />
          <SampleBlock title={`예제 출력 ${i + 1}`} text={sample.output} />
        </section>
      ))}

      <SubmitSection problemId={problem.id} />
    </article>
  );
}
