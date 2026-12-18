"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { useUnsavedChangesWarning } from "@/components/editor/use-unsaved-changes-warning";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { contestInputSchema, type ContestInput } from "@/lib/judge/contest";

import { saveContest } from "./actions";

type FormValues = Required<ContestInput>;

const textareaClass =
  "w-full rounded-lg border bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm";

/** 대회 만들기·수정(F-16). 시각은 한국 시간으로 입력한다. */
export function ContestForm({ id, initial }: { id: number | null; initial: FormValues }) {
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

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    const parsed = contestInputSchema.safeParse(values);
    if (!parsed.success) {
      const next: Record<string, string> = {};
      for (const issue of parsed.error.issues)
        next[String(issue.path[0] ?? "form")] ??= issue.message;
      setErrors(next);
      setMessage({ text: "입력 내용을 확인해 주세요.", ok: false });
      return;
    }
    startTransition(async () => {
      const result = await saveContest(id, values);
      if (!result.ok) {
        setErrors(result.errors ?? {});
        setMessage({ text: result.message, ok: false });
        return;
      }
      setErrors({});
      setDirty(false);
      if (id === null) {
        router.push(`/admin/judge/contests/${result.id}?created=1`);
      } else {
        setMessage({ text: "저장했습니다.", ok: true });
        router.refresh();
      }
    });
  }

  const describedBy = (name: string, hint = false) =>
    [hint && fid(`${name}-hint`), errors[name] && fid(`${name}-error`)].filter(Boolean).join(" ") ||
    undefined;
  const errorText = (name: string) =>
    errors[name] ? (
      <p id={fid(`${name}-error`)} className="text-sm text-destructive">
        {errors[name]}
      </p>
    ) : null;

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-4 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">대회</legend>
        <div className="flex flex-col gap-2">
          <Label htmlFor={fid("title")}>제목</Label>
          <Input
            id={fid("title")}
            value={values.title}
            maxLength={200}
            onChange={(e) => update("title", e.target.value)}
            aria-invalid={!!errors.title || undefined}
            aria-describedby={describedBy("title")}
          />
          {errorText("title")}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={fid("description")}>설명</Label>
          <textarea
            id={fid("description")}
            value={values.description}
            rows={5}
            maxLength={20000}
            onChange={(e) => update("description", e.target.value)}
            aria-invalid={!!errors.description || undefined}
            aria-describedby={describedBy("description", true)}
            className={textareaClass}
          />
          <p id={fid("description-hint")} className="text-xs text-muted-foreground">
            Markdown으로 씁니다. 대회 규칙·안내를 적어 두세요.
          </p>
          {errorText("description")}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              ["startAt", "시작(한국 시간)"],
              ["endAt", "종료(한국 시간)"],
            ] as const
          ).map(([name, label]) => (
            <div key={name} className="flex flex-col gap-2">
              <Label htmlFor={fid(name)}>{label}</Label>
              <Input
                id={fid(name)}
                type="datetime-local"
                value={values[name]}
                onChange={(e) => update(name, e.target.value)}
                aria-invalid={!!errors[name] || undefined}
                aria-describedby={describedBy(name)}
              />
              {errorText(name)}
            </div>
          ))}
        </div>
        <div className="flex items-start gap-2">
          <input
            id={fid("isPublic")}
            type="checkbox"
            checked={values.isPublic}
            onChange={(e) => update("isPublic", e.target.checked)}
            className="mt-1 size-4"
            aria-describedby={fid("isPublic-hint")}
          />
          <div className="flex flex-col gap-0.5">
            <Label htmlFor={fid("isPublic")} className="font-normal">
              공개 대회
            </Label>
            <p id={fid("isPublic-hint")} className="text-xs text-muted-foreground">
              공개 대회는 누구나 보고 활동 회원 누구나 제출할 수 있습니다. 끄면 아래에 넣은 참가자와
              관리자만 볼 수 있고, 다른 사람에게는 대회가 없는 것처럼 보입니다.
            </p>
          </div>
        </div>
      </fieldset>

      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-emerald-700 dark:text-emerald-300" : "text-destructive"}`}
        >
          {message.text}
        </p>
      )}
      <Button type="submit" className="h-10 self-start" disabled={pending}>
        {pending ? "저장하는 중…" : id === null ? "대회 만들기" : "저장"}
      </Button>
    </form>
  );
}
