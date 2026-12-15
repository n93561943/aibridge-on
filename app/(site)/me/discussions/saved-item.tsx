"use client";

import { BookmarkXIcon } from "lucide-react";
import { useState, useTransition } from "react";

import { PresentButton, TopicCards } from "@/components/content/discussion-topics";
import { Button } from "@/components/ui/button";
import type { BlockSettings, DiscussionTopic } from "@/lib/ai/discussion-schema";

import { setDiscussionSaved } from "../../[...path]/ai-discussion-actions";

const dateFormatter = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeZone: "Asia/Seoul",
});

export type SavedDiscussionItemProps = {
  generationId: string;
  createdAt: string;
  format: BlockSettings["format"] | null;
  level: BlockSettings["level"] | null;
  topics: DiscussionTopic[];
};

/** 보관함의 토론 주제 한 세트. [보관함에서 빼기]를 누르면 바로 목록에서 사라진다. */
export function SavedDiscussionItem({
  generationId,
  createdAt,
  format,
  level,
  topics,
}: SavedDiscussionItemProps) {
  const [removed, setRemoved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (removed) return null;

  return (
    <div className="flex flex-col gap-3 rounded-lg border bg-background p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {dateFormatter.format(new Date(createdAt))}
          {level ? ` · ${level}` : ""}
          {format ? ` · ${format}` : ""}
        </p>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={pending}
          onClick={() =>
            startTransition(async () => {
              const result = await setDiscussionSaved(generationId, false);
              if (!result.ok) return setError(result.message);
              setRemoved(true);
            })
          }
        >
          <BookmarkXIcon aria-hidden />
          보관함에서 빼기
        </Button>
      </div>
      <TopicCards topics={topics} format={format} />
      <div className="flex justify-end">
        <PresentButton topics={topics} format={format} />
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
