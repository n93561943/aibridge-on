"use client";

import { Download } from "lucide-react";
import { useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { bulkTemplate } from "@/lib/judge/problem-schema";

import { bulkUploadProblems, type BulkUploadState } from "../../actions";

function downloadTemplate() {
  const blob = new Blob([`${JSON.stringify(bulkTemplate, null, 2)}\n`], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "judge-problems-template.json";
  a.click();
  URL.revokeObjectURL(url);
}

/** JSON 일괄 업로드(F-14): 템플릿 내려받기 + 파일 올리기. 하나라도 틀리면 아무것도 저장하지 않는다. */
export function BulkUploadForm() {
  const [state, action, pending] = useActionState<BulkUploadState, FormData>(
    bulkUploadProblems,
    {},
  );
  const fileId = useId();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 rounded-xl border bg-background p-4">
        <h2 className="font-semibold">1. 템플릿 내려받기</h2>
        <p className="text-sm text-muted-foreground">
          문제 배열(1~200개)입니다. 각 문제는 <code>title</code>, <code>description</code>
          (Markdown), <code>inputFormat</code>, <code>outputFormat</code>, <code>timeLimitMs</code>
          (100~10000), <code>memoryLimitMb</code>(16~512), <code>difficulty</code>(1~5),{" "}
          <code>isPublic</code>, <code>testCases</code>(<code>input</code>,{" "}
          <code>expectedOutput</code>, <code>isSample</code>, 예제 1개 이상)로 이루어집니다.
          제목·설명·테스트케이스 외에는 빼면 기본값을 씁니다.
        </p>
        <Button type="button" variant="outline" onClick={downloadTemplate} className="self-start">
          <Download aria-hidden /> 템플릿 JSON 내려받기
        </Button>
      </div>

      <form action={action} className="flex flex-col gap-3 rounded-xl border bg-background p-4">
        <h2 className="font-semibold">2. 파일 올리기</h2>
        <div className="flex flex-col gap-2">
          <Label htmlFor={fileId}>JSON 파일(4MB까지)</Label>
          <input
            id={fileId}
            name="file"
            type="file"
            accept="application/json,.json"
            required
            className="text-sm file:mr-3 file:rounded-md file:border file:bg-background file:px-3 file:py-1.5 file:text-sm"
          />
        </div>
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? "올리는 중…" : "올리기"}
        </Button>
        {state.message && (
          <div
            role={state.ok ? "status" : "alert"}
            className={
              state.ok
                ? "text-sm text-emerald-700 dark:text-emerald-300"
                : "text-sm text-destructive"
            }
          >
            <p>{state.message}</p>
            {state.errors && state.errors.length > 0 && (
              <ul className="mt-2 list-disc pl-5">
                {state.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </form>
    </div>
  );
}
