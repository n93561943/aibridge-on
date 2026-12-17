// 채점 판정(SPEC F-13). 순수 함수 — Piston 호출은 주입받는다(단위 테스트·워커 공용).
// 워커도 가져다 쓰므로 `@/` 별칭·server-only를 쓰지 않는다.
//
// 판정 순서(J0에서 Piston 응답을 실측해 정함, worker/README.md 표 참고):
//   compile.code !== 0  → COMPILE_ERROR (Python에는 컴파일 단계가 없어 나오지 않는다)
//   run.status === "TO" → TIME_LIMIT_EXCEEDED
//   status "OL"         → WRONG_ANSWER (출력 제한 초과)
//   status "EL"         → RUNTIME_ERROR (오류 출력 제한 초과)
//   status "XX"         → SYSTEM_ERROR (Piston 내부 오류)
//   code 137 / SIGKILL  → MEMORY_LIMIT_EXCEEDED  (code !== 0보다 먼저 검사)
//   code !== 0          → RUNTIME_ERROR (Python 문법 오류도 여기로 온다)
// Piston은 TO·OL·EL에도 signal SIGKILL을 붙여 보내므로(piston api src/job.js) 상태를 SIGKILL보다 먼저 본다.
//   출력 불일치          → WRONG_ANSWER
//   모두 통과            → ACCEPTED
// 첫 실패에서 멈춘다. time_ms·memory_kb는 실행한 테스트케이스 중 최댓값.

import type { Execute, PistonStage } from "./piston";
import type { JudgeLanguage } from "./language";

export const FINAL_STATUSES = [
  "ACCEPTED",
  "WRONG_ANSWER",
  "TIME_LIMIT_EXCEEDED",
  "MEMORY_LIMIT_EXCEEDED",
  "RUNTIME_ERROR",
  "COMPILE_ERROR",
  "SYSTEM_ERROR",
] as const;

export type FinalStatus = (typeof FINAL_STATUSES)[number];

export const SYSTEM_ERROR_MESSAGE = "채점 서버 오류가 발생했습니다.";
const ERROR_MESSAGE_MAX = 4000;

export type JudgeTestCase = {
  input: string;
  expected_output: string;
  is_sample: boolean;
};

export type JudgeJob = {
  language: JudgeLanguage;
  sourceCode: string;
  timeLimitMs: number;
  memoryLimitKb: number;
  testCases: JudgeTestCase[];
};

export type JudgeResult = {
  status: FinalStatus;
  timeMs: number | null;
  memoryKb: number | null;
  /** 제출자에게 보여 줄 메시지(본인·관리자만 읽음). 히든 케이스 내용이 섞이지 않게 만든다. */
  errorMessage: string | null;
  /** 워커 로그용 상세(화면에 보이지 않음) */
  detail?: string;
};

/** 출력 정규화: \r\n → \n, 각 줄 끝 공백 제거, 전체 앞뒤 공백 제거 */
export function normalizeOutput(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/, ""))
    .join("\n")
    .trim();
}

export function outputsMatch(actual: string, expected: string): boolean {
  return normalizeOutput(actual) === normalizeOutput(expected);
}

/** 정상 종료(출력 비교로 넘어감)면 null, 아니면 판정 */
export function classifyRun(stage: PistonStage): FinalStatus | null {
  if (stage.status === "TO") return "TIME_LIMIT_EXCEEDED";
  if (stage.status === "OL") return "WRONG_ANSWER";
  if (stage.status === "EL") return "RUNTIME_ERROR";
  if (stage.status === "XX") return "SYSTEM_ERROR";
  if (stage.code === 137 || stage.signal === "SIGKILL") return "MEMORY_LIMIT_EXCEEDED";
  if (stage.code !== 0) return "RUNTIME_ERROR";
  return null;
}

// Python 내장 예외 이름. 히든 케이스에서는 stderr 대신 이 목록에 있는 이름만 알려 준다.
// (사용자 코드가 입력값을 stderr에 찍거나 입력값으로 예외 클래스를 만들어 히든 케이스를 빼내지 못하게)
const PYTHON_BUILTIN_ERRORS = new Set([
  "ArithmeticError",
  "AssertionError",
  "AttributeError",
  "BufferError",
  "EOFError",
  "Exception",
  "FloatingPointError",
  "ImportError",
  "IndentationError",
  "IndexError",
  "KeyError",
  "KeyboardInterrupt",
  "LookupError",
  "MemoryError",
  "ModuleNotFoundError",
  "NameError",
  "NotImplementedError",
  "OSError",
  "OverflowError",
  "RecursionError",
  "ReferenceError",
  "RuntimeError",
  "StopIteration",
  "SyntaxError",
  "SystemError",
  "TabError",
  "TypeError",
  "UnboundLocalError",
  "UnicodeDecodeError",
  "UnicodeEncodeError",
  "UnicodeError",
  "ValueError",
  "ZeroDivisionError",
]);

/** stderr 마지막 줄에서 예외 이름을 뽑는다. 내장 예외가 아니면 null */
export function pythonErrorName(stderr: string): string | null {
  const lines = stderr
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const last = lines.at(-1);
  if (!last) return null;
  const match = /^([A-Za-z_][A-Za-z0-9_]*)(?::|$)/.exec(last);
  if (!match || !PYTHON_BUILTIN_ERRORS.has(match[1])) return null;
  return match[1];
}

/** 너무 긴 오류 메시지는 뒷부분(트레이스백의 핵심)을 남기고 자른다 */
export function truncateTail(text: string, max = ERROR_MESSAGE_MAX): string {
  const trimmed = text.trim();
  if (trimmed.length <= max) return trimmed;
  return `…\n${trimmed.slice(trimmed.length - (max - 2))}`;
}

function runtimeErrorMessage(stage: PistonStage, testCase: JudgeTestCase): string {
  // 예제는 이미 공개된 입력이므로 stderr를 그대로 보여 준다.
  if (testCase.is_sample) {
    const stderr = stage.stderr || stage.message || "";
    return truncateTail(stderr) || "실행 중 오류가 발생했습니다.";
  }
  const name = pythonErrorName(stage.stderr);
  return name
    ? `숨겨진 테스트케이스에서 오류가 발생했습니다 (${name}).`
    : "숨겨진 테스트케이스에서 오류가 발생했습니다.";
}

function systemError(detail: string, timeMs: number | null, memoryKb: number | null): JudgeResult {
  return { status: "SYSTEM_ERROR", timeMs, memoryKb, errorMessage: SYSTEM_ERROR_MESSAGE, detail };
}

/** 제출 1건을 테스트케이스 순서대로 채점한다. execute가 던지면 SYSTEM_ERROR. */
export async function judgeSubmission(job: JudgeJob, execute: Execute): Promise<JudgeResult> {
  if (job.testCases.length === 0) {
    return systemError("테스트케이스가 없는 문제", null, null);
  }

  let timeMs: number | null = null;
  let memoryKb: number | null = null;

  for (const [index, testCase] of job.testCases.entries()) {
    let result;
    try {
      result = await execute({
        language: job.language,
        sourceCode: job.sourceCode,
        stdin: testCase.input,
        timeLimitMs: job.timeLimitMs,
        memoryLimitKb: job.memoryLimitKb,
      });
    } catch (error) {
      return systemError(`테스트 ${index + 1}: ${(error as Error).message}`, timeMs, memoryKb);
    }

    // 컴파일 오류는 입력과 무관하므로 메시지를 그대로 보여 준다.
    if (result.compile && result.compile.code !== 0) {
      const message = truncateTail(result.compile.stderr || result.compile.stdout || "");
      return {
        status: "COMPILE_ERROR",
        timeMs: null,
        memoryKb: null,
        errorMessage: message || "컴파일 오류가 발생했습니다.",
      };
    }

    const run = result.run;
    if (typeof run.cpu_time === "number") timeMs = Math.max(timeMs ?? 0, run.cpu_time);
    if (typeof run.memory === "number") {
      memoryKb = Math.max(memoryKb ?? 0, Math.ceil(run.memory / 1024));
    }

    const verdict = classifyRun(run);
    const detail = `테스트 ${index + 1}/${job.testCases.length}`;
    switch (verdict) {
      case null:
        if (!outputsMatch(run.stdout, testCase.expected_output)) {
          return { status: "WRONG_ANSWER", timeMs, memoryKb, errorMessage: null, detail };
        }
        continue;
      case "TIME_LIMIT_EXCEEDED":
      case "MEMORY_LIMIT_EXCEEDED":
        return { status: verdict, timeMs, memoryKb, errorMessage: null, detail };
      case "WRONG_ANSWER":
        return {
          status: "WRONG_ANSWER",
          timeMs,
          memoryKb,
          errorMessage: "출력이 너무 깁니다.",
          detail: `${detail} 출력 제한 초과`,
        };
      case "SYSTEM_ERROR":
        return systemError(`${detail} Piston 내부 오류: ${run.message ?? ""}`, timeMs, memoryKb);
      case "RUNTIME_ERROR":
        return {
          status: "RUNTIME_ERROR",
          timeMs,
          memoryKb,
          errorMessage: runtimeErrorMessage(run, testCase),
          detail,
        };
      default:
        return systemError(`${detail} 알 수 없는 판정 ${verdict}`, timeMs, memoryKb);
    }
  }

  return { status: "ACCEPTED", timeMs, memoryKb, errorMessage: null };
}
