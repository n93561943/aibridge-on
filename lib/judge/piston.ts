// Piston 실행 API 호출(SPEC 12.1). 채점 워커에서만 쓴다(Piston은 VPS 내부망에만 있다).
// 워커도 가져다 쓰므로 `@/` 별칭·server-only를 쓰지 않는다.

import { JUDGE_LANGUAGES, type JudgeLanguage } from "./language";

/** Piston의 단계(compile/run) 결과. 필요한 필드만 둔다. */
export type PistonStage = {
  stdout: string;
  stderr: string;
  code: number | null;
  signal: string | null;
  /** TO(시간 초과)·RE·SG(시그널)·OL/EL(출력 초과)·XX(내부 오류). 정상 종료면 없음 */
  status?: string | null;
  message?: string | null;
  cpu_time?: number | null;
  wall_time?: number | null;
  /** 바이트 */
  memory?: number | null;
};

export type PistonResult = {
  compile?: PistonStage;
  run: PistonStage;
};

export type ExecuteInput = {
  language: JudgeLanguage;
  sourceCode: string;
  stdin: string;
  timeLimitMs: number;
  memoryLimitKb: number;
};

export type Execute = (input: ExecuteInput) => Promise<PistonResult>;

/** 벽시계 시간 제한 = CPU 시간 제한 × 2 + 1초. 입력 대기·프로세스 시작 지연으로 억울한 TLE가 나지 않게 한다.
 *  (sleep처럼 CPU를 안 쓰고 버티는 코드는 벽시계 제한으로 잡는다.) worker/docker-compose.yml의
 *  PISTON_RUN_TIMEOUT은 이 값의 최댓값(10초 문제 → 21초) 이상이어야 한다. */
export function wallTimeoutMs(timeLimitMs: number): number {
  return timeLimitMs * 2 + 1000;
}

export class PistonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PistonError";
  }
}

/** Piston에 코드 1건을 실행시킨다. 네트워크 오류·4xx/5xx는 PistonError로 던진다(→ SYSTEM_ERROR). */
export function createPistonExecutor(baseUrl: string, fetchImpl: typeof fetch = fetch): Execute {
  const endpoint = `${baseUrl.replace(/\/+$/, "")}/api/v2/execute`;

  return async ({ language, sourceCode, stdin, timeLimitMs, memoryLimitKb }) => {
    const lang = JUDGE_LANGUAGES[language];
    let response: Response;
    try {
      response = await fetchImpl(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          language: lang.piston.language,
          version: lang.piston.version,
          files: [{ name: lang.filename, content: sourceCode }],
          stdin,
          compile_timeout: 10000,
          run_timeout: wallTimeoutMs(timeLimitMs),
          run_cpu_time: timeLimitMs,
          run_memory_limit: memoryLimitKb * 1024,
        }),
        // 벽시계 제한 + 여유 10초 안에 응답이 없으면 Piston 이상으로 본다.
        signal: AbortSignal.timeout(wallTimeoutMs(timeLimitMs) + 10000),
      });
    } catch (error) {
      throw new PistonError(`Piston 호출 실패: ${(error as Error).message}`);
    }

    if (!response.ok) {
      const body = await response.text().catch(() => "");
      throw new PistonError(`Piston 응답 오류 ${response.status}: ${body.slice(0, 300)}`);
    }

    const data = (await response.json()) as Partial<PistonResult>;
    if (!data.run) {
      throw new PistonError("Piston 응답에 run 결과가 없습니다.");
    }
    return data as PistonResult;
  };
}
