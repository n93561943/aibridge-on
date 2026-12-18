import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { ContestHeader } from "@/components/judge/contest-header";
import { ProblemStatement } from "@/components/judge/problem-statement";
import { SubmitSection } from "@/components/judge/submit-section";
import { formatContestTime } from "@/lib/judge/contest";
import {
  getContest,
  getContestProblem,
  parseContestId,
  parseContestLabel,
} from "@/lib/judge/contests";

type Props = { params: Promise<{ id: string; label: string }> };

async function load(params: Props["params"]) {
  const { id: rawId, label: rawLabel } = await params;
  const id = parseContestId(rawId);
  const label = parseContestLabel(rawLabel);
  if (id === null || label === null) return null;
  const contest = await getContest(id);
  if (!contest) return null;
  const found = await getContestProblem(contest.id, label);
  return found ? { contest, ...found } : null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const data = await load(params);
  return data ? { title: `${data.item.label}. ${data.problem.title} · ${data.contest.title}` } : {};
}

/**
 * 대회 문제(F-16): 본문 + 대회 제출 폼. 대회 시간 밖이면 폼 대신 안내.
 * 볼 수 없는 대회·시작 전(관리자 제외)이면 RLS가 문제를 숨겨 404.
 */
export default async function ContestProblemPage({ params }: Props) {
  const data = await load(params);
  if (!data) notFound();
  const { contest, item, problem } = data;
  const path = `/judge/contests/${contest.id}/problems/${item.label}`;

  const closedMessage =
    contest.status === "upcoming"
      ? `대회가 시작되면(${formatContestTime(contest.startAt)}) 제출할 수 있습니다.`
      : contest.status === "ended"
        ? "대회가 끝나 더 이상 제출할 수 없습니다."
        : undefined;

  return (
    <article className="container-site flex max-w-3xl flex-col gap-8 py-10 sm:py-14">
      <ProblemStatement
        problem={problem}
        heading={item.label}
        showDifficulty={false}
        showVisibility={false}
        breadcrumb={<ContestHeader contest={contest} active="problem" extraCrumb={item.label} />}
      />
      <SubmitSection
        problemId={problem.id}
        contestId={contest.id}
        returnPath={path}
        closedMessage={closedMessage}
        submissionsHref={`/judge/submissions?problem=${problem.id}&mine=1`}
      />
    </article>
  );
}
