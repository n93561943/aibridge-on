"use client";

import { python } from "@codemirror/lang-python";
import { indentUnit } from "@codemirror/language";
import CodeMirror, { EditorView } from "@uiw/react-codemirror";
import { useTheme } from "next-themes";
import { useMemo } from "react";

/**
 * CodeMirror 6 Python 에디터. 무거우므로 code-editor.tsx가 next/dynamic으로 불러온다.
 * Tab은 들여쓰기에 쓰인다. 키보드로 에디터를 빠져나가려면 Esc를 누른 뒤 Tab을 누른다(CodeMirror 기본 동작).
 */
export default function PythonCodeMirror({
  value,
  onChange,
  labelledBy,
  describedBy,
}: {
  value: string;
  onChange: (value: string) => void;
  labelledBy: string;
  describedBy?: string;
}) {
  const { resolvedTheme } = useTheme();
  const extensions = useMemo(
    () => [
      python(),
      indentUnit.of("    "),
      EditorView.contentAttributes.of({
        "aria-labelledby": labelledBy,
        ...(describedBy ? { "aria-describedby": describedBy } : {}),
        spellcheck: "false",
        autocapitalize: "off",
        autocorrect: "off",
      }),
    ],
    [labelledBy, describedBy],
  );

  return (
    <CodeMirror
      value={value}
      onChange={onChange}
      extensions={extensions}
      theme={resolvedTheme === "dark" ? "dark" : "light"}
      height="360px"
      indentWithTab
      basicSetup={{ foldGutter: false, autocompletion: false, highlightActiveLineGutter: true }}
      className="overflow-hidden rounded-lg border text-sm"
    />
  );
}
