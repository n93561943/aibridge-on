import { DifficultyBadge } from "@/components/judge/difficulty-badge";
import { JudgeMarkdown } from "@/components/judge/markdown";
import { formatMemoryLimit, formatTimeLimit } from "@/lib/judge/constants";
import type { ProblemDetail } from "@/lib/judge/problems";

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

/**
 * 문제 본문(F-12): 제목·난이도·제한·설명·입출력 형식·예제(is_sample만).
 * 일반 문제 화면과 대회 문제 화면이 함께 쓴다. heading은 제목 앞 표시(문제 번호 또는 대회 라벨).
 */
export function ProblemStatement({
  problem,
  heading,
  showDifficulty = true,
  showVisibility = true,
  breadcrumb,
}: {
  breadcrumb: React.ReactNode;
  problem: ProblemDetail;
  heading: string;
  showDifficulty?: boolean;
  showVisibility?: boolean;
}) {
  return (
    <>
      <div className="flex flex-col gap-3">
        {breadcrumb}
        <header className="flex flex-col gap-3">
          <h1 className="text-2xl font-bold break-keep sm:text-3xl">
            <span className="mr-2 font-mono text-muted-foreground">{heading}</span>
            {problem.title}
          </h1>
          <dl className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-muted-foreground">
            {showDifficulty && (
              <div className="flex items-center gap-1">
                <dt className="sr-only">난이도</dt>
                <dd>
                  <DifficultyBadge value={problem.difficulty} />
                </dd>
              </div>
            )}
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
            {showVisibility && !problem.isPublic && (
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
    </>
  );
}
