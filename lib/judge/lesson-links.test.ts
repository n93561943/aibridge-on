import { describe, expect, it } from "vitest";

import type { Block } from "@/lib/posts/content";

import { collectJudgeProblemIds } from "./lesson-links";

const judge = (problemId: string, children: Block[] = []): Block => ({
  id: `j${problemId}`,
  type: "judgeLink",
  props: { problemId, label: "" },
  children,
});

describe("collectJudgeProblemIds", () => {
  it("하위 블록까지 모으고 중복·숫자가 아닌 번호는 뺀다", () => {
    const blocks: Block[] = [
      judge("1001"),
      { id: "p", type: "paragraph", props: {}, children: [judge("1002"), judge("1001")] },
      judge("A-1"),
      judge(""),
    ];
    expect(collectJudgeProblemIds(blocks, null)).toEqual([1001, 1002]);
  });

  it("바깥 저지 주소로 설정돼 있으면 모으지 않는다", () => {
    expect(collectJudgeProblemIds([judge("1001")], "https://judge.example.com/p/{id}")).toEqual([]);
  });
});
