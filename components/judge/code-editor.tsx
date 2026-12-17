"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";

const PythonCodeMirror = dynamic(() => import("./python-codemirror"), {
  ssr: false,
  loading: () => (
    <p className="flex h-[360px] items-center justify-center rounded-lg border text-sm text-muted-foreground">
      에디터를 불러오는 중…
    </p>
  ),
});

type Mode = "editor" | "plain";
const MODE_KEY = "judge-editor-mode";

/**
 * 코드 입력(F-13). 기본은 CodeMirror(문법 강조·자동 들여쓰기),
 * 터치 기기에서는 기본으로 일반 입력창을 쓴다(모바일 키보드·자동 수정 문제를 피하려고). 사용자가 바꿀 수 있다.
 */
export function CodeEditor({
  value,
  onChange,
  labelId,
  describedBy,
}: {
  value: string;
  onChange: (value: string) => void;
  labelId: string;
  describedBy?: string;
}) {
  const [mode, setMode] = useState<Mode | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(MODE_KEY);
    if (saved === "editor" || saved === "plain") {
      setMode(saved);
      return;
    }
    setMode(window.matchMedia("(pointer: coarse)").matches ? "plain" : "editor");
  }, []);

  function switchMode() {
    const next = mode === "plain" ? "editor" : "plain";
    setMode(next);
    window.localStorage.setItem(MODE_KEY, next);
  }

  return (
    <div className="flex flex-col gap-2">
      {mode === "plain" ? (
        <textarea
          aria-labelledby={labelId}
          aria-describedby={describedBy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          autoComplete="off"
          wrap="off"
          rows={16}
          className="min-h-[360px] w-full resize-y rounded-lg border bg-background p-3 font-mono text-sm leading-relaxed outline-none focus-visible:ring-2 focus-visible:ring-ring"
          placeholder="여기에 Python 코드를 입력하세요."
        />
      ) : mode === "editor" ? (
        <PythonCodeMirror
          value={value}
          onChange={onChange}
          labelledBy={labelId}
          describedBy={describedBy}
        />
      ) : (
        <div className="h-[360px] rounded-lg border" aria-hidden />
      )}
      <div className="flex justify-end">
        <Button type="button" variant="ghost" size="sm" onClick={switchMode} disabled={!mode}>
          {mode === "plain" ? "코드 에디터로 바꾸기" : "일반 입력창으로 바꾸기"}
        </Button>
      </div>
    </div>
  );
}
