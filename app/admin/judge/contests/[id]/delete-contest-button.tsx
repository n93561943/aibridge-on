"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { deleteContest } from "../actions";

/** 대회 삭제. 제출 기록이 있으면 DB가 거부하므로 버튼 대신 안내를 보여 준다. */
export function DeleteContestButton({
  id,
  title,
  submissionCount,
}: {
  id: number;
  title: string;
  submissionCount: number;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  if (submissionCount > 0) {
    return (
      <p className="text-sm text-muted-foreground">
        제출 기록이 {submissionCount}건 있어 삭제할 수 없습니다. 숨기려면 &lsquo;공개 대회&rsquo;를
        끄고 참가자를 비우세요.
      </p>
    );
  }

  function onDelete() {
    if (!window.confirm(`'${title}' 대회를 삭제할까요? 문제 자체는 지워지지 않습니다.`)) return;
    startTransition(async () => {
      const result = await deleteContest(id);
      if (!result.ok) return setError(result.message);
      router.push("/admin/judge/contests");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" variant="destructive" onClick={onDelete} disabled={pending}>
        {pending ? "삭제하는 중…" : "대회 삭제"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
