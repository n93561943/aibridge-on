"use client";

import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { useUnsavedChangesWarning } from "@/components/editor/use-unsaved-changes-warning";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DIFFICULTIES, difficultyLabels } from "@/lib/judge/constants";
import { problemInputSchema, TEST_CASES_MAX, type ProblemInput } from "@/lib/judge/problem-schema";

import { saveProblem } from "../actions";

type FormValues = Required<ProblemInput>;
type TestCase = FormValues["testCases"][number];

export const emptyProblem: FormValues = {
  title: "",
  description: "",
  inputFormat: "",
  outputFormat: "",
  timeLimitMs: 1000,
  memoryLimitMb: 128,
  difficulty: 1,
  isPublic: true,
  testCases: [
    { input: "", expectedOutput: "", isSample: true },
    { input: "", expectedOutput: "", isSample: false },
  ],
};

const textareaClass =
  "w-full rounded-lg border bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

/** zod 오류 경로를 폼 칸 이름으로: ["testCases", 0, "input"] → "testCases.0.input" */
function collectErrors(issues: { path: PropertyKey[]; message: string }[]) {
  const errors: Record<string, string> = {};
  for (const issue of issues) errors[issue.path.map(String).join(".") || "form"] ??= issue.message;
  return errors;
}

/** 문제 만들기·수정(F-14). 테스트케이스는 화면 순서대로 채점된다. */
export function ProblemForm({ id, initial }: { id: number | null; initial: FormValues }) {
  const router = useRouter();
  const uid = useId();
  const [values, setValues] = useState<FormValues>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [dirty, setDirty] = useState(false);
  const [pending, startTransition] = useTransition();
  useUnsavedChangesWarning(dirty && !pending);

  const fid = (name: string) => `${uid}-${name}`;

  function update<K extends keyof FormValues>(key: K, value: FormValues[K]) {
    setValues((v) => ({ ...v, [key]: value }));
    setDirty(true);
  }

  function updateCase(index: number, patch: Partial<TestCase>) {
    update(
      "testCases",
      values.testCases.map((c, i) => (i === index ? { ...c, ...patch } : c)),
    );
  }

  function moveCase(index: number, delta: -1 | 1) {
    const next = [...values.testCases];
    const [item] = next.splice(index, 1);
    next.splice(index + delta, 0, item);
    update("testCases", next);
  }

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = problemInputSchema.safeParse(values);
    if (!parsed.success) {
      setErrors(collectErrors(parsed.error.issues));
      setMessage({ text: "입력 내용을 확인해 주세요.", ok: false });
      return;
    }
    startTransition(async () => {
      const result = await saveProblem(id, values);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setMessage({ text: result.message, ok: false });
        return;
      }
      setErrors({});
      setDirty(false);
      if (id === null) {
        router.push(`/admin/judge/problems/${result.id}?created=1`);
      } else {
        setMessage({ text: "저장했습니다.", ok: true });
        router.refresh();
      }
    });
  }

  const err = (key: string) => errors[key];
  const described = (key: string, hint?: boolean) =>
    [hint && fid(`${key}-hint`), err(key) && fid(`${key}-error`)].filter(Boolean).join(" ") ||
    undefined;
  const errorText = (name: string) =>
    err(name) ? (
      <p id={fid(`${name}-error`)} className="text-sm text-destructive">
        {err(name)}
      </p>
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-4 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">문제</legend>

        <div className="flex flex-col gap-2">
          <Label htmlFor={fid("title")}>제목</Label>
          <Input
            id={fid("title")}
            value={values.title}
            maxLength={100}
            onChange={(e) => update("title", e.target.value)}
            aria-invalid={!!err("title") || undefined}
            aria-describedby={described("title")}
          />
          {errorText("title")}
        </div>

        {(
          [
            [
              "description",
              "문제 설명",
              10,
              "Markdown으로 씁니다(표·코드 블록 가능, HTML은 보이지 않음).",
            ],
            ["inputFormat", "입력 설명", 3, undefined],
            ["outputFormat", "출력 설명", 3, undefined],
          ] as const
        ).map(([key, label, rows, hint]) => (
          <div key={key} className="flex flex-col gap-2">
            <Label htmlFor={fid(key)}>{label}</Label>
            <textarea
              id={fid(key)}
              rows={rows}
              value={values[key]}
              onChange={(e) => update(key, e.target.value)}
              className={textareaClass}
              aria-invalid={!!err(key) || undefined}
              aria-describedby={described(key, Boolean(hint))}
            />
            {hint && (
              <p id={fid(`${key}-hint`)} className="text-xs text-muted-foreground">
                {hint}
              </p>
            )}
            {errorText(key)}
          </div>
        ))}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="flex flex-col gap-2">
            <Label htmlFor={fid("timeLimitMs")}>시간 제한(ms)</Label>
            <Input
              id={fid("timeLimitMs")}
              type="number"
              inputMode="numeric"
              min={100}
              max={10000}
              step={100}
              value={Number.isNaN(values.timeLimitMs) ? "" : values.timeLimitMs}
              onChange={(e) => update("timeLimitMs", e.target.valueAsNumber)}
              aria-invalid={!!err("timeLimitMs") || undefined}
              aria-describedby={described("timeLimitMs")}
            />
            {errorText("timeLimitMs")}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={fid("memoryLimitMb")}>메모리 제한(MB)</Label>
            <Input
              id={fid("memoryLimitMb")}
              type="number"
              inputMode="numeric"
              min={16}
              max={512}
              value={Number.isNaN(values.memoryLimitMb) ? "" : values.memoryLimitMb}
              onChange={(e) => update("memoryLimitMb", e.target.valueAsNumber)}
              aria-invalid={!!err("memoryLimitMb") || undefined}
              aria-describedby={described("memoryLimitMb")}
            />
            {errorText("memoryLimitMb")}
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor={fid("difficulty")}>난이도</Label>
            <select
              id={fid("difficulty")}
              value={values.difficulty}
              onChange={(e) => update("difficulty", Number(e.target.value))}
              className="h-9 rounded-md border bg-transparent px-2 text-base md:text-sm"
            >
              {DIFFICULTIES.map((d) => (
                <option key={d} value={d}>
                  {d} · {difficultyLabels[d]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex items-start gap-2">
          <input
            id={fid("isPublic")}
            type="checkbox"
            checked={values.isPublic}
            onChange={(e) => update("isPublic", e.target.checked)}
            className="mt-0.5 size-5 accent-primary"
            aria-describedby={fid("isPublic-hint")}
          />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor={fid("isPublic")} className="font-normal">
              공개
            </Label>
            <p id={fid("isPublic-hint")} className="text-xs text-muted-foreground">
              끄면 관리자만 볼 수 있습니다(대회 전용 문제). 제출 기록이 있는 문제는 삭제 대신
              비공개로 바꿉니다.
            </p>
          </div>
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-4 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">테스트케이스</legend>
        <p className="text-sm text-muted-foreground">
          위에서부터 순서대로 채점합니다. 예제로 지정한 케이스만 문제 화면에 보이고, 나머지는
          숨겨집니다(1개 이상 예제 필요, 최대 {TEST_CASES_MAX}개, 한 칸 1MB까지).
        </p>
        {err("testCases") && (
          <p role="alert" className="text-sm text-destructive">
            {err("testCases")}
          </p>
        )}

        <ol className="flex flex-col gap-4">
          {values.testCases.map((c, i) => (
            <li key={i} className="flex flex-col gap-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold">테스트케이스 {i + 1}</h3>
                <div className="flex items-center gap-1">
                  <input
                    id={fid(`case-${i}-sample`)}
                    type="checkbox"
                    checked={c.isSample}
                    onChange={(e) => updateCase(i, { isSample: e.target.checked })}
                    className="size-5 accent-primary"
                  />
                  <Label htmlFor={fid(`case-${i}-sample`)} className="mr-2 font-normal">
                    예제로 공개
                  </Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={i === 0}
                    onClick={() => moveCase(i, -1)}
                    aria-label={`테스트케이스 ${i + 1} 위로`}
                  >
                    <ArrowUp aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={i === values.testCases.length - 1}
                    onClick={() => moveCase(i, 1)}
                    aria-label={`테스트케이스 ${i + 1} 아래로`}
                  >
                    <ArrowDown aria-hidden />
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    disabled={values.testCases.length === 1}
                    onClick={() =>
                      update(
                        "testCases",
                        values.testCases.filter((_, j) => j !== i),
                      )
                    }
                    aria-label={`테스트케이스 ${i + 1} 삭제`}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {(
                  [
                    ["input", "입력"],
                    ["expectedOutput", "기대 출력"],
                  ] as const
                ).map(([key, label]) => {
                  const name = `testCases.${i}.${key}`;
                  return (
                    <div key={key} className="flex min-w-0 flex-col gap-1">
                      <Label htmlFor={fid(name)} className="text-xs">
                        테스트케이스 {i + 1} {label}
                      </Label>
                      <textarea
                        id={fid(name)}
                        rows={4}
                        wrap="off"
                        spellCheck={false}
                        value={c[key]}
                        onChange={(e) => updateCase(i, { [key]: e.target.value })}
                        className={`${textareaClass} font-mono`}
                        aria-invalid={!!err(name) || undefined}
                        aria-describedby={described(name)}
                      />
                      {errorText(name)}
                    </div>
                  );
                })}
              </div>
            </li>
          ))}
        </ol>

        <Button
          type="button"
          variant="outline"
          disabled={values.testCases.length >= TEST_CASES_MAX}
          onClick={() =>
            update("testCases", [
              ...values.testCases,
              { input: "", expectedOutput: "", isSample: false },
            ])
          }
          className="self-start"
        >
          <Plus aria-hidden /> 테스트케이스 추가
        </Button>
      </fieldset>

      <div className="flex flex-col-reverse items-stretch gap-3 sm:flex-row sm:items-center sm:justify-end">
        {message && (
          <p
            role={message.ok ? "status" : "alert"}
            className={
              message.ok
                ? "text-sm text-emerald-700 dark:text-emerald-300"
                : "text-sm text-destructive"
            }
          >
            {message.text}
          </p>
        )}
        <Button type="submit" disabled={pending}>
          {pending ? "저장하는 중…" : id === null ? "문제 만들기" : "저장"}
        </Button>
      </div>
    </form>
  );
}
