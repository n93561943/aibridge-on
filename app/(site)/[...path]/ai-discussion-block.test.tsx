import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { DiscussionTopic } from "@/lib/ai/discussion-schema";
import type { DiscussionBlockState } from "@/lib/ai/discussion-view";

import { AiDiscussionBlock } from "./ai-discussion-block";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const setDiscussionSaved = vi.fn();
const setDiscussionFeatured = vi.fn();
vi.mock("./ai-discussion-actions", () => ({
  setDiscussionSaved: (...a: unknown[]) => setDiscussionSaved(...a),
  setDiscussionFeatured: (...a: unknown[]) => setDiscussionFeatured(...a),
}));

const POST = "11111111-1111-4111-8111-111111111111";
const GEN = "22222222-2222-4222-8222-222222222222";

const topic = (n: number): DiscussionTopic => ({
  title: `주제 ${n}`,
  context: `배경 ${n}`,
  pro: `찬성 근거 ${n}`,
  con: `반대 근거 ${n}`,
  question: `질문 ${n}`,
  difficulty: "보통",
});
const topics = [topic(1), topic(2), topic(3)];

function blockState(over: Partial<DiscussionBlockState> = {}): DiscussionBlockState {
  return {
    blockId: "ai1",
    settings: { keywords: "", level: "중등", count: 3, format: "찬반" },
    hasSource: true,
    featured: null,
    mine: null,
    ...over,
  };
}

function renderBlock(
  over: Partial<DiscussionBlockState> = {},
  role: "student" | "teacher" | "admin" = "teacher",
  extra: { aiEnabled?: boolean; previewOnly?: boolean } = {},
) {
  return render(
    <AiDiscussionBlock
      postId={POST}
      block={blockState(over)}
      canGenerate={role !== "student"}
      isAdmin={role === "admin"}
      aiEnabled={extra.aiEnabled ?? true}
      previewOnly={extra.previewOnly ?? false}
    />,
  );
}

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

function respond(status: number, body: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(body), { status }));
}

describe("학생·비회원", () => {
  it("대표 공개 주제가 없으면 블록을 숨긴다", () => {
    const { container } = renderBlock({}, "student");
    expect(container).toBeEmptyDOMElement();
  });

  it("대표 공개 주제만 보이고 생성 버튼은 없다", () => {
    renderBlock({ featured: { generationId: GEN, topics } }, "student");
    expect(screen.getByText("주제 1")).toBeInTheDocument();
    expect(screen.getAllByText("찬성")).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /토론 주제 만들기/ })).toBeNull();
    expect(screen.getByRole("button", { name: /수업 화면으로 크게 보기/ })).toBeInTheDocument();
  });

  it("자유·가치판단 형식은 관점 A·B로 표시한다", () => {
    renderBlock(
      {
        settings: { keywords: "", level: "고등", count: 3, format: "가치판단" },
        featured: { generationId: GEN, topics },
      },
      "student",
    );
    expect(screen.getAllByText("관점 A")).toHaveLength(3);
  });
});

describe("교사·관리자", () => {
  it("본문·키워드가 모두 없으면 버튼을 비활성화하고 이유를 보여 준다", () => {
    renderBlock({ hasSource: false });
    expect(screen.getByRole("button", { name: /토론 주제 만들기/ })).toBeDisabled();
    expect(screen.getByText("차시 본문이나 키워드가 있어야 생성할 수 있습니다.")).toBeVisible();
  });

  it("AI가 꺼져 있거나 미리보기면 만들 수 없다", () => {
    renderBlock({}, "teacher", { aiEnabled: false });
    expect(screen.getByRole("button", { name: /토론 주제 만들기/ })).toBeDisabled();
    expect(screen.getByText("지금은 AI 토론 주제 기능이 꺼져 있습니다.")).toBeVisible();
  });

  it("생성 요청: postId·blockId·추가 요청만 보내고 결과 카드를 보여 준다", async () => {
    respond(200, {
      ok: true,
      generationId: GEN,
      topics,
      reused: false,
      isSaved: false,
      isFeatured: false,
    });
    renderBlock();
    fireEvent.change(screen.getByLabelText("추가 요청 (선택)"), {
      target: { value: "게임 사례로" },
    });
    fireEvent.click(screen.getByRole("button", { name: /토론 주제 만들기/ }));
    expect(await screen.findByText("주제 3")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/ai/discussion");
    expect(JSON.parse(init.body)).toEqual({
      postId: POST,
      blockId: "ai1",
      extraRequest: "게임 사례로",
    });
    expect(screen.getByRole("button", { name: /다시 만들기/ })).toBeEnabled();
    // 교사에게는 대표 공개 버튼이 없다
    expect(screen.queryByRole("button", { name: /대표 주제로 공개/ })).toBeNull();
  });

  it("10분 안 같은 요청으로 재사용되면 안내한다", async () => {
    respond(200, {
      ok: true,
      generationId: GEN,
      topics,
      reused: true,
      isSaved: true,
      isFeatured: false,
    });
    renderBlock();
    fireEvent.click(screen.getByRole("button", { name: /토론 주제 만들기/ }));
    expect(await screen.findByText(/10분 안에 같은 요청이 있어/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /보관함에서 빼기/ })).toBeInTheDocument();
  });

  it("한도·예산 등 실패하면 서버 안내 문구를 그대로 보여 준다", async () => {
    respond(429, {
      ok: false,
      code: "budget",
      message: "이번 달 AI 사용 예산을 모두 써서 생성이 멈췄습니다.",
    });
    renderBlock();
    fireEvent.click(screen.getByRole("button", { name: /토론 주제 만들기/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("이번 달 AI 사용 예산");
  });

  it("새로고침해도 마지막 결과를 보여 주고, 보관함 저장을 바꾼다", async () => {
    setDiscussionSaved.mockResolvedValueOnce({ ok: true });
    renderBlock({ mine: { generationId: GEN, topics, isSaved: false, isFeatured: false } });
    expect(screen.getByText("주제 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /내 보관함에 저장/ }));
    await waitFor(() => expect(setDiscussionSaved).toHaveBeenCalledWith(GEN, true));
    expect(await screen.findByRole("button", { name: /보관함에서 빼기/ })).toBeInTheDocument();
  });

  it("관리자는 대표 주제로 공개할 수 있다", async () => {
    setDiscussionFeatured.mockResolvedValueOnce({ ok: true });
    renderBlock(
      { mine: { generationId: GEN, topics, isSaved: false, isFeatured: false } },
      "admin",
    );
    fireEvent.click(screen.getByRole("button", { name: /대표 주제로 공개/ }));
    await waitFor(() => expect(setDiscussionFeatured).toHaveBeenCalledWith(GEN, true));
    expect(await screen.findByRole("button", { name: /대표 공개 해제/ })).toBeInTheDocument();
    expect(refresh).toHaveBeenCalled();
  });
});
