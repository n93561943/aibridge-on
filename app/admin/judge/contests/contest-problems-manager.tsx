"use client";

import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminContestProblem } from "@/lib/judge/admin-contests";
import { nextContestLabel } from "@/lib/judge/contest";

import { addContestProblem, removeContestProblem, reorderContestProblems } from "./actions";

/** 대회 문제 관리: 문제 번호 + 라벨로 넣기, 빼기, 순서 바꾸기 */
export function ContestProblemsManager({
  contestId,
  problems,
}: {
  contestId: number;
  problems: AdminContestProblem[];
}) {
  const router = useRouter();
  const uid = useId();
  const [problemId, setProblemId] = useState("");
  const [label, setLabel] = useState(nextContestLabel(problems.map((p) => p.label)));
  const [message, setMessage] = useState<{ text: string; ok: boolean } | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<{ ok: boolean; message?: string }>, after?: () => void) {
    startTransition(async () => {
      const result = await action();
      setMessage(result.message ? { text: result.message, ok: result.ok } : null);
      if (result.ok) {
        after?.();
        router.refresh();
      }
    });
  }

  function onAdd(event: React.FormEvent) {
    event.preventDefault();
    const id = Number(problemId);
    if (!Number.isInteger(id) || id <= 0) {
      setMessage({ text: "문제 번호를 입력해 주세요.", ok: false });
      return;
    }
    run(
      () => addContestProblem({ contestId, problemId: id, label }),
      () => {
        setProblemId("");
        setLabel(nextContestLabel([...problems.map((p) => p.label), label.toUpperCase()]));
      },
    );
  }

  function move(index: number, delta: -1 | 1) {
    const labels = problems.map((p) => p.label);
    const [item] = labels.splice(index, 1);
    labels.splice(index + delta, 0, item);
    run(() => reorderContestProblems({ contestId, labels }));
  }

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="flex flex-col gap-3 rounded-xl border bg-background p-4"
    >
      <h3 id={`${uid}-title`} className="font-semibold">
        대회 문제
      </h3>
      <p className="text-xs text-muted-foreground">
        대회 전용 문제는 문제 관리에서 &lsquo;공개&rsquo;를 끈 채로 넣으세요. 비공개 문제는 대회가
        시작되면 볼 수 있는 사람에게만 대회 화면에서 보입니다. 제출이 있는 문제는 뺄 수 없습니다.
      </p>
      {problems.length === 0 ? (
        <p className="text-sm text-muted-foreground">아직 문제가 없습니다.</p>
      ) : (
        <ul className="divide-y rounded-lg border">
          {problems.map((p, i) => (
            <li key={p.label} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="w-8 shrink-0 font-mono font-semibold">{p.label}</span>
              <span className="min-w-0 flex-1 break-keep">
                <Link
                  href={`/admin/judge/problems/${p.problemId}`}
                  className="underline-offset-4 hover:underline"
                >
                  <span className="font-mono text-muted-foreground">{p.problemId}</span> {p.title}
                </Link>
                {!p.isPublic && (
                  <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-xs text-foreground">
                    비공개
                  </span>
                )}
                {p.submissionCount > 0 && (
                  <span className="ml-2 text-xs text-muted-foreground">
                    제출 {p.submissionCount}
                  </span>
                )}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pending || i === 0}
                onClick={() => move(i, -1)}
                aria-label={`${p.label} 위로`}
              >
                <ArrowUp />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pending || i === problems.length - 1}
                onClick={() => move(i, 1)}
                aria-label={`${p.label} 아래로`}
              >
                <ArrowDown />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={pending || p.submissionCount > 0}
                onClick={() => {
                  if (
                    window.confirm(
                      `${p.label}번 문제를 대회에서 뺄까요? (문제 자체는 지워지지 않습니다)`,
                    )
                  ) {
                    run(() => removeContestProblem({ contestId, label: p.label }));
                  }
                }}
                aria-label={`${p.label} 대회에서 빼기`}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={onAdd} className="flex flex-wrap items-end gap-2" noValidate>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${uid}-label`}>라벨</Label>
          <Input
            id={`${uid}-label`}
            value={label}
            maxLength={2}
            onChange={(e) => setLabel(e.target.value.toUpperCase())}
            className="w-16 font-mono"
          />
        </div>
        <div className="flex flex-col gap-1">
          <Label htmlFor={`${uid}-problem`}>문제 번호</Label>
          <Input
            id={`${uid}-problem`}
            inputMode="numeric"
            value={problemId}
            onChange={(e) => setProblemId(e.target.value.replace(/\D/g, ""))}
            className="w-28"
          />
        </div>
        <Button type="submit" variant="outline" disabled={pending}>
          문제 넣기
        </Button>
      </form>
      {message && (
        <p
          role={message.ok ? "status" : "alert"}
          className={`text-sm ${message.ok ? "text-emerald-700 dark:text-emerald-300" : "text-destructive"}`}
        >
          {message.text}
        </p>
      )}
    </section>
  );
}
