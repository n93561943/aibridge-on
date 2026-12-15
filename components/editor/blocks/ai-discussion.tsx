"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { MessagesSquareIcon } from "lucide-react";

import { FORMATS, LEVELS } from "@/lib/ai/discussion-schema";

const COUNTS = [3, 4, 5] as const;

const FIELD = "h-8 rounded-md border bg-background px-2";

/**
 * AI 토론 주제 블록(F-09): 관리자는 키워드·대상 수준·주제 개수·토론 형식만 정한다.
 * 공개 화면에서는 교사 이상에게 [토론 주제 만들기] 버튼이, 학생·비회원에게는 대표 공개된 주제만 보인다.
 */
export const aiDiscussionBlock = createReactBlockSpec(
  {
    type: "aiDiscussion",
    propSchema: {
      keywords: { default: "" },
      level: { default: "중등", values: [...LEVELS] },
      count: { default: 3, values: [...COUNTS] },
      format: { default: "찬반", values: [...FORMATS] },
    },
    content: "none",
  },
  {
    render: function AiDiscussion({ block, editor }) {
      const { keywords, level, count, format } = block.props;
      const update = (props: Partial<typeof block.props>) => editor.updateBlock(block, { props });

      return (
        <div
          contentEditable={false}
          className="flex w-full flex-col gap-2 rounded-lg border border-sky-300 bg-sky-50/60 p-3 dark:bg-sky-950/40"
        >
          <p className="inline-flex items-center gap-1 text-sm font-semibold">
            <MessagesSquareIcon className="size-4" aria-hidden />
            AI 토론 주제
          </p>
          {editor.isEditable ? (
            <div className="flex flex-wrap gap-x-3 gap-y-2 text-sm">
              <label className="flex items-center gap-1">
                대상
                <select
                  className={FIELD}
                  value={level}
                  onChange={(e) => update({ level: e.target.value as typeof level })}
                >
                  {LEVELS.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                주제 수
                <select
                  className={FIELD}
                  value={count}
                  onChange={(e) => update({ count: Number(e.target.value) as typeof count })}
                >
                  {COUNTS.map((v) => (
                    <option key={v} value={v}>
                      {v}개
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-1">
                형식
                <select
                  className={FIELD}
                  value={format}
                  onChange={(e) => update({ format: e.target.value as typeof format })}
                >
                  {FORMATS.map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
              <label className="flex min-w-0 flex-1 basis-60 items-center gap-1">
                키워드
                <input
                  className={`${FIELD} min-w-0 flex-1`}
                  defaultValue={keywords}
                  maxLength={200}
                  placeholder="선택, 예: 딥페이크, 저작권"
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    if (value !== keywords) update({ keywords: value });
                  }}
                />
              </label>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {level} · {count}개 · {format}
              {keywords ? ` · ${keywords}` : ""}
            </p>
          )}
          <p className="text-xs text-muted-foreground">
            공개 화면에서 교사·관리자가 이 차시 본문(교사 전용 박스 제외)과 키워드로 토론 주제를
            만듭니다. 학생·비회원에게는 관리자가 대표로 공개한 주제만 보입니다.
          </p>
        </div>
      );
    },
  },
);
