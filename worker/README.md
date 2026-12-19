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
2. CA 인증서를 받는다. 대시보드 → Project Settings → Database → **SSL Configuration → Download certificate**에서 인증서를 받아 `worker/certs/`에 둔다(`git`에서 제외됨). 이 문서는 파일 이름을 `prod-ca-2021.crt`로 적지만, 받은 이름(예: `dev-root.crt`)을 그대로 써도 된다. 그때는 아래 `JUDGE_DATABASE_CA_FILE`의 파일 이름도 같게 맞춘다.
   - Supabase DB 인증서는 Supabase 자체 CA가 서명한다. 그래서 CA 파일 없이 `sslmode=require`만 주면 `self-signed certificate in certificate chain` 오류가 난다. 인증서 검증을 끄지 말고 CA 파일을 쓴다.
3. `worker/.env`를 만든다. 이 파일은 커밋하지 않는다(`.gitignore`의 `.env*`).
   ```bash
   # Session pooler(5432, IPv4). 사용자 이름은 judge_worker.<프로젝트 ref>
   JUDGE_DATABASE_URL=postgresql://judge_worker.<project-ref>:<비밀번호>@aws-0-<region>.pooler.supabase.com:5432/postgres
   # Docker로 띄울 때의 경로(compose가 worker/certs를 이 위치에 마운트). 호스트에서 바로 띄우면 호스트 경로
   JUDGE_DATABASE_CA_FILE=/app/worker/certs/prod-ca-2021.crt
   ```
   선택 환경변수: `PISTON_URL`(기본 `http://127.0.0.1:2000`, compose에서는 `http://piston:2000`), `POLL_INTERVAL_MS`(500), `HEARTBEAT_INTERVAL_MS`(30000), `REQUEUE_INTERVAL_MS`(60000), `STALE_MINUTES`(5).

> **개발과 운영의 접속 파일을 나눈다.** `worker/.env`는 운영 프로젝트용으로 Docker(compose, GCE 서버)가 읽는다. 로컬에서 `npm run judge:worker`로 띄우는 워커는 `worker/.env.dev`(개발 프로젝트의 `judge_worker`)를 읽는다. 로컬 워커가 운영 큐를 가져가지 않게 하기 위해서다. 형식은 같고 `JUDGE_DATABASE_CA_FILE`은 호스트 경로를 쓴다.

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
npm run judge:worker                    # worker/.env.dev(개발 프로젝트)를 읽는다. Ctrl+C면 채점 중인 건을 마치고 멈춘다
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
- Piston 샌드박스 안에서는 바깥 네트워크에 접속할 수 없다(스모크 테스트 "외부 네트워크 접속 차단"으로 확인).

## 4. VPS 배포

채점 서버는 상태를 저장하지 않는다(결과는 모두 Supabase에). 서버가 죽어도 제출은 `PENDING`으로 남았다가 다시 켜지면 채점된다. 그래서 백업은 필요 없고, 새 서버에 같은 절차로 다시 만들면 된다.

### 4.1 서버 고르기

| 항목     | 권장                                                                                   |
| -------- | -------------------------------------------------------------------------------------- |
| CPU 구조 | **x86_64(amd64)**. Piston 이미지가 amd64 전용이다                                      |
| 크기     | 2 vCPU · 4GB RAM · 디스크 25GB 이상(한 반 30명 정도가 동시에 제출해도 수 초 안에 채점) |
| OS       | Ubuntu 24.04 LTS(cgroup v2, Docker 공식 지원)                                          |
| 지역     | 서울(Supabase와 가까울수록 큐 응답이 빠르다)                                           |
| 기타     | 이 서버에는 채점 서버만 둔다(`privileged` 컨테이너를 쓰므로)                           |

운영 업체는 **Google Cloud(Compute Engine, 서울 리전)**다. 절차는 [4.6 Google Cloud](#46-google-cloud-compute-engine)에 있다. 업체를 바꾸면 개인정보처리방침의 "처리 위탁"도 고친다.

### 4.2 처음 설치

```bash
# (1) 관리자 계정·SSH 키 로그인만 허용(비밀번호 로그인 끄기)
adduser judge && usermod -aG sudo judge
# ~/.ssh/authorized_keys에 공개 키를 넣은 뒤 /etc/ssh/sshd_config: PasswordAuthentication no, PermitRootLogin no
sudo systemctl restart ssh

# (2) 방화벽: 들어오는 연결은 SSH만. Piston(2000)은 열지 않는다(compose도 127.0.0.1에만 묶음)
sudo ufw default deny incoming && sudo ufw default allow outgoing
sudo ufw allow OpenSSH && sudo ufw enable

# (3) 보안 업데이트 자동 설치
sudo apt update && sudo apt install -y unattended-upgrades git
sudo dpkg-reconfigure -plow unattended-upgrades

# (4) Docker(공식 저장소). 부팅 시 자동 시작
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker judge && sudo systemctl enable --now docker
# 다시 로그인해 docker 그룹 적용

# (5) 코드 받기(공개 저장소가 아니면 배포 키 사용)
git clone <저장소 주소> ~/aibridge-on && cd ~/aibridge-on
```

그다음 [1. DB 접속 준비](#1-db-접속-준비-처음-한-번)대로 `worker/certs/prod-ca-2021.crt`와 `worker/.env`를 만든다(`chmod 600 worker/.env`). 이 서버에는 `JUDGE_DATABASE_URL`(judge_worker 비밀번호)만 두고 Supabase service role 키·Anthropic 키는 두지 않는다.

```bash
docker compose -f worker/docker-compose.yml up -d --build
./worker/install-runtimes.sh
docker compose -f worker/docker-compose.yml logs -f worker   # worker_start → heartbeat가 보이면 정상
```

### 4.3 동작 확인

1. 사이트 **관리자 → 온라인 저지 → 채점 서버**가 "채점 서버 정상", 마지막 신호가 30초 안쪽인지 본다.
2. 공개 문제에 정답·오답 코드를 한 번씩 제출해 결과가 몇 초 안에 바뀌는지 본다.
3. 서버에서 스모크 테스트(Piston만 쓰고 DB는 안 씀, 11개 모두 ✅여야 한다):
   `docker compose -f worker/docker-compose.yml exec worker worker/node_modules/.bin/tsx worker/scripts/smoke.ts`

### 4.4 업데이트

```bash
cd ~/aibridge-on && git pull
docker compose -f worker/docker-compose.yml up -d --build worker
```

워커는 SIGTERM을 받으면 채점 중인 건을 마치고 멈춘다. 그사이 들어온 제출은 `PENDING`으로 기다렸다가 새 워커가 채점한다. 판정 로직(`lib/judge/verdict.ts` 등)이나 DB 함수가 바뀌는 배포는 **웹(Vercel)·DB 마이그레이션을 먼저**, 워커를 나중에 올린다.

Piston 이미지 업데이트는 `docker compose -f worker/docker-compose.yml pull piston && docker compose -f worker/docker-compose.yml up -d piston` 후 스모크 테스트로 확인한다(런타임은 볼륨에 남는다).

### 4.5 운영 점검

| 증상                             | 확인할 것                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------- |
| 사이트에 "채점 서버 점검 중"     | `docker compose ... ps`, `logs worker`. `heartbeat_failed`면 DB 접속(비밀번호·CA·풀러 주소) |
| 채점 대기가 줄지 않음            | 워커 로그의 `loop_error`, Piston 상태(`curl 127.0.0.1:2000/api/v2/runtimes`)                |
| 채점 오류(SYSTEM_ERROR)가 늘어남 | 관리자 채점 서버 화면의 24시간 채점 오류 수, 워커 로그의 `detail`                           |
| 디스크 부족                      | `docker system df`. 로그는 compose에서 서비스마다 30MB로 제한돼 있다                        |

- **비밀번호 바꾸기**: SQL Editor에서 `alter role judge_worker with password '<새 값>';` → `worker/.env` 수정 → `up -d worker`.
- **서버를 버릴 때**: 위처럼 비밀번호를 먼저 바꿔 옛 서버의 접속을 끊는다.
- **채점 서버 두 대 이상**: 큐가 `FOR UPDATE SKIP LOCKED`라 그대로 늘릴 수 있다. 다만 `judge_worker` 역할의 동시 접속 한도가 3이므로 그보다 많이 띄우려면 마이그레이션으로 한도를 올린다.

### 4.6 Google Cloud (Compute Engine)

4.1~4.4를 GCE에 맞춘 절차다. 명령은 Mac에서 `gcloud`로 실행한다(`brew install --cask google-cloud-sdk`, `gcloud auth login`, `gcloud config set project <프로젝트 ID>`). 결제 → 예산 및 알림에서 월 예산 알림을 먼저 만든다.

```bash
gcloud services enable compute.googleapis.com iap.googleapis.com

# VM: 서울, x86_64 Ubuntu 24.04, OS Login. 수업·대회에서 채점이 밀리면 e2-standard-2로 올린다(e2-micro는 메모리 부족)
gcloud compute instances create aibridge-judge \
  --zone=asia-northeast3-a --machine-type=e2-medium \
  --image-family=ubuntu-2404-lts-amd64 --image-project=ubuntu-os-cloud \
  --boot-disk-size=30GB --boot-disk-type=pd-balanced \
  --metadata=enable-oslogin=TRUE --tags=judge

# 들어오는 연결은 IAP(Google 경유 SSH)의 22번만. Piston 2000번 규칙은 만들지 않는다
gcloud compute firewall-rules create judge-allow-iap-ssh \
  --network=default --direction=INGRESS --action=allow \
  --rules=tcp:22 --source-ranges=35.235.240.0/20 --target-tags=judge
# 이 프로젝트에 다른 VM이 없으면 전 세계에 열린 기본 규칙을 지운다
gcloud compute firewall-rules delete default-allow-ssh default-allow-rdp

# 접속(브라우저의 콘솔 SSH 버튼도 된다)
gcloud compute ssh aibridge-judge --zone=asia-northeast3-a --tunnel-through-iap
```

- OS Login을 쓰므로 4.2의 `adduser`·sshd 설정은 하지 않는다. Ubuntu GCE 이미지는 보안 업데이트 자동 설치가 켜져 있다.
- 외부 IP는 둔다(워커가 Supabase로 나가는 연결에 필요). Supabase Network Restrictions를 켰다면 고정 외부 IP를 예약해 VM에 붙이고 Supabase 허용 목록에 넣는다.

VM 안에서:

```bash
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker $USER && sudo systemctl enable --now docker
exit   # 다시 접속해야 docker 그룹이 적용된다

# 비공개 저장소: 읽기 전용 배포 키(GitHub 저장소 → Settings → Deploy keys, 쓰기 권한 없이)
ssh-keygen -t ed25519 -f ~/.ssh/deploy -N "" && cat ~/.ssh/deploy.pub
ssh -i ~/.ssh/deploy -T git@github.com        # "Hi <계정>/aibridge-on!"이 나와야 한다
GIT_SSH_COMMAND="ssh -i ~/.ssh/deploy" git clone git@github.com:<계정>/aibridge-on.git   # ':' 뒤에 띄어쓰기 없음
cd aibridge-on && git config core.sshCommand "ssh -i ~/.ssh/deploy"
```

비밀 파일은 Mac에서 복사한 뒤 VM에서 제자리로 옮긴다:

```bash
# Mac
gcloud compute scp --zone=asia-northeast3-a --tunnel-through-iap \
  worker/.env worker/certs/<인증서 파일> aibridge-judge:~/
# VM
mv ~/.env ~/aibridge-on/worker/.env && chmod 600 ~/aibridge-on/worker/.env
mkdir -p ~/aibridge-on/worker/certs && mv ~/<인증서 파일> ~/aibridge-on/worker/certs/
grep CA_FILE ~/aibridge-on/worker/.env   # /app/worker/certs/<인증서 파일> 이어야 한다(Mac 경로 아님)
```

그다음 4.2의 `docker compose … up -d --build`, `install-runtimes.sh`, 4.3 확인을 그대로 한다. 방학처럼 쓰지 않는 기간에는 VM을 중지하면 디스크 비용만 나가고, 그동안의 제출은 `PENDING`으로 남았다가 다시 켜면 채점된다.
