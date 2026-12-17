import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { JudgeMarkdown } from "./markdown";

describe("JudgeMarkdown", () => {
  it("Markdown 서식과 표(GFM)를 렌더링한다", () => {
    render(<JudgeMarkdown>{"**굵게**\n\n| a | b |\n|---|---|\n| 1 | 2 |"}</JudgeMarkdown>);
    expect(screen.getByText("굵게").tagName).toBe("STRONG");
    expect(screen.getByRole("table")).toBeInTheDocument();
  });

  it("raw HTML은 렌더링하지 않는다", () => {
    const { container } = render(
      <JudgeMarkdown>
        {'안녕 <script>alert(1)</script><img src=x onerror="alert(1)">'}
      </JudgeMarkdown>,
    );
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("img")).toBeNull();
  });

  it("javascript: 주소는 지우고, 외부 링크는 새 탭으로 연다", () => {
    render(
      <JudgeMarkdown>{"[나쁜](javascript:alert(1)) [좋은](https://example.com)"}</JudgeMarkdown>,
    );
    expect(screen.getByText("나쁜").getAttribute("href") ?? "").not.toContain("javascript");
    expect(screen.getByText("좋은")).toHaveAttribute("target", "_blank");
  });
});
