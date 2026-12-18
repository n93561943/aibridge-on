// 차시 문서의 "온라인 저지 문제 링크" 블록(F-17)에서 사이트 안 문제 번호를 모은다. 순수 함수.
import type { Block } from "@/lib/posts/content";
import { internalJudgeProblemId } from "@/lib/settings/online-judge";

/** 사이트 안으로 연결되는 문제 번호(중복 제거, 하위 블록 포함). 최대 100개 */
export function collectJudgeProblemIds(
  blocks: Block[],
  template: string | null | undefined,
): number[] {
  const ids = new Set<number>();
  const walk = (list: Block[]) => {
    for (const block of list) {
      if (ids.size >= 100) return;
      if (block.type === "judgeLink" && typeof block.props.problemId === "string") {
        const id = internalJudgeProblemId(template, block.props.problemId);
        if (id !== null) ids.add(id);
      }
      if (Array.isArray(block.children)) walk(block.children);
    }
  };
  walk(blocks);
  return [...ids];
}
