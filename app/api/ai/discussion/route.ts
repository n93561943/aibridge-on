import { NextResponse } from "next/server";

import { GENERATE_ERRORS } from "@/lib/ai/discussion";
import { generateDiscussionOnServer } from "@/lib/ai/discussion-server";
import { getGenerationFlags } from "@/lib/ai/discussion-view";

export const dynamic = "force-dynamic";
// 실측 응답 12~20초 + 검증 실패 시 재시도 1회(SDK 시간 제한 45초)
export const maxDuration = 120;

const MAX_BODY = 4000;

function fail(code: keyof typeof GENERATE_ERRORS) {
  const { status, message } = GENERATE_ERRORS[code];
  return NextResponse.json({ ok: false, code, message }, { status });
}

/** 다른 사이트에서 로그인 쿠키를 실어 보내는 요청(CSRF)을 막는다: Origin이 이 사이트여야 한다. */
function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

/**
 * AI 토론 주제 생성(F-09, 교사 이상). 권한·한도·예산 검사와 Claude 호출은 lib/ai가 한다.
 * 본문은 postId·blockId로 서버가 DB에서 직접 읽는다(요청 본문의 차시 내용은 받지 않는다).
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) return fail("forbidden");

  const raw = await request.text();
  if (raw.length > MAX_BODY) return fail("invalid_request");
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return fail("invalid_request");
  }
  if (!body || typeof body !== "object") return fail("invalid_request");
  const { postId, blockId, extraRequest } = body as Record<string, unknown>;

  const result = await generateDiscussionOnServer({ postId, blockId, extraRequest });
  if (!result.ok) {
    return NextResponse.json(
      { ok: false, code: result.code, message: result.message },
      { status: result.status },
    );
  }
  const flags = await getGenerationFlags(result.generationId);
  return NextResponse.json({
    ok: true,
    generationId: result.generationId,
    topics: result.topics,
    reused: result.reused,
    ...flags,
  });
}
