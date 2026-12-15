"use client";

import {
  BookmarkCheckIcon,
  BookmarkIcon,
  MegaphoneIcon,
  MegaphoneOffIcon,
  MessagesSquareIcon,
  SparklesIcon,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";

import { PresentButton, TopicCards, TopicSkeleton } from "@/components/content/discussion-topics";
import { Button } from "@/components/ui/button";
import { EXTRA_REQUEST_MAX } from "@/lib/ai/discussion-schema";
import type { DiscussionBlockState, GeneratedSet } from "@/lib/ai/discussion-view";

import { setDiscussionFeatured, setDiscussionSaved } from "./ai-discussion-actions";

type Props = {
  postId: string;
  block: DiscussionBlockState;
  canGenerate: boolean;
  isAdmin: boolean;
  aiEnabled: boolean;
  /** 관리자 미리보기(초안·미공개 수정본): 공개된 차시에서만 만들 수 있다 */
  previewOnly: boolean;
};

const REUSED_NOTE =
  "10분 안에 같은 요청이 있어 직전 결과를 다시 보여 줍니다. 새 주제가 필요하면 추가 요청을 바꿔 보세요.";

/**
 * 차시 본문 속 AI 토론 주제 블록(F-09 화면 동작).
 * 학생·비회원: 대표 공개 주제만(없으면 블록을 숨김). 교사·관리자: 생성·복사·발표·보관함, 관리자는 대표 공개.
 */
export function AiDiscussionBlock(props: Props) {
  const { block, canGenerate } = props;
  if (!canGenerate) {
    if (!block.featured) return null;
    return (
      <Section>
        <TopicCards topics={block.featured.topics} format={block.settings?.format ?? null} />
        <div className="flex flex-wrap gap-2">
          <PresentButton topics={block.featured.topics} format={block.settings?.format ?? null} />
        </div>
      </Section>
    );
  }
  return <TeacherPanel {...props} />;
}

function Section({ children, meta }: { children: React.ReactNode; meta?: string }) {
  return (
    <section
      aria-label="AI 토론 주제"
      className="my-6 flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50/40 p-4 dark:bg-sky-950/20 print:break-inside-avoid"
    >
      <h2 className="inline-flex items-center gap-2 text-lg font-bold">
        <MessagesSquareIcon className="size-5" aria-hidden />
        토론 주제
        {meta && <span className="text-sm font-normal text-muted-foreground">{meta}</span>}
      </h2>
      {children}
    </section>
  );
}

type ApiResult =
  ({ ok: true; reused: boolean } & GeneratedSet) | { ok: false; code: string; message: string };

function TeacherPanel({ postId, block, isAdmin, aiEnabled, previewOnly }: Props) {
  const router = useRouter();
  const settings = block.settings;
  const [current, setCurrent] = useState<GeneratedSet | null>(block.mine);
  const [extra, setExtra] = useState("");
  const [loading, setLoading] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (!loading) return;
    setElapsed(0);
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => clearInterval(timer);
  }, [loading]);

  const blockedReason = previewOnly
    ? "미리보기에서는 만들 수 없습니다. 차시를 공개한 뒤 공개 화면에서 만들어 주세요."
    : !settings
      ? "블록 설정(대상 수준·주제 개수·토론 형식)이 올바르지 않습니다. 관리자에게 알려 주세요."
      : !block.hasSource
        ? "차시 본문이나 키워드가 있어야 생성할 수 있습니다."
        : !aiEnabled
          ? "지금은 AI 토론 주제 기능이 꺼져 있습니다."
          : null;

  async function generate() {
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/ai/discussion", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId, blockId: block.blockId, extraRequest: extra }),
      });
      const data = (await res.json().catch(() => null)) as ApiResult | null;
      if (!data) {
        setError("처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.");
      } else if (!data.ok) {
        setError(data.message);
      } else {
        setCurrent({
          generationId: data.generationId,
          topics: data.topics,
          isSaved: data.isSaved,
          isFeatured: data.isFeatured,
        });
        if (data.reused) setNotice(REUSED_NOTE);
      }
    } catch {
      setError("서버에 연결하지 못했습니다. 네트워크를 확인하고 다시 시도해 주세요.");
    } finally {
      setLoading(false);
    }
  }

  function toggleSaved() {
    if (!current) return;
    const next = !current.isSaved;
    startTransition(async () => {
      const result = await setDiscussionSaved(current.generationId, next);
      if (!result.ok) return setError(result.message);
      setError(null);
      setCurrent({ ...current, isSaved: next });
      setNotice(next ? "내 보관함에 저장했습니다." : "내 보관함에서 뺐습니다.");
    });
  }

  function toggleFeatured() {
    if (!current) return;
    const next = !current.isFeatured;
    startTransition(async () => {
      const result = await setDiscussionFeatured(current.generationId, next);
      if (!result.ok) return setError(result.message);
      setError(null);
      setCurrent({ ...current, isFeatured: next });
      setNotice(
        next
          ? "대표 주제로 공개했습니다. 학생과 비회원에게 이 주제가 보입니다."
          : "대표 공개를 해제했습니다.",
      );
      router.refresh();
    });
  }

  const format = settings?.format ?? null;
  const meta = settings
    ? `${settings.level} · ${settings.count}개 · ${settings.format}${settings.keywords ? ` · ${settings.keywords}` : ""}`
    : undefined;
  const showFeatured = block.featured && block.featured.generationId !== current?.generationId;

  return (
    <Section meta={meta}>
      <p className="text-xs text-muted-foreground print:hidden">
        교사·관리자에게만 보이는 영역입니다. 이 차시 본문(교사 전용 박스 제외)과 키워드로 AI가 토론
        주제를 만듭니다. 결과는 꼭 검토한 뒤 수업에 쓰세요.
      </p>

      {showFeatured && block.featured && (
        <details className="rounded-lg border bg-background p-3">
          <summary className="cursor-pointer text-sm font-medium">
            학생에게 공개된 대표 주제 보기
          </summary>
          <div className="mt-3">
            <TopicCards topics={block.featured.topics} format={format} />
          </div>
        </details>
      )}

      <div className="flex flex-col gap-2 print:hidden">
        <label htmlFor={`extra-${block.blockId}`} className="text-sm font-medium">
          추가 요청 (선택)
        </label>
        <textarea
          id={`extra-${block.blockId}`}
          value={extra}
          onChange={(e) => setExtra(e.target.value.slice(0, EXTRA_REQUEST_MAX))}
          maxLength={EXTRA_REQUEST_MAX}
          rows={2}
          disabled={loading}
          placeholder="예: 게임을 좋아하는 반이라 게임 사례로"
          className="w-full rounded-md border bg-background px-3 py-2 text-sm"
        />
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            onClick={generate}
            disabled={loading || blockedReason !== null}
            aria-describedby={blockedReason ? `reason-${block.blockId}` : undefined}
          >
            <SparklesIcon aria-hidden />
            {current ? "다시 만들기" : "토론 주제 만들기"}
          </Button>
          <span className="text-xs text-muted-foreground tabular-nums">
            {extra.length}/{EXTRA_REQUEST_MAX}
          </span>
        </div>
        {blockedReason && (
          <p id={`reason-${block.blockId}`} className="text-sm text-muted-foreground">
            {blockedReason}
          </p>
        )}
      </div>

      <div aria-live="polite" className="flex flex-col gap-2 empty:hidden">
        {loading && (
          <p role="status" className="text-sm text-muted-foreground">
            토론 주제를 만들고 있습니다… {elapsed}초 (보통 15~20초 걸립니다)
          </p>
        )}
        {notice && !loading && (
          <p role="status" className="text-sm text-sky-900 dark:text-sky-200">
            {notice}
          </p>
        )}
      </div>
      {error && !loading && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}

      {loading ? (
        <TopicSkeleton count={settings?.count ?? 3} />
      ) : (
        current && (
          <>
            <TopicCards topics={current.topics} format={format} />
            <div className="flex flex-wrap gap-2 print:hidden">
              <PresentButton topics={current.topics} format={format} />
              <Button type="button" variant="outline" disabled={pending} onClick={toggleSaved}>
                {current.isSaved ? <BookmarkCheckIcon aria-hidden /> : <BookmarkIcon aria-hidden />}
                {current.isSaved ? "보관함에서 빼기" : "내 보관함에 저장"}
              </Button>
              {isAdmin && (
                <Button type="button" variant="outline" disabled={pending} onClick={toggleFeatured}>
                  {current.isFeatured ? (
                    <MegaphoneOffIcon aria-hidden />
                  ) : (
                    <MegaphoneIcon aria-hidden />
                  )}
                  {current.isFeatured ? "대표 공개 해제" : "대표 주제로 공개"}
                </Button>
              )}
            </div>
          </>
        )
      )}
    </Section>
  );
}
