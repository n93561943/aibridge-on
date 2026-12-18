// 채점 스모크 테스트(SPEC 12.5 J2 완료 기준): 로컬 Piston으로 A+B를 여러 코드로 채점해 기대 판정이 나오는지 본다.
// DB는 쓰지 않는다.
//   docker compose -f worker/docker-compose.yml up -d piston && ./worker/install-runtimes.sh
//   npm run judge:smoke            (PISTON_URL로 주소를 바꿀 수 있다)

import { createPistonExecutor } from "../../lib/judge/piston";
import { judgeSubmission, type FinalStatus, type JudgeJob } from "../../lib/judge/verdict";

const execute = createPistonExecutor(process.env.PISTON_URL || "http://127.0.0.1:2000");

const testCases: JudgeJob["testCases"] = [
  { input: "1 2\n", expected_output: "3\n", is_sample: true },
  { input: "5 4\n", expected_output: "9\n", is_sample: false },
  { input: "9 9\n", expected_output: "18\n", is_sample: false },
];

type Case = {
  name: string;
  source: string;
  expected: FinalStatus;
  /** 오류 메시지 검사(선택) */
  check?: (message: string | null) => boolean;
};

const cases: Case[] = [
  { name: "정답", source: "a, b = map(int, input().split())\nprint(a + b)", expected: "ACCEPTED" },
  {
    name: "정답(줄 끝 공백·\\r\\n)",
    source: "import sys\na, b = map(int, input().split())\nsys.stdout.write(f'{a + b}  \\r\\n\\n')",
    expected: "ACCEPTED",
  },
  {
    name: "오답",
    source: "a, b = map(int, input().split())\nprint(a - b)",
    expected: "WRONG_ANSWER",
  },
  {
    name: "런타임 에러(예제)",
    source: "print(1 // 0)",
    expected: "RUNTIME_ERROR",
    check: (m) => Boolean(m?.includes("ZeroDivisionError") && m.includes("Traceback")),
  },
  {
    name: "문법 오류 → RE",
    source: "print(1 +",
    expected: "RUNTIME_ERROR",
    check: (m) => Boolean(m?.includes("SyntaxError")),
  },
  {
    name: "히든 케이스 입력 유출 시도",
    source:
      "import sys\nline = input()\nif line == '1 2':\n    print(3)\nelse:\n    print(line, file=sys.stderr)\n    raise ValueError(line)",
    expected: "RUNTIME_ERROR",
    check: (m) => m === "숨겨진 테스트케이스에서 오류가 발생했습니다 (ValueError).",
  },
  { name: "무한 루프 → TLE", source: "while True:\n    pass", expected: "TIME_LIMIT_EXCEEDED" },
  {
    name: "잠자기 → TLE(벽시계)",
    source: "import time\ntime.sleep(10)",
    expected: "TIME_LIMIT_EXCEEDED",
  },
  {
    name: "메모리 초과 → MLE",
    source: "a = [0] * (300 * 1024 * 1024)\nprint(len(a))",
    expected: "MEMORY_LIMIT_EXCEEDED",
  },
  {
    // 샌드박스가 바깥 네트워크를 막는지(접속되면 3을 찍어 정답이 되므로 실패로 드러난다)
    name: "외부 네트워크 접속 차단",
    source:
      "import socket\ninput()\nsocket.create_connection(('1.1.1.1', 80), timeout=3)\nprint(3)",
    expected: "RUNTIME_ERROR",
    check: (m) => Boolean(m?.includes("OSError")),
  },
  {
    name: "출력 초과 → WA",
    source: "import sys\nsys.stdout.write('x' * (3 * 1024 * 1024))",
    expected: "WRONG_ANSWER",
    check: (m) => m === "출력이 너무 깁니다.",
  },
];

async function main() {
  let failed = 0;
  for (const c of cases) {
    const started = Date.now();
    const result = await judgeSubmission(
      {
        language: "python",
        sourceCode: c.source,
        timeLimitMs: 1000,
        memoryLimitKb: 131072,
        testCases,
      },
      execute,
    );
    const ok = result.status === c.expected && (c.check ? c.check(result.errorMessage) : true);
    if (!ok) failed += 1;
    console.log(
      `${ok ? "✅" : "❌"} ${c.name.padEnd(24)} ${result.status.padEnd(22)} ` +
        `time=${result.timeMs ?? "-"}ms mem=${result.memoryKb ?? "-"}KB (${Date.now() - started}ms)` +
        (ok
          ? ""
          : `\n    기대: ${c.expected}, 메시지: ${JSON.stringify(result.errorMessage)} ${result.detail ?? ""}`),
    );
  }
  console.log(failed === 0 ? "\n모든 스모크 테스트 통과" : `\n실패 ${failed}건`);
  process.exit(failed === 0 ? 0 : 1);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
