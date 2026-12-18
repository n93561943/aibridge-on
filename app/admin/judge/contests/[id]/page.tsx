import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { ContestStatusBadge } from "@/components/judge/contest-status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { getAdminContest } from "@/lib/judge/admin-contests";
import { toKstInputValue } from "@/lib/judge/contest";
import { parseContestId } from "@/lib/judge/contests";

import { ContestForm } from "../contest-form";
import { ContestParticipantsManager } from "../contest-participants-manager";
import { ContestProblemsManager } from "../contest-problems-manager";
import { DeleteContestButton } from "./delete-contest-button";

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ created?: string }>;
};

export const metadata: Metadata = { title: "대회 수정" };

export default async function EditContestPage({ params, searchParams }: Props) {
  const id = parseContestId((await params).id);
  const contest = id === null ? null : await getAdminContest(id);
  if (!contest) notFound();
  const created = (await searchParams).created === "1";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex flex-wrap items-center gap-2 text-xl font-semibold">
          {contest.title}
          <ContestStatusBadge status={contest.status} />
        </h2>
        <Link
          href={`/judge/contests/${contest.id}`}
          className="text-sm underline underline-offset-4"
        >
          사이트에서 보기
        </Link>
      </div>
      {created && (
        <Alert>
          <AlertDescription>
            대회를 만들었습니다. 아래에서 문제와 참가자를 넣어 주세요.
          </AlertDescription>
        </Alert>
      )}
      <ContestForm
        id={contest.id}
        initial={{
          title: contest.title,
          description: contest.description,
          startAt: toKstInputValue(contest.startAt),
          endAt: toKstInputValue(contest.endAt),
          isPublic: contest.isPublic,
        }}
      />
      <ContestProblemsManager contestId={contest.id} problems={contest.problems} />
      <ContestParticipantsManager
        contestId={contest.id}
        isPublic={contest.isPublic}
        participants={contest.participants}
      />
      <section
        aria-labelledby="danger"
        className="flex flex-col gap-2 rounded-xl border bg-background p-4"
      >
        <h3 id="danger" className="font-semibold">
          삭제
        </h3>
        <DeleteContestButton
          id={contest.id}
          title={contest.title}
          submissionCount={contest.submissionCount}
        />
      </section>
    </div>
  );
}
