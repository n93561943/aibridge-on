# 온라인 저지 채점 서버 (worker/)

SPEC 12장(D12). 웹(Vercel)은 제출을 `PENDING`으로 저장만 하고, 이 폴더의 채점 서버가 채점한다.

| 구성 | 역할 |
|---|---|
| `piston` | 코드 실행 엔진([engineer-man/piston](https://github.com/engineer-man/piston)). 공개 API(emkc.org)는 화이트리스트 전용이라 직접 설치한다 |
| `worker` | 채점 워커 — **J2에서 추가** (Supabase 큐 폴링 → Piston 실행 → 결과 저장) |

## 로컬 실행 (J0)

```bash
docker compose -f worker/docker-compose.yml up -d
./worker/install-runtimes.sh            # python 3.10.0 설치(처음 한 번, 이미 있으면 건너뜀)
curl http://127.0.0.1:2000/api/v2/runtimes
```

실행 확인:

```bash
curl -X POST http://127.0.0.1:2000/api/v2/execute -H 'Content-Type: application/json' -d '{
  "language": "python", "version": "3.10.0",
  "files": [{ "name": "main.py", "content": "print(sum(map(int, input().split())))" }],
  "stdin": "1 2\n", "run_timeout": 1000, "run_memory_limit": 134217728
}'
# → "run": { "stdout": "3\n", "code": 0, ... }
```

### Piston 응답과 판정 (J0 실측, J2 판정 모듈의 근거)

| 코드 | `run` 응답 | 판정 |
|---|---|---|
| 무한 루프 | `status: "TO"`, `signal: "SIGKILL"` | TIME_LIMIT_EXCEEDED |
| 메모리 초과 | `code: 137` (`status: "RE"`) | MEMORY_LIMIT_EXCEEDED — `code !== 0`보다 먼저 검사 |
| 예외·문법 오류 | `code: 1`, `stderr`에 트레이스백 | RUNTIME_ERROR (Python은 컴파일 단계가 없다) |
| 정상 종료 | `code: 0`, `cpu_time`(ms)·`memory`(bytes) 포함 | 출력 비교 → ACCEPTED / WRONG_ANSWER |

## 주의

- **Piston 포트를 외부에 열지 않는다.** compose는 `127.0.0.1`에만 묶는다. VPS 방화벽에서도 2000번을 막는다.
- 공식 이미지는 **amd64 전용**이다. Apple Silicon에서는 에뮬레이션으로 실행되어 느리다. 운영 VPS는 amd64를 쓴다.
- `privileged: true`가 필요하다(Piston 샌드박스가 cgroup을 다룸). 이 서버에는 다른 서비스를 함께 두지 않는다.
- 언어를 추가할 때는 `install-runtimes.sh`의 `RUNTIMES`와 `lib/judge/language.ts`(J2)를 함께 고친다.
- VPS 배포 절차(방화벽, 워커 DB 역할 `judge_worker`, 자동 재시작)는 J7에서 이 문서에 추가한다.
