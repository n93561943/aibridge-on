import { NextResponse } from "next/server";

import { parseSubmissionId } from "@/lib/judge/status";
import { getSubmission, getWorkerStatus } from "@/lib/judge/submissions";

export const dynamic = "force-dynamic";

/**
 * 제출 결과 폴링용(F-13: 결과 화면이 1초마다 부른다). 소스 코드는 돌려주지 않는다.
 * 오류 메시지는 본인·관리자에게만(getSubmission이 RLS로 가른다).
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const id = parseSubmissionId((await params).id);
  const submission = id ? await getSubmission(id) : null;
  if (!submission) {
    return NextResponse.json({ message: "제출을 찾을 수 없습니다." }, { status: 404 });
  }
  const worker = await getWorkerStatus();
  return NextResponse.json(
    {
      status: submission.status,
      timeMs: submission.timeMs,
      memoryKb: submission.memoryKb,
      judgedAt: submission.judgedAt,
      errorMessage: submission.errorMessage,
      workerOnline: worker.online,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
