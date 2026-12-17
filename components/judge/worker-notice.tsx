import { TriangleAlert } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

/** 채점 서버 하트비트가 60초 넘게 끊겼을 때(SPEC 12.1). 제출은 받아 두고 서버가 돌아오면 채점한다. */
export function WorkerNotice({
  context = "submit",
  className,
}: {
  /** submit: 제출 폼 위, result: 채점 대기 중인 결과 화면 */
  context?: "submit" | "result";
  className?: string;
}) {
  return (
    <Alert variant="warning" className={className}>
      <TriangleAlert aria-hidden />
      <AlertTitle>채점 서버 점검 중</AlertTitle>
      <AlertDescription>
        {context === "submit"
          ? "지금 제출하면 채점 대기 상태로 저장되고, 채점 서버가 돌아오면 순서대로 채점됩니다."
          : "채점 서버가 돌아오면 순서대로 채점됩니다. 이 화면은 결과가 나오면 자동으로 바뀝니다."}
      </AlertDescription>
    </Alert>
  );
}
