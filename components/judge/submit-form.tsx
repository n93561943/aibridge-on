"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { CodeEditor } from "@/components/judge/code-editor";
import { useUnsavedChangesWarning } from "@/components/editor/use-unsaved-changes-warning";
import { Button } from "@/components/ui/button";
import { byteLength, formatCodeBytes, sourceCodeError } from "@/lib/judge/status";

import { submitSolution } from "@/app/(site)/judge/actions";

/**
 * 코드 제출 폼(F-13). 제출하면 결과 화면으로 이동해 채점 결과를 자동으로 갱신한다.
 * contestId가 있으면 대회 제출(F-16: 대회 시간 안·대회 문제·접근 권한은 서버·DB가 다시 검사).
 */
export function SubmitForm({ problemId, contestId }: { problemId: number; contestId?: number }) {
  const router = useRouter();
  const labelId = useId();
  const hintId = useId();
  const errorId = useId();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [submitted, setSubmitted] = useState(false);
  useUnsavedChangesWarning(code.trim() !== "" && !pending && !submitted);

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const problem = sourceCodeError(code);
    if (problem) {
      setError(problem);
      return;
    }
    setError(null);
    startTransition(async () => {
      const result = await submitSolution({
        problemId,
        contestId,
        language: "python",
        sourceCode: code,
      });
      if (!result.ok) {
        setError(result.message);
        return;
      }
      setSubmitted(true);
      router.push(`/judge/submissions/${result.id}`);
    });
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3" noValidate>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <span id={labelId} className="text-sm font-medium">
          소스 코드 (Python 3)
        </span>
        <span id={hintId} className="text-xs text-muted-foreground">
          {formatCodeBytes(byteLength(code))} / 64 KB · 입력은 input()으로 받고 print()로
          출력하세요.
        </span>
      </div>
      <CodeEditor
        value={code}
        onChange={(value) => {
          setCode(value);
          if (error) setError(null);
        }}
        labelId={labelId}
        describedBy={error ? `${hintId} ${errorId}` : hintId}
      />
      {error && (
        <p id={errorId} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <div className="flex justify-end">
        <Button type="submit" disabled={pending || submitted} className="w-full sm:w-auto">
          {pending || submitted ? "제출하는 중…" : "제출"}
        </Button>
      </div>
    </form>
  );
}
