import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ContestHeader } from "@/components/judge/contest-header";
import { JudgeMarkdown } from "@/components/judge/markdown";
import { formatContestTime } from "@/lib/judge/contest";
import {
  getContest,
  isContestParticipant,
  listContestProblems,
  parseContestId,
} from "@/lib/judge/contests";

type Props = { params: Promise<{ id: string }> };

async function load(params: Props["params"]) {
  const id = parseContestId((await params).id);
  return id === null ? null : getContest(id);
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const contest = await load(params);
  return contest ? { title: contest.title } : {};
}

/**
 * 대회 상세(F-16): 설명·기간·문제 목록. 비공개 대회를 볼 수 없으면 RLS가 행을 숨겨 404.
 * 문제 목록은 시작 뒤에만 보인다(RLS, 관리자는 미리 볼 수 있음).
 */
export default async function ContestPage({ params }: Props) {
  const contest = await load(params);
  if (!contest) notFound();
  const [problems, participant] = await Promise.all([
    listContestProblems(contest.id),
    isContestParticipant(contest.id),
  ]);

  return (
    <div className="container-site flex max-w-3xl flex-col gap-6 py-10 sm:py-14">
      <ContestHeader contest={contest} active="overview" />

      {!contest.isPublic && participant && (
        <p className="text-sm text-muted-foreground">이 대회의 참가자로 등록되어 있습니다.</p>
      )}

      {contest.description && <JudgeMarkdown>{contest.description}</JudgeMarkdown>}

      <section aria-labelledby="contest-problems" className="flex flex-col gap-3">
        <h2 id="contest-problems" className="text-lg font-semibold">
          문제
        </h2>
        {problems.length === 0 ? (
          <p className="rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            {contest.status === "upcoming"
              ? `문제는 대회가 시작되면(${formatContestTime(contest.startAt)}) 공개됩니다.`
              : "이 대회에는 아직 문제가 없습니다."}
          </p>
        ) : (
          <ul aria-label="대회 문제" className="divide-y rounded-xl border">
            {problems.map((p) => (
              <li key={p.label}>
                <Link
                  href={`/judge/contests/${contest.id}/problems/${p.label}`}
                  className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  <span className="w-8 shrink-0 font-mono font-semibold">{p.label}</span>
                  <span className="min-w-0 flex-1 font-medium break-keep">{p.title}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {contest.status === "upcoming" && problems.length > 0 && (
          <p className="text-xs text-muted-foreground">
            관리자에게만 미리 보이는 목록입니다. 회원에게는 시작 뒤 공개됩니다.
          </p>
        )}
      </section>
    </div>
  );
}
