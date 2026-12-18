import Link from "next/link";

import { SubmitForm } from "@/components/judge/submit-form";
import { WorkerNotice } from "@/components/judge/worker-notice";
import { getActiveMember } from "@/lib/board/write";
import { getWorkerStatus } from "@/lib/judge/submissions";

/**
 * 제출 영역: 활동 회원에게만 폼을 보여 준다(권한 3중 검사 중 화면 단계).
 * 대회 문제면 contest를 넘긴다. closedMessage가 있으면(대회 시간 밖·접근 불가) 폼 대신 안내만.
 */
export async function SubmitSection({
  problemId,
  returnPath,
  contestId,
  closedMessage,
  submissionsHref,
}: {
  problemId: number;
  /** 로그인 뒤 돌아올 주소 */
  returnPath: string;
  contestId?: number;
  closedMessage?: string;
  /** 오른쪽 위 "내 제출" 링크. 없으면 일반 문제의 제출 현황으로 */
  submissionsHref?: string;
}) {
  const [member, worker] = await Promise.all([getActiveMember(), getWorkerStatus()]);

  let body: React.ReactNode;
  if (closedMessage) {
    body = <Notice>{closedMessage}</Notice>;
  } else if (member.ok) {
    body = (
      <>
        {!worker.online && <WorkerNotice />}
        <SubmitForm problemId={problemId} contestId={contestId} />
      </>
    );
  } else {
    body = (
      <Notice>
        {
          {
            login: (
              <>
                코드를 제출하려면{" "}
                <Link
                  href={`/login?next=${encodeURIComponent(returnPath)}`}
                  className="font-medium underline underline-offset-4"
                >
                  로그인
                </Link>
                해 주세요.
              </>
            ),
            signup: (
              <>
                <Link href="/signup" className="font-medium underline underline-offset-4">
                  가입
                </Link>
                을 마치면 코드를 제출할 수 있습니다.
              </>
            ),
            inactive: "보호자 동의를 기다리거나 이용이 정지된 계정은 코드를 제출할 수 없습니다.",
            role: "코드를 제출할 수 없습니다.",
          }[member.reason]
        }
      </Notice>
    );
  }

  const linkHref =
    submissionsHref ?? `/judge/submissions?problem=${problemId}${member.ok ? "&mine=1" : ""}`;
  const linkLabel = submissionsHref
    ? "내 제출"
    : member.ok
      ? "이 문제의 내 제출"
      : "이 문제의 제출 현황";

  return (
    <section aria-labelledby="submit" className="flex flex-col gap-4 border-t pt-8">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="submit" className="text-lg font-semibold">
          코드 제출
        </h2>
        {(member.ok || !submissionsHref) && (
          <Link
            href={linkHref}
            className="text-sm text-muted-foreground underline-offset-4 hover:underline"
          >
            {linkLabel}
          </Link>
        )}
      </div>
      {body}
    </section>
  );
}

function Notice({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}
