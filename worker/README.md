# 온라인 저지 채점 서버 (worker/)

SPEC 12장(D12). 웹(Vercel)은 제출을 `PENDING`으로 저장만 하고, 이 폴더의 채점 서버가 채점한다.

| 구성     | 역할                                                                                                                                    |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `piston` | 코드 실행 엔진([engineer-man/piston](https://github.com/engineer-man/piston)). 공개 API(emkc.org)는 화이트리스트 전용이라 직접 설치한다 |
| `worker` | 채점 워커(`src/index.ts`). Supabase 큐 폴링 → Piston 실행 → 결과 저장                                                                   |

판정 로직은 웹과 같은 `lib/judge/`(`language.ts`, `piston.ts`, `verdict.ts`)를 쓴다. 이 세 파일은 `@/` 별칭과 `server-only`를 쓰지 않는다.

```
[워커] ─ judge_claim_next() ─▶ PENDING 1건을 JUDGING으로(FOR UPDATE SKIP LOCKED)
       ─ Piston /api/v2/execute ×테스트케이스 수 (첫 실패에서 멈춤)
       ─ judge_finish() ─▶ 최종 판정 저장
       ─ 30초마다 judge_heartbeat(), 1분마다 judge_requeue_stale(5)
```

## 1. DB 접속 준비 (처음 한 번)

워커는 전용 Postgres 역할 **`judge_worker`** 로 접속한다. 이 역할은 테이블 권한이 없고, 아래 함수 4개만 실행할 수 있다(마이그레이션 `p10_judge_worker`). `SUPABASE_SERVICE_ROLE_KEY`는 채점 서버에 두지 않는다.

| 함수                                                          | 하는 일                                                                             |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| `judge_claim_next()`                                          | 가장 오래된 PENDING 1건을 JUDGING으로 바꾸고 소스·제한·테스트케이스를 돌려준다      |
| `judge_finish(id, status, time_ms, memory_kb, error_message)` | JUDGING 상태인 제출에만 최종 판정을 저장한다                                        |
| `judge_requeue_stale(minutes)`                                | 오래 JUDGING인 제출을 PENDING으로 되돌린다. 3번 가져간 제출은 SYSTEM_ERROR로 끝낸다 |
| `judge_heartbeat(version)`                                    | 워커 생존 신호. 60초 넘게 없으면 웹에 "채점 서버 점검 중"이 표시된다                |

1. 역할에 로그인 비밀번호를 준다. Supabase 대시보드 → SQL Editor에서 실행한다. 비밀번호는 `openssl rand -hex 32` 같은 긴 무작위 값을 쓴다.
   ```sql
   alter role judge_worker with login password '<긴 무작위 문자열>';
   ```
2. CA 인증서를 받는다. 대시보드 → Project Settings → Database → **SSL Configuration → Download certificate**에서 `prod-ca-2021.crt`를 받아 `worker/certs/`에 둔다(`git`에서 제외됨).
   - Supabase DB 인증서는 Supabase 자체 CA가 서명한다. 그래서 CA 파일 없이 `sslmode=require`만 주면 `self-signed certificate in certificate chain` 오류가 난다. 인증서 검증을 끄지 말고 CA 파일을 쓴다.
3. `worker/.env`를 만든다. 이 파일은 커밋하지 않는다(`.gitignore`의 `.env*`).
   ```bash
   # Session pooler(5432, IPv4). 사용자 이름은 judge_worker.<프로젝트 ref>
   JUDGE_DATABASE_URL=postgresql://judge_worker.<project-ref>:<비밀번호>@aws-0-<region>.pooler.supabase.com:5432/postgres
   # Docker로 띄울 때의 경로(compose가 worker/certs를 이 위치에 마운트). 호스트에서 바로 띄우면 호스트 경로
   JUDGE_DATABASE_CA_FILE=/app/worker/certs/prod-ca-2021.crt
   ```
   선택 환경변수: `PISTON_URL`(기본 `http://127.0.0.1:2000`, compose에서는 `http://piston:2000`), `POLL_INTERVAL_MS`(500), `HEARTBEAT_INTERVAL_MS`(30000), `REQUEUE_INTERVAL_MS`(60000), `STALE_MINUTES`(5).

## 2. 실행

### 전부 Docker로 (VPS와 같은 방식)

```bash
docker compose -f worker/docker-compose.yml up -d --build
./worker/install-runtimes.sh            # python 3.10.0 설치(처음 한 번, 이미 있으면 건너뜀)
docker compose -f worker/docker-compose.yml logs -f worker
```

### 개발: Piston만 Docker, 워커는 호스트에서

```bash
docker compose -f worker/docker-compose.yml up -d piston
./worker/install-runtimes.sh
npm run judge:worker                    # worker/.env를 읽는다. Ctrl+C면 채점 중인 건을 마치고 멈춘다
```

로그는 JSON 한 줄씩 남는다(`judged`, `heartbeat_failed`, `loop_error` 등). 소스 코드와 테스트케이스 내용은 로그에 남기지 않는다.

## 3. 확인

```bash
npm test -- lib/judge worker            # 판정·정규화·요청 형식 단위 테스트
npm run judge:smoke                     # Piston만으로 AC/WA/RE/TLE/MLE/출력 초과 판정 확인(DB 안 씀)
# 실제 DB 큐 왕복(워커 실행 중이어야 함)
JUDGE_WORKER_E2E=1 npx playwright test e2e/judge-worker.spec.ts --project=desktop
```

Piston을 직접 불러 보기:

```bash
curl -X POST http://127.0.0.1:2000/api/v2/execute -H 'Content-Type: application/json' -d '{
  "language": "python", "version": "3.10.0",
  "files": [{ "name": "main.py", "content": "print(sum(map(int, input().split())))" }],
  "stdin": "1 2\n", "run_timeout": 3000, "run_cpu_time": 1000, "run_memory_limit": 134217728
}'
# → "run": { "stdout": "3\n", "code": 0, ... }
```

## 판정 규칙 (`lib/judge/verdict.ts`)

J0·J2에서 Piston 3.1.1 응답을 실측해 정했다. 위에서부터 먼저 맞는 것을 쓴다.

| Piston `run` 응답                    | 판정                                          | 비고                                                      |
| ------------------------------------ | --------------------------------------------- | --------------------------------------------------------- |
| `status: "TO"`                       | TIME_LIMIT_EXCEEDED                           | CPU 시간 = 문제 제한, 벽시계 = 제한×2+1초(`sleep`도 잡음) |
| `status: "OL"`                       | WRONG_ANSWER "출력이 너무 깁니다."            | 출력 2MB 초과                                             |
| `status: "EL"`                       | RUNTIME_ERROR                                 | 오류 출력 2MB 초과                                        |
| `status: "XX"`                       | SYSTEM_ERROR                                  | Piston 내부 오류                                          |
| `code: 137` 또는 `signal: "SIGKILL"` | MEMORY_LIMIT_EXCEEDED                         | Piston은 TO·OL·EL에도 SIGKILL을 붙이므로 상태를 먼저 본다 |
| `code !== 0`                         | RUNTIME_ERROR                                 | Python은 컴파일 단계가 없어 **문법 오류도 RE**            |
| 정상 종료, 출력 불일치               | WRONG_ANSWER                                  | 정규화: `\r\n→\n`, 줄 끝 공백 제거, 전체 trim             |
| 모든 테스트케이스 통과               | ACCEPTED                                      | `time_ms`(cpu_time)·`memory_kb`는 최댓값                  |
| Piston 호출 실패·테스트케이스 없음   | SYSTEM_ERROR "채점 서버 오류가 발생했습니다." | 상세는 워커 로그에만                                      |

**런타임 에러 메시지와 히든 케이스 보호**: 예제(`is_sample`)에서 난 오류는 stderr를 그대로 저장한다. 히든 케이스에서 난 오류는 stderr를 저장하지 않고 **Python 내장 예외 이름만** 남긴다(예: "숨겨진 테스트케이스에서 오류가 발생했습니다 (ValueError)."). 사용자 코드가 입력값을 stderr에 찍거나, 입력값을 예외 메시지·클래스 이름으로 써서 히든 케이스를 빼낼 수 없게 하려는 것이다.

## 주의

- **Piston 포트를 외부에 열지 않는다.** compose는 `127.0.0.1`에만 묶는다. VPS 방화벽에서도 2000번을 막는다.
- 공식 이미지는 **amd64 전용**이다. Apple Silicon에서는 에뮬레이션으로 실행되어 느리다. 운영 VPS는 amd64를 쓴다.
- `privileged: true`가 필요하다(Piston 샌드박스가 cgroup을 다룸). 이 서버에는 다른 서비스를 함께 두지 않는다.
- Piston 한도(`PISTON_RUN_CPU_TIME`, `PISTON_RUN_TIMEOUT`, `PISTON_OUTPUT_MAX_SIZE`)는 compose에 있다. 문제 시간 제한 상한(DB check 10초)을 바꾸면 함께 고친다.
- 언어를 추가할 때는 `install-runtimes.sh`의 `RUNTIMES`, `lib/judge/language.ts`, DB check(`judge_submissions.language`)를 함께 고친다.
- 워커 이미지는 저장소 루트를 빌드 컨텍스트로 쓴다. `Dockerfile.dockerignore`가 필요한 파일만 허용하므로 `.env.local` 등은 이미지에 들어가지 않는다.
- VPS 배포 절차(방화벽, 자동 재시작, 업데이트)는 J7에서 이 문서에 추가한다.
