import { describe, expect, it, vi } from "vitest";

import type { Execute, PistonResult, PistonStage } from "./piston";
import {
  classifyRun,
  judgeSubmission,
  normalizeOutput,
  outputsMatch,
  pythonErrorName,
  SYSTEM_ERROR_MESSAGE,
  truncateTail,
  type JudgeJob,
} from "./verdict";

function stage(overrides: Partial<PistonStage> = {}): PistonStage {
  return {
    stdout: "",
    stderr: "",
    code: 0,
    signal: null,
    status: null,
    cpu_time: 10,
    memory: 10 * 1024 * 1024,
    ...overrides,
  };
}

function job(overrides: Partial<JudgeJob> = {}): JudgeJob {
  return {
    language: "python",
    sourceCode: "print(sum(map(int, input().split())))",
    timeLimitMs: 1000,
    memoryLimitKb: 131072,
    testCases: [
      { input: "1 2\n", expected_output: "3\n", is_sample: true },
      { input: "5 4\n", expected_output: "9\n", is_sample: false },
      { input: "9 9\n", expected_output: "18\n", is_sample: false },
    ],
    ...overrides,
  };
}

/** 테스트케이스마다 돌려줄 결과를 순서대로 정한 가짜 Piston */
function fakeExecute(...results: PistonResult[]): Execute & ReturnType<typeof vi.fn> {
  const fn = vi.fn<Execute>();
  for (const result of results) fn.mockResolvedValueOnce(result);
  return fn as Execute & ReturnType<typeof vi.fn>;
}

describe("normalizeOutput / outputsMatch", () => {
  it("\\r\\n·줄 끝 공백·앞뒤 빈 줄을 무시한다", () => {
    expect(normalizeOutput("1 2  \r\n3\t\r\n\r\n")).toBe("1 2\n3");
    expect(outputsMatch("3\n\n\n", "3")).toBe(true);
    expect(outputsMatch("  3", "3")).toBe(true);
    expect(outputsMatch("\r3\r", "3")).toBe(true);
  });

  it("줄 가운데 공백·줄 순서 차이는 오답이다", () => {
    expect(outputsMatch("1  2", "1 2")).toBe(false);
    expect(outputsMatch("1\n2", "2\n1")).toBe(false);
    expect(outputsMatch("12", "1\n2")).toBe(false);
  });
});

describe("classifyRun (J0 실측 Piston 응답)", () => {
  it("시간 초과 → TLE (SIGKILL이 함께 와도 TLE가 먼저)", () => {
    expect(classifyRun(stage({ status: "TO", signal: "SIGKILL", code: null }))).toBe(
      "TIME_LIMIT_EXCEEDED",
    );
  });

  it("종료 코드 137 → MLE (0이 아닌 종료 코드보다 먼저)", () => {
    expect(classifyRun(stage({ status: "RE", code: 137 }))).toBe("MEMORY_LIMIT_EXCEEDED");
    expect(classifyRun(stage({ status: "SG", code: null, signal: "SIGKILL" }))).toBe(
      "MEMORY_LIMIT_EXCEEDED",
    );
  });

  it("출력 초과 → WA, 오류 출력 초과 → RE (Piston이 SIGKILL을 같이 보내도 MLE가 아님)", () => {
    expect(classifyRun(stage({ status: "OL", code: null, signal: "SIGKILL" }))).toBe(
      "WRONG_ANSWER",
    );
    expect(classifyRun(stage({ status: "EL", code: null, signal: "SIGKILL" }))).toBe(
      "RUNTIME_ERROR",
    );
  });

  it("Piston 내부 오류 → SYSTEM_ERROR", () => {
    expect(classifyRun(stage({ status: "XX", code: null }))).toBe("SYSTEM_ERROR");
  });

  it("0이 아닌 종료 코드·시그널 → RE, 정상 종료 → null(출력 비교)", () => {
    expect(classifyRun(stage({ status: "RE", code: 1 }))).toBe("RUNTIME_ERROR");
    expect(classifyRun(stage({ status: "SG", code: null, signal: "SIGSEGV" }))).toBe(
      "RUNTIME_ERROR",
    );
    expect(classifyRun(stage())).toBeNull();
  });
});

describe("pythonErrorName / truncateTail", () => {
  it("트레이스백 마지막 줄에서 내장 예외 이름만 뽑는다", () => {
    const traceback =
      'Traceback (most recent call last):\n  File "main.py", line 1\nValueError: invalid literal\n';
    expect(pythonErrorName(traceback)).toBe("ValueError");
    expect(pythonErrorName("ZeroDivisionError: division by zero")).toBe("ZeroDivisionError");
    expect(pythonErrorName("RecursionError")).toBe("RecursionError");
  });

  it("사용자가 만든 예외·임의 출력은 이름을 알려 주지 않는다", () => {
    expect(pythonErrorName("히든입력값")).toBeNull();
    expect(pythonErrorName("SECRET_INPUT_42: x")).toBeNull();
    expect(pythonErrorName("")).toBeNull();
  });

  it("긴 메시지는 뒷부분을 남긴다", () => {
    const long = `${"a".repeat(5000)}ValueError: 끝`;
    const cut = truncateTail(long, 100);
    expect(cut.length).toBe(100);
    expect(cut.endsWith("ValueError: 끝")).toBe(true);
    expect(truncateTail("  짧음 \n")).toBe("짧음");
  });
});

describe("judgeSubmission", () => {
  it("모두 맞으면 ACCEPTED, 시간·메모리는 최댓값", async () => {
    const execute = fakeExecute(
      { run: stage({ stdout: "3\n", cpu_time: 20, memory: 8 * 1024 * 1024 }) },
      { run: stage({ stdout: "9\n", cpu_time: 45, memory: 9 * 1024 * 1024 + 1 }) },
      { run: stage({ stdout: "18", cpu_time: 30, memory: 7 * 1024 * 1024 }) },
    );
    const result = await judgeSubmission(job(), execute);
    expect(result).toEqual({
      status: "ACCEPTED",
      timeMs: 45,
      memoryKb: 9 * 1024 + 1,
      errorMessage: null,
    });
    expect(execute).toHaveBeenCalledTimes(3);
    expect(execute).toHaveBeenNthCalledWith(2, {
      language: "python",
      sourceCode: job().sourceCode,
      stdin: "5 4\n",
      timeLimitMs: 1000,
      memoryLimitKb: 131072,
    });
  });

  it("첫 실패에서 멈춘다(WA)", async () => {
    const execute = fakeExecute(
      { run: stage({ stdout: "3\n" }) },
      { run: stage({ stdout: "8\n" }) },
    );
    const result = await judgeSubmission(job(), execute);
    expect(result.status).toBe("WRONG_ANSWER");
    expect(result.errorMessage).toBeNull();
    expect(execute).toHaveBeenCalledTimes(2);
  });

  it("TLE·MLE는 메시지 없이 끝난다", async () => {
    const tle = await judgeSubmission(
      job(),
      fakeExecute({ run: stage({ status: "TO", signal: "SIGKILL", code: null, cpu_time: 1000 }) }),
    );
    expect(tle).toMatchObject({ status: "TIME_LIMIT_EXCEEDED", timeMs: 1000, errorMessage: null });

    const mle = await judgeSubmission(
      job(),
      fakeExecute({ run: stage({ status: "RE", code: 137 }) }),
    );
    expect(mle).toMatchObject({ status: "MEMORY_LIMIT_EXCEEDED", errorMessage: null });
  });

  it("예제에서 난 런타임 오류는 stderr를 보여 준다", async () => {
    const stderr =
      'Traceback (most recent call last):\n  File "main.py", line 1\nZeroDivisionError: division by zero\n';
    const result = await judgeSubmission(
      job(),
      fakeExecute({ run: stage({ status: "RE", code: 1, stderr }) }),
    );
    expect(result.status).toBe("RUNTIME_ERROR");
    expect(result.errorMessage).toBe(stderr.trim());
  });

  it("히든 케이스에서 난 런타임 오류는 stderr를 숨기고 내장 예외 이름만 알려 준다", async () => {
    const leaked = "5 4\nTraceback (most recent call last):\nValueError: 5 4";
    const result = await judgeSubmission(
      job(),
      fakeExecute(
        { run: stage({ stdout: "3" }) },
        { run: stage({ status: "RE", code: 1, stderr: leaked }) },
      ),
    );
    expect(result.status).toBe("RUNTIME_ERROR");
    expect(result.errorMessage).toBe("숨겨진 테스트케이스에서 오류가 발생했습니다 (ValueError).");
    expect(result.errorMessage).not.toContain("5 4");

    const custom = await judgeSubmission(
      job(),
      fakeExecute(
        { run: stage({ stdout: "3" }) },
        { run: stage({ status: "RE", code: 1, stderr: "Traceback\n5 4: 비밀" }) },
      ),
    );
    expect(custom.errorMessage).toBe("숨겨진 테스트케이스에서 오류가 발생했습니다.");
  });

  it("컴파일 단계 실패 → COMPILE_ERROR(다음 케이스 실행 안 함)", async () => {
    const execute = fakeExecute({
      compile: stage({ code: 1, stderr: "main.c:1: error" }),
      run: stage({ code: null }),
    });
    const result = await judgeSubmission(job(), execute);
    expect(result).toMatchObject({ status: "COMPILE_ERROR", errorMessage: "main.c:1: error" });
    expect(execute).toHaveBeenCalledTimes(1);
  });

  it("출력 초과는 WA + 안내 메시지", async () => {
    const result = await judgeSubmission(
      job(),
      fakeExecute({ run: stage({ status: "OL", code: null, signal: "SIGKILL" }) }),
    );
    expect(result).toMatchObject({ status: "WRONG_ANSWER", errorMessage: "출력이 너무 깁니다." });
  });

  it("Piston 호출이 실패하거나 내부 오류면 SYSTEM_ERROR + 고정 메시지", async () => {
    const failing = vi.fn<Execute>().mockRejectedValue(new Error("ECONNREFUSED"));
    const result = await judgeSubmission(job(), failing);
    expect(result.status).toBe("SYSTEM_ERROR");
    expect(result.errorMessage).toBe(SYSTEM_ERROR_MESSAGE);
    expect(result.detail).toContain("ECONNREFUSED");

    const internal = await judgeSubmission(
      job(),
      fakeExecute({ run: stage({ status: "XX", code: null, message: "isolate 실패" }) }),
    );
    expect(internal).toMatchObject({ status: "SYSTEM_ERROR", errorMessage: SYSTEM_ERROR_MESSAGE });
  });

  it("테스트케이스가 없으면 실행하지 않고 SYSTEM_ERROR", async () => {
    const execute = fakeExecute();
    const result = await judgeSubmission(job({ testCases: [] }), execute);
    expect(result.status).toBe("SYSTEM_ERROR");
    expect(execute).not.toHaveBeenCalled();
  });
});
