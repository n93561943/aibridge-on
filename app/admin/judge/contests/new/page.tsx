import type { Metadata } from "next";

import { toKstInputValue } from "@/lib/judge/contest";

import { ContestForm } from "../contest-form";

export const metadata: Metadata = { title: "새 대회" };

/** 새 대회: 기본값은 내일 이 시각부터 2시간(한국 시간, 정시로 맞춤) */
export default function NewContestPage() {
  const start = new Date(Date.now() + 24 * 60 * 60 * 1000);
  start.setUTCMinutes(0, 0, 0);
  const end = new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-semibold">새 대회</h2>
      <ContestForm
        id={null}
        initial={{
          title: "",
          description: "",
          startAt: toKstInputValue(start),
          endAt: toKstInputValue(end),
          isPublic: true,
        }}
      />
    </div>
  );
}
