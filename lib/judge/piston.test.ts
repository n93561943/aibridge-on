import { describe, expect, it, vi } from "vitest";

import { isJudgeLanguage } from "./language";
import { createPistonExecutor, PistonError, wallTimeoutMs } from "./piston";

const input = {
  language: "python" as const,
  sourceCode: "print(1)",
  stdin: "1 2\n",
  timeLimitMs: 2000,
  memoryLimitKb: 131072,
};

describe("createPistonExecutor", () => {
  it("언어·시간·메모리 제한을 Piston 요청 형식으로 보낸다", async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        Response.json({ run: { stdout: "1\n", stderr: "", code: 0, signal: null } }),
      );
    const execute = createPistonExecutor("http://piston:2000/", fetchImpl);

    const result = await execute(input);

    expect(result.run.stdout).toBe("1\n");
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://piston:2000/api/v2/execute");
    expect(JSON.parse(String(init?.body))).toEqual({
      language: "python",
      version: "3.10.0",
      files: [{ name: "main.py", content: "print(1)" }],
      stdin: "1 2\n",
      compile_timeout: 10000,
      run_timeout: 5000,
      run_cpu_time: 2000,
      run_memory_limit: 131072 * 1024,
    });
  });

  it("4xx·5xx 응답과 네트워크 오류는 PistonError", async () => {
    const badRequest = createPistonExecutor(
      "http://piston:2000",
      vi
        .fn<typeof fetch>()
        .mockResolvedValue(
          Response.json({ message: "run_timeout cannot exceed" }, { status: 400 }),
        ),
    );
    await expect(badRequest(input)).rejects.toThrow(PistonError);
    await expect(badRequest(input)).rejects.toThrow(/400/);

    const down = createPistonExecutor(
      "http://piston:2000",
      vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")),
    );
    await expect(down(input)).rejects.toThrow(/fetch failed/);

    const empty = createPistonExecutor(
      "http://piston:2000",
      vi.fn<typeof fetch>().mockResolvedValue(Response.json({ message: "?" })),
    );
    await expect(empty(input)).rejects.toThrow(PistonError);
  });
});

describe("wallTimeoutMs / isJudgeLanguage", () => {
  it("벽시계 제한 = 시간 제한 × 2 + 1초 (10초 문제 → 21초, compose 최댓값과 맞춤)", () => {
    expect(wallTimeoutMs(1000)).toBe(3000);
    expect(wallTimeoutMs(10000)).toBe(21000);
  });

  it("지원 언어만 통과한다", () => {
    expect(isJudgeLanguage("python")).toBe(true);
    expect(isJudgeLanguage("c")).toBe(false);
    expect(isJudgeLanguage("toString")).toBe(false);
    expect(isJudgeLanguage(undefined)).toBe(false);
  });
});
