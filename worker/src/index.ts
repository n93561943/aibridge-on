// 온라인 저지 채점 워커(SPEC 12.1). VPS에서 Piston 옆에 띄운다.
//
// 1. 시작할 때와 1분마다 멈춘 채점(5분 넘게 JUDGING)을 되돌린다.
// 2. judge_claim_next()로 대기 중인 제출을 1건씩 가져와 Piston으로 채점하고 judge_finish()로 저장한다.
//    대기 중인 제출이 없으면 POLL_INTERVAL_MS만큼 쉰다.
// 3. 30초마다 judge_heartbeat()를 부른다(60초 넘게 끊기면 웹이 "채점 서버 점검 중"을 띄운다).
//
// DB에는 judge_worker 역할로 접속한다. 이 역할은 위 함수 4개만 실행할 수 있다.
// 로그에 소스 코드·테스트케이스 내용을 남기지 않는다.

import { readFileSync } from "node:fs";
import { setTimeout as sleep } from "node:timers/promises";

import pg from "pg";

import { createPistonExecutor } from "../../lib/judge/piston";
import { judgeSubmission, SYSTEM_ERROR_MESSAGE, type JudgeResult } from "../../lib/judge/verdict";
import { claimedId, parseClaim } from "./claim";

const WORKER_VERSION = "j2";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    console.error(`환경변수 ${name}이(가) 없습니다. worker/README.md를 보세요.`);
    process.exit(1);
  }
  return value;
}

function intEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const config = {
  databaseUrl: requireEnv("JUDGE_DATABASE_URL"),
  // 선택: DB 서버 인증서 CA 파일(Supabase 대시보드 → Database → SSL에서 내려받음). 있으면 인증서를 검증한다.
  databaseCaFile: process.env.JUDGE_DATABASE_CA_FILE,
  pistonUrl: process.env.PISTON_URL || "http://127.0.0.1:2000",
  pollIntervalMs: intEnv("POLL_INTERVAL_MS", 500),
  heartbeatIntervalMs: intEnv("HEARTBEAT_INTERVAL_MS", 30_000),
  requeueIntervalMs: intEnv("REQUEUE_INTERVAL_MS", 60_000),
  staleMinutes: intEnv("STALE_MINUTES", 5),
};

function log(event: string, fields: Record<string, unknown> = {}) {
  console.log(JSON.stringify({ at: new Date().toISOString(), event, ...fields }));
}

/**
 * DB 접속 설정. CA 파일이 있으면 그 CA로 인증서·호스트 이름을 검증한다(권장, 운영 필수).
 * 이때 연결 문자열의 ssl* 매개변수는 지운다(pg는 연결 문자열 값이 ssl 옵션을 덮어쓴다).
 * Supabase 인증서는 Supabase 자체 CA가 서명하므로 CA 파일 없이 sslmode=require만 주면 검증에 실패한다.
 */
function connectionOptions(): Pick<pg.PoolConfig, "connectionString" | "ssl"> {
  if (!config.databaseCaFile) return { connectionString: config.databaseUrl };
  const url = new URL(config.databaseUrl);
  for (const key of [...url.searchParams.keys()]) {
    if (key.startsWith("ssl") || key === "uselibpqcompat") url.searchParams.delete(key);
  }
  return {
    connectionString: url.toString(),
    ssl: { ca: readFileSync(config.databaseCaFile, "utf8"), rejectUnauthorized: true },
  };
}

const pool = new pg.Pool({
  ...connectionOptions(),
  // 채점 루프 1 + 하트비트·복구 1. judge_worker 역할의 connection limit(3)보다 작게.
  max: 2,
  idleTimeoutMillis: 60_000,
  connectionTimeoutMillis: 10_000,
  application_name: `aibridge-judge-worker/${WORKER_VERSION}`,
});
pool.on("error", (error) => log("db_pool_error", { message: error.message }));

const execute = createPistonExecutor(config.pistonUrl);
let stopping = false;

async function finish(id: string, result: JudgeResult): Promise<boolean> {
  const { rows } = await pool.query<{ ok: boolean }>(
    "select public.judge_finish($1, $2, $3, $4, $5) as ok",
    [id, result.status, result.timeMs ?? -1, result.memoryKb ?? -1, result.errorMessage ?? ""],
  );
  return rows[0]?.ok === true;
}

/** 대기 중인 제출 1건을 채점한다. 가져온 제출이 없으면 false. */
async function judgeNext(): Promise<boolean> {
  const { rows } = await pool.query<{ job: unknown }>("select public.judge_claim_next() as job");
  const payload = rows[0]?.job;
  if (!payload) return false;

  const startedAt = Date.now();
  let id = claimedId(payload);
  let result: JudgeResult;
  try {
    const job = parseClaim(payload);
    id = job.id;
    result = await judgeSubmission(job, execute);
  } catch (error) {
    result = {
      status: "SYSTEM_ERROR",
      timeMs: null,
      memoryKb: null,
      errorMessage: SYSTEM_ERROR_MESSAGE,
      detail: (error as Error).message,
    };
  }

  if (!id) {
    // id조차 읽을 수 없으면 저장할 곳이 없다. 5분 뒤 복구 → 3번째에 SYSTEM_ERROR로 끝난다.
    log("claim_unreadable", { detail: result.detail });
    return true;
  }

  const saved = await finish(id, result);
  log("judged", {
    id,
    status: result.status,
    timeMs: result.timeMs,
    memoryKb: result.memoryKb,
    elapsedMs: Date.now() - startedAt,
    saved,
    detail: result.detail,
  });
  return true;
}

async function heartbeat() {
  try {
    await pool.query("select public.judge_heartbeat($1)", [WORKER_VERSION]);
  } catch (error) {
    log("heartbeat_failed", { message: (error as Error).message });
  }
}

async function requeueStale() {
  try {
    const { rows } = await pool.query<{ count: number }>(
      "select public.judge_requeue_stale($1) as count",
      [config.staleMinutes],
    );
    const count = rows[0]?.count ?? 0;
    if (count > 0) log("requeued_stale", { count });
  } catch (error) {
    log("requeue_failed", { message: (error as Error).message });
  }
}

async function main() {
  log("worker_start", {
    version: WORKER_VERSION,
    pistonUrl: config.pistonUrl,
    pollIntervalMs: config.pollIntervalMs,
  });

  await requeueStale();
  await heartbeat();
  const heartbeatTimer = setInterval(heartbeat, config.heartbeatIntervalMs);
  const requeueTimer = setInterval(requeueStale, config.requeueIntervalMs);

  let backoffMs = 1000;
  while (!stopping) {
    try {
      const worked = await judgeNext();
      backoffMs = 1000;
      if (!worked) await sleep(config.pollIntervalMs);
    } catch (error) {
      // DB 연결 끊김 등. 가져간 제출은 JUDGING으로 남았다가 복구된다.
      const message = (error as Error).message;
      log("loop_error", {
        message,
        retryInMs: backoffMs,
        ...(/certificate/i.test(message) && {
          hint: "JUDGE_DATABASE_CA_FILE에 Supabase CA 인증서 경로를 넣으세요(worker/README.md).",
        }),
      });
      await sleep(backoffMs);
      backoffMs = Math.min(backoffMs * 2, 30_000);
    }
  }

  clearInterval(heartbeatTimer);
  clearInterval(requeueTimer);
  await pool.end();
  log("worker_stop");
}

// docker stop(SIGTERM)·Ctrl+C: 지금 채점 중인 제출은 끝내고 멈춘다.
for (const signal of ["SIGTERM", "SIGINT"] as const) {
  process.on(signal, () => {
    if (stopping) process.exit(1);
    stopping = true;
    log("worker_stopping", { signal });
  });
}

main().catch((error) => {
  log("worker_crash", { message: (error as Error).message });
  process.exit(1);
});
