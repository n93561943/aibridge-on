"use client";

import { ChevronLeftIcon, ChevronRightIcon, PresentationIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { BlockSettings, DiscussionTopic } from "@/lib/ai/discussion-schema";
import { cn } from "@/lib/utils";

import { CopyButton } from "./copy-button";

type Format = BlockSettings["format"];

/** 찬반 형식은 찬성·반대, 자유·가치판단은 두 관점 */
export function sideLabels(format: Format | null): [string, string] {
  return format === "찬반" || format === null ? ["찬성", "반대"] : ["관점 A", "관점 B"];
}

const DIFFICULTY_CLASS: Record<DiscussionTopic["difficulty"], string> = {
  쉬움: "bg-emerald-100 text-emerald-900",
  보통: "bg-sky-100 text-sky-900",
  어려움: "bg-amber-100 text-amber-900",
};

export function topicText(topic: DiscussionTopic, format: Format | null): string {
  const [a, b] = sideLabels(format);
  return [
    `[토론 주제] ${topic.title}`,
    `배경: ${topic.context}`,
    `${a}: ${topic.pro}`,
    `${b}: ${topic.con}`,
    `생각 질문: ${topic.question}`,
  ].join("\n");
}

/** 토론 주제 카드 목록(AI가 만든 글자는 텍스트로만 그린다) */
export function TopicCards({
  topics,
  format,
}: {
  topics: DiscussionTopic[];
  format: Format | null;
}) {
  const [a, b] = sideLabels(format);
  return (
    <ol className="grid gap-3">
      {topics.map((topic, i) => (
        <li key={i} className="flex flex-col gap-2 rounded-lg border bg-background p-4">
          <div className="flex items-start gap-2">
            <span className="mt-0.5 text-sm font-semibold text-muted-foreground tabular-nums">
              {i + 1}
            </span>
            <p className="flex-1 font-semibold break-keep">{topic.title}</p>
            <span
              className={cn(
                "shrink-0 rounded-full px-2 py-0.5 text-xs font-medium",
                DIFFICULTY_CLASS[topic.difficulty],
              )}
            >
              {topic.difficulty}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">{topic.context}</p>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
            <div className="rounded-md bg-sky-50 p-2 dark:bg-sky-950/40">
              <dt className="font-semibold">{a}</dt>
              <dd>{topic.pro}</dd>
            </div>
            <div className="rounded-md bg-rose-50 p-2 dark:bg-rose-950/40">
              <dt className="font-semibold">{b}</dt>
              <dd>{topic.con}</dd>
            </div>
          </dl>
          <p className="text-sm">
            <span className="font-semibold">생각 질문</span> {topic.question}
          </p>
          <div className="flex justify-end">
            <CopyButton text={topicText(topic, format)} label={`${i + 1}번 주제 복사`} />
          </div>
        </li>
      ))}
    </ol>
  );
}

/** 생성 중 자리 표시(카드 모양) */
export function TopicSkeleton({ count }: { count: number }) {
  return (
    <div className="grid gap-3" aria-hidden>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="flex animate-pulse flex-col gap-2 rounded-lg border p-4">
          <div className="h-5 w-3/4 rounded bg-muted" />
          <div className="h-4 w-full rounded bg-muted" />
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="h-12 rounded bg-muted" />
            <div className="h-12 rounded bg-muted" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** [수업 화면으로 크게 보기]: 한 주제씩 크게, ←·→로 넘기고 Esc로 닫는다. */
export function PresentButton({
  topics,
  format,
}: {
  topics: DiscussionTopic[];
  format: Format | null;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button type="button" variant="outline" onClick={() => setOpen(true)}>
        <PresentationIcon aria-hidden />
        수업 화면으로 크게 보기
      </Button>
      {open && <Presentation topics={topics} format={format} onClose={() => setOpen(false)} />}
    </>
  );
}

function Presentation({
  topics,
  format,
  onClose,
}: {
  topics: DiscussionTopic[];
  format: Format | null;
  onClose: () => void;
}) {
  const [index, setIndex] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const [a, b] = sideLabels(format);
  const topic = topics[index];
  const go = useCallback(
    (delta: number) => setIndex((i) => Math.min(topics.length - 1, Math.max(0, i + delta))),
    [topics.length],
  );
  const close = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => {});
    onClose();
  }, [onClose]);

  useEffect(() => {
    const el = ref.current;
    el?.focus();
    // 브라우저 전체 화면은 지원·허용될 때만(실패해도 화면 가득 보기는 그대로)
    el?.requestFullscreen?.().catch(() => {});
    const onFullscreenChange = () => {
      if (!document.fullscreenElement) onClose();
    };
    document.addEventListener("fullscreenchange", onFullscreenChange);
    return () => document.removeEventListener("fullscreenchange", onFullscreenChange);
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-modal="true"
      aria-label="토론 주제 발표 화면"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === "Escape") close();
        if (e.key === "ArrowRight" || e.key === "PageDown" || e.key === " ") {
          e.preventDefault();
          go(1);
        }
        if (e.key === "ArrowLeft" || e.key === "PageUp") {
          e.preventDefault();
          go(-1);
        }
      }}
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background p-4 outline-none sm:p-10"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-muted-foreground sm:text-lg" aria-live="polite">
          토론 주제 {index + 1} / {topics.length} · {topic.difficulty}
        </p>
        <Button type="button" variant="outline" onClick={close}>
          <XIcon aria-hidden />
          닫기
        </Button>
      </div>
      <div className="mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center gap-6 py-6 break-keep">
        <h2 className="text-2xl leading-snug font-bold sm:text-5xl">{topic.title}</h2>
        <p className="text-lg text-muted-foreground sm:text-2xl">{topic.context}</p>
        <div className="grid gap-4 text-lg sm:grid-cols-2 sm:text-2xl">
          <div className="rounded-xl bg-sky-50 p-4 dark:bg-sky-950/40">
            <p className="font-bold">{a}</p>
            <p>{topic.pro}</p>
          </div>
          <div className="rounded-xl bg-rose-50 p-4 dark:bg-rose-950/40">
            <p className="font-bold">{b}</p>
            <p>{topic.con}</p>
          </div>
        </div>
        <p className="text-lg sm:text-2xl">
          <span className="font-bold">생각 질문</span> {topic.question}
        </p>
      </div>
      <div className="flex justify-between gap-2">
        <Button type="button" variant="outline" disabled={index === 0} onClick={() => go(-1)}>
          <ChevronLeftIcon aria-hidden />
          이전
        </Button>
        <Button
          type="button"
          variant="outline"
          disabled={index === topics.length - 1}
          onClick={() => go(1)}
        >
          다음
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
    </div>
  );
}
