import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { getAdminProblem } from "@/lib/judge/admin";
import { parseProblemId } from "@/lib/judge/constants";

import { ProblemForm } from "../problem-form";
import { DeleteProblemButton } from "./delete-problem-button";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
};

export const metadata: Metadata = { title: "문제 수정" };

export default async function EditProblemPage({ params, searchParams }: Props) {
  const id = parseProblemId((await params).id);
  const problem = id === null ? null : await getAdminProblem(id);
  if (!problem) notFound();
  const created = (await searchParams).created === "1";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-xl font-semibold">
          <span className="mr-2 font-mono text-muted-foreground">{problem.id}</span>
          {problem.input.title}
        </h2>
        <Link
          href={`/judge/problems/${problem.id}`}
          className="text-sm underline underline-offset-4"
        >
          사이트에서 보기
        </Link>
      </div>
      {created && (
        <Alert>
          <AlertDescription>
            {problem.id}번 문제를 만들었습니다. 사이트에서 직접 제출해 채점이 되는지 확인해 보세요.
          </AlertDescription>
        </Alert>
      )}
      {problem.submissionCount > 0 && (
        <p className="text-sm text-muted-foreground">
          제출 {problem.submissionCount}건 · 테스트케이스를 바꿔도 이미 끝난 채점 결과는 바뀌지
          않습니다.
        </p>
      )}
      <ProblemForm id={problem.id} initial={problem.input} />
      <section
        aria-labelledby="danger"
        className="flex flex-col gap-2 rounded-xl border bg-background p-4"
      >
        <h3 id="danger" className="font-semibold">
          삭제
        </h3>
        <DeleteProblemButton
          id={problem.id}
          title={problem.input.title}
          submissionCount={problem.submissionCount}
        />
      </section>
    </div>
  );
}
