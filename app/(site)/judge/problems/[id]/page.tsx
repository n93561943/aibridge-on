import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ProblemStatement } from "@/components/judge/problem-statement";
import { SubmitSection } from "@/components/judge/submit-section";
import { Breadcrumb } from "@/components/layout/breadcrumb";
import { getCurrentUser } from "@/lib/auth/current-user";
import { toUserRole } from "@/lib/auth/roles";
import { parseProblemId } from "@/lib/judge/constants";
import { getProblem } from "@/lib/judge/problems";

type Props = { params: Promise<{ id: string }> };

/**
 * 비공개 문제(대회 전용)는 관리자만 이 화면으로 본다. 참가자는 대회 화면(/judge/contests/…)에서 본다.
 * (RLS는 시작된 대회의 문제를 참가자에게 열어 주지만, 일반 제출은 공개 문제에만 되므로 여기서는 숨긴다.)
 */
async function loadProblem(params: Props["params"]) {
  const id = parseProblemId((await params).id);
  if (id === null) return null;
  const [problem, user] = await Promise.all([getProblem(id), getCurrentUser()]);
  if (!problem) return null;
  if (!problem.isPublic && toUserRole(user?.profile?.role) !== "admin") return null;
  return problem;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const problem = await loadProblem(params);
  return problem ? { title: `${problem.id}번: ${problem.title}` } : {};
}

/** 문제 상세(F-12·F-13): 설명·입출력 형식·제한·예제(is_sample만)·제출 폼. */
export default async function ProblemPage({ params }: Props) {
  const problem = await loadProblem(params);
  if (!problem) notFound();

  return (
    <article className="container-site flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
      <ProblemStatement
        problem={problem}
        heading={String(problem.id)}
        breadcrumb={
          <Breadcrumb
            items={[
              { label: "온라인 저지", href: "/judge" },
              { label: "문제", href: "/judge/problems" },
              { label: `${problem.id}번` },
            ]}
          />
        }
      />
      <SubmitSection problemId={problem.id} returnPath={`/judge/problems/${problem.id}`} />
    </article>
  );
}
