"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";

import { deleteProblem } from "../../actions";

/** 문제 삭제. 제출 기록이 있으면 DB가 거부하므로 버튼 대신 안내를 보여 준다. */
export function DeleteProblemButton({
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
        제출 기록이 {submissionCount}건 있어 삭제할 수 없습니다. 숨기려면 &lsquo;공개&rsquo;를 끄고
        저장하세요.
      </p>
    );
  }

  function onDelete() {
    if (
      !window.confirm(
        `${id}번 '${title}' 문제와 테스트케이스를 모두 삭제할까요? 되돌릴 수 없습니다.`,
      )
    ) {
      return;
    }
    startTransition(async () => {
      const result = await deleteProblem(id);
      if (!result.ok) return setError(result.message);
      router.push("/admin/judge/problems");
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button type="button" variant="destructive" onClick={onDelete} disabled={pending}>
        {pending ? "삭제하는 중…" : "문제 삭제"}
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
