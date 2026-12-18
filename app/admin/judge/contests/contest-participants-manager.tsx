"use client";

import { useRouter } from "next/navigation";
import { useId, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { AdminContestParticipant } from "@/lib/judge/admin-contests";

import { addContestParticipant, removeContestParticipant } from "./actions";

/** 참가자 관리(비공개 대회 접근 권한): 닉네임·이메일로 넣기, 빼기 */
export function ContestParticipantsManager({
  contestId,
  isPublic,
  participants,
}: {
  contestId: number;
  isPublic: boolean;
  participants: AdminContestParticipant[];
}) {
  const router = useRouter();
  const uid = useId();
  const [query, setQuery] = useState("");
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

  return (
    <section
      aria-labelledby={`${uid}-title`}
      className="flex flex-col gap-3 rounded-xl border bg-background p-4"
    >
      <h3 id={`${uid}-title`} className="font-semibold">
        참가자 {participants.length}명
      </h3>
      <p className="text-xs text-muted-foreground">
        {isPublic
          ? "공개 대회는 참가자를 넣지 않아도 누구나 참여합니다. 참가자로 넣은 회원은 제출이 없어도 스코어보드에 보입니다."
          : "비공개 대회는 여기 넣은 회원과 관리자만 대회를 보고 제출할 수 있습니다."}
      </p>
      {participants.length > 0 && (
        <ul className="divide-y rounded-lg border">
          {participants.map((p) => (
            <li key={p.userId} className="flex items-center gap-2 px-3 py-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {p.nickname}
                {p.email && <span className="ml-2 text-xs text-muted-foreground">{p.email}</span>}
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={pending}
                onClick={() => run(() => removeContestParticipant({ contestId, userId: p.userId }))}
                aria-label={`${p.nickname} 참가자에서 빼기`}
              >
                빼기
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(
            () => addContestParticipant({ contestId, query }),
            () => setQuery(""),
          );
        }}
        className="flex flex-wrap items-end gap-2"
        noValidate
      >
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <Label htmlFor={`${uid}-query`}>닉네임 또는 이메일</Label>
          <Input
            id={`${uid}-query`}
            value={query}
            maxLength={200}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <Button type="submit" variant="outline" disabled={pending}>
          참가자 넣기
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
