"use client";

import { createReactBlockSpec } from "@blocknote/react";
import { CodeXmlIcon, ExternalLinkIcon } from "lucide-react";

import { JUDGE_PROBLEM_ID, resolveJudgeLink } from "@/lib/settings/online-judge";

import { useEditorSettings } from "../editor-context";

/**
 * 온라인 저지 문제 링크: 문제 번호만 저장하고, 주소는 site_settings의 형식으로 만든다.
 * 형식이 비어 있으면 사이트 안 문제(/judge/problems/{id})로 연결한다(D12, F-17).
 * 편집 화면에서는 작성 중인 글을 떠나지 않도록 사이트 안 링크도 새 탭으로 연다.
 */
export const judgeLinkBlock = createReactBlockSpec(
  {
    type: "judgeLink",
    propSchema: {
      problemId: { default: "" },
      label: { default: "" },
    },
    content: "none",
  },
  {
    render: function JudgeLink({ block, editor }) {
      const { judgeUrlTemplate } = useEditorSettings();
      const { problemId, label } = block.props;
      const link = resolveJudgeLink(judgeUrlTemplate, problemId);
      const url = link?.href ?? null;
      const text = label || (problemId ? `${problemId}번 문제 풀기` : "문제 풀기");

      return (
        <div contentEditable={false} className="flex w-full flex-col gap-2 rounded-lg border p-3">
          {editor.isEditable && (
            <div className="flex flex-wrap gap-2 text-sm">
              <label className="flex items-center gap-1">
                문제 번호
                <input
                  className="h-8 w-28 rounded-md border px-2"
                  defaultValue={problemId}
                  maxLength={20}
                  placeholder="예: 1000"
                  onBlur={(e) => {
                    const value = e.target.value.trim();
                    if (value === problemId) return;
                    if (value && !JUDGE_PROBLEM_ID.test(value)) {
                      e.target.value = problemId;
                      window.alert("문제 번호는 영문·숫자·하이픈만 쓸 수 있습니다(20자 이하).");
                      return;
                    }
                    editor.updateBlock(block, { props: { problemId: value } });
                  }}
                />
              </label>
              <label className="flex min-w-0 flex-1 basis-56 items-center gap-1">
                버튼 글자
                <input
                  className="h-8 min-w-0 flex-1 rounded-md border px-2"
                  defaultValue={label}
                  maxLength={50}
                  placeholder="비우면 'N번 문제 풀기'"
                  onBlur={(e) => {
                    if (e.target.value !== label)
                      editor.updateBlock(block, { props: { label: e.target.value } });
                  }}
                />
              </label>
            </div>
          )}
          {url ? (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex w-fit items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              <CodeXmlIcon className="size-4" aria-hidden />
              {text}
              <ExternalLinkIcon className="size-3.5" aria-label="새 탭" />
            </a>
          ) : (
            <span
              aria-disabled="true"
              className="inline-flex w-fit cursor-not-allowed items-center gap-2 rounded-lg bg-muted px-4 py-2 text-sm font-medium text-muted-foreground"
            >
              <CodeXmlIcon className="size-4" aria-hidden />
              {text} (준비 중)
            </span>
          )}
          {editor.isEditable && link?.internal && (
            <p className="text-xs text-muted-foreground">
              사이트 온라인 저지의 {problemId}번 문제로 연결됩니다. 로그인한 회원에게는 문제 제목과
              해결 여부가 함께 보입니다.
            </p>
          )}
          {editor.isEditable && problemId && !link && (
            <p className="text-xs text-muted-foreground">
              사이트 온라인 저지 문제 번호는 숫자입니다. 바깥 저지를 쓰려면 관리자 설정에서 주소
              형식을 정하세요.
            </p>
          )}
        </div>
      );
    },
  },
);
