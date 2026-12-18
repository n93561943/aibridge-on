import { describe, expect, it } from "vitest";

import { buildJudgeUrl, internalJudgeProblemId, resolveJudgeLink } from "./online-judge";

describe("resolveJudgeLink", () => {
  const external = "https://judge.example.com/problem/{id}";

  it("바깥 주소 형식: 문제 번호를 넣고 새 탭(internal=false)", () => {
    expect(resolveJudgeLink(external, "1001")).toEqual({
      href: "https://judge.example.com/problem/1001",
      internal: false,
    });
    expect(buildJudgeUrl("https://j.example.com/p?id={id}", "A-3")).toBe(
      "https://j.example.com/p?id=A-3",
    );
  });

  it("설정이 비면 사이트 안 문제(/judge/problems/{id})로", () => {
    expect(resolveJudgeLink(null, "1001")).toEqual({
      href: "/judge/problems/1001",
      internal: true,
    });
    expect(resolveJudgeLink("  ", "7")).toEqual({ href: "/judge/problems/7", internal: true });
  });

  it("사이트 안 형식은 숫자 번호만, 경로 조작은 막는다", () => {
    expect(resolveJudgeLink("/judge/problems/{id}", "A-3")).toBeNull();
    expect(resolveJudgeLink("/x/{id}/../../admin", "1")?.href).toBe("/admin");
    expect(resolveJudgeLink("//evil.example.com/{id}", "1")).toBeNull();
  });

  it("형식이 틀리면 null(버튼 준비 중)", () => {
    expect(buildJudgeUrl("https://judge.example.com/problem/", "1001")).toBeNull();
    expect(buildJudgeUrl("javascript:alert({id})", "1")).toBeNull();
  });

  it("문제 번호에 이상한 글자가 있으면 null", () => {
    expect(buildJudgeUrl(external, "")).toBeNull();
    expect(buildJudgeUrl(external, "../admin")).toBeNull();
    expect(buildJudgeUrl(external, "1 2")).toBeNull();
    expect(buildJudgeUrl(external, "x".repeat(21))).toBeNull();
  });

  it("internalJudgeProblemId: 사이트 안 연결일 때만 숫자 번호", () => {
    expect(internalJudgeProblemId(null, "1001")).toBe(1001);
    expect(internalJudgeProblemId(external, "1001")).toBeNull();
    expect(internalJudgeProblemId(null, "A-1")).toBeNull();
  });
});
