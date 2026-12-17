# Online Judge 개발 계획서

> ⚠️ **참고 문서 (2026-12-17)** — 온라인 저지는 별도 사이트가 아니라 AI Bridge:ON 안에 구현하기로 했다(SPEC D12, 12장).
> 이 문서의 스택(Next 16·Prisma·Auth.js)은 쓰지 않으며, 판정·스코어보드 규칙 참고용으로만 남긴다.

> Claude Code에 단계(Phase)별로 그대로 전달해 개발을 진행할 수 있도록 각 단계마다
> **목표 → 작업 목록 → 완료 기준 → Claude Code 프롬프트 예시**를 포함했습니다.
>
> 기존 개발 과정에서 겪은 시행착오(채점 엔진 교체, 동기 채점 구조 등)를 반영해 일부 설계를 개선했습니다.
> 개선 사항은 `🔧 개선` 표시로 구분합니다.

---

## 0. 프로젝트 개요

### 0.1 목적
- 학생들이 프로그래밍 코드 연슬을 할 수 있는 온라인 저지 프로그램

### 0.2 핵심 기능 범위
| 구분 | 기능 |
|---|---|
| 사용자 | 회원가입, 로그인/로그아웃 |
| 문제 | 문제 목록(페이지네이션), 문제 상세(예제 입출력 표시) |
| 제출/채점 | 코드 제출(C / C++ / Python / Java), 비동기 채점, 결과 실시간 조회 |
| 제출 현황 | 전체 제출 목록, 제출 상세(소스 코드는 본인·관리자만) |
| 랭킹 | 해결 수 / 제출 수 / 정답률 기준 사용자 랭킹 |
| 대회 | 대회 목록·상세, 대회 문제(A, B, C… 레이블), ICPC 방식 스코어보드, 비공개 대회 참가자 관리 |
| 공지 | 공지 목록·상세 |
| 관리자 | 문제 CRUD + 테스트케이스 관리, 문제 JSON 일괄 업로드, 대회 CRUD + 문제/참가자 관리, 공지 CRUD |

### 0.3 범위 외 (이후 확장 후보)
- 표절 검사, 재채점(rejudge), 문제 XML import/export, 팀 계정 일괄 생성, 스페셜 저지, 이메일 인증/비밀번호 찾기

---

## 1. 기술 스택

| 영역 | 기술 | 비고 |
|---|---|---|
| 프레임워크 | **Next.js 16 (App Router)** + React 19 | `cacheComponents`, Turbopack 사용 |
| 언어 | TypeScript (strict) | |
| 스타일 | Tailwind CSS v4 | `@tailwindcss/turbopack` |
| UI | shadcn/ui (base-nova, neutral) | lucide-react 아이콘, sonner 토스트 |
| 폼 | React Hook Form + Zod v4 | `@hookform/resolvers` |
| 서버 상태 | TanStack Query v5 | 채점 결과 폴링 |
| DB / ORM | PostgreSQL 16 + Prisma 6 | |
| 인증 | Auth.js (next-auth v5) Credentials + JWT 세션 | bcryptjs 해싱 |
| 채점 엔진 | **Piston** (Docker) | Judge0는 사용 불가(아래 참고) |
| 인프라(개발) | Docker Compose (db + piston) | |

### 1.1 기술 선택 시 반드시 알아야 할 사항 (시행착오 요약)
1. **Judge0 사용 금지** — Judge0의 isolate 샌드박스는 cgroup v1 전용이라 최신 Docker Desktop(cgroup v2, Apple Silicon)에서
   `No such file or directory @ rb_sysopen - /box/...` 오류로 채점이 불가능하다. → **처음부터 Piston을 사용**한다.
2. **Piston은 언어 런타임을 별도로 설치해야 한다** — 컨테이너만 띄우면 실행 가능한 언어가 없다.
   `gcc 10.2.0`, `python 3.10.0`, `java 15.0.2`를 설치하는 스크립트를 Phase 1에서 함께 만든다.
3. **Next.js 16은 학습 데이터와 API가 다를 수 있다** — `oj/AGENTS.md` 규칙대로 코드 작성 전
   `node_modules/next/dist/docs/`의 가이드를 확인한다. (예: `params`가 `Promise`, `LayoutProps<"/">` 전역 타입 등)
4. **Credentials + JWT 세션에는 `PrismaAdapter`가 필요 없다** 🔧 개선 — 기존 코드는 어댑터를 붙였지만
   Account/Session 모델이 없어 실질적으로 사용되지 않는다. 처음부터 어댑터 없이 구성한다.

---

## 2. 아키텍처

```
[Browser]
   │  (React Server Components + Client Components)
   ▼
[Next.js App]
   ├─ app/(pages)        : 화면 (서버 컴포넌트에서 Prisma 직접 조회)
   ├─ app/api/**         : Route Handlers (변경 작업, 클라이언트 fetch 대상)
   ├─ lib/               : auth, prisma, validation(zod), judge, piston, contest
   └─ worker/judge.ts    : 🔧 개선 - 별도 프로세스의 채점 워커
   │
   ├──► [PostgreSQL]  : 사용자, 문제, 테스트케이스, 제출, 대회, 공지
   └──► [Piston API]  : POST /api/v2/execute (테스트케이스별 실행)
```

### 2.1 🔧 개선: 비동기 채점 구조
- **기존**: `POST /api/submissions` 요청 안에서 모든 테스트케이스를 순차 채점한 뒤 응답 → 테스트케이스가 많으면 요청이 길게 블로킹되고,
  서버가 재시작되면 `JUDGING` 상태로 영원히 남는 제출이 생긴다.
- **개선**:
  1. API는 제출을 `PENDING`으로 저장하고 즉시 `201` 응답.
  2. `worker/judge.ts`가 주기적으로(예: 500ms) DB에서 `PENDING` 제출을
     `SELECT ... FOR UPDATE SKIP LOCKED`로 1건씩 가져와 `JUDGING` → 결과 상태로 갱신.
  3. 워커 시작 시 오래된 `JUDGING` 제출(예: 5분 이상)을 `PENDING`으로 되돌려 재채점.
  4. 클라이언트는 TanStack Query `refetchInterval`로 최종 상태가 될 때까지 폴링(기존 방식 유지).
- 별도 메시지 큐(Redis 등)는 도입하지 않는다. DB 기반 큐로 충분하다.

### 2.2 권한 처리 원칙
- 페이지: `app/admin/layout.tsx`에서 세션 확인 → 비로그인 `/login`, 일반 사용자 `/` 리다이렉트.
- API: 모든 `/api/admin/**` 핸들러 첫 줄에서 `requireAdminSession()` 호출, 실패 시 `403`.
- 레이아웃 가드만으로는 API가 보호되지 않으므로 **두 곳 모두** 검사한다.

### 2.3 API 응답 규칙
- 성공: `{ <resource> }` 또는 `{ count }` + 적절한 상태 코드(200/201)
- 실패: `{ error: string, errors?: string[] }` + 400/401/403/404/409
- 요청 바디는 항상 `lib/validation.ts`의 Zod 스키마로 `safeParse` → 첫 이슈 메시지를 `error`로 반환
- 클라이언트 폼과 서버 API가 **같은 Zod 스키마를 공유**한다.

---

## 3. 데이터 모델 (Prisma)

```prisma
enum SubmissionStatus {
  PENDING
  COMPILING
  JUDGING
  ACCEPTED
  WRONG_ANSWER
  TIME_LIMIT_EXCEEDED
  MEMORY_LIMIT_EXCEEDED
  RUNTIME_ERROR
  COMPILE_ERROR
  SYSTEM_ERROR
}

enum Language { C CPP PYTHON JAVA }
enum Role { USER ADMIN }

model User {
  id                  String               @id @default(cuid())
  email               String               @unique
  passwordHash        String
  nickname            String
  role                Role                 @default(USER)
  createdAt           DateTime             @default(now())
  submissions         Submission[]
  contestParticipants ContestParticipant[]
}

model Problem {
  id             Int              @id @default(autoincrement())
  title          String
  description    String
  inputFormat    String
  outputFormat   String
  timeLimitMs    Int              @default(1000)
  memoryLimitKb  Int              @default(65536)
  isPublic       Boolean          @default(true)   // 🔧 개선: 대회 전용 문제 숨김용
  createdAt      DateTime         @default(now())
  testCases      TestCase[]
  submissions    Submission[]
  contestEntries ContestProblem[]
}

model TestCase {
  id          Int     @id @default(autoincrement())
  problemId   Int
  problem     Problem @relation(fields: [problemId], references: [id], onDelete: Cascade)
  input       String
  expectedOut String
  isSample    Boolean @default(false)
  order       Int     @default(0)
  @@index([problemId])
}

model Submission {
  id           String           @id @default(cuid())
  userId       String
  user         User             @relation(fields: [userId], references: [id])
  problemId    Int
  problem      Problem          @relation(fields: [problemId], references: [id], onDelete: Cascade)
  contestId    Int?
  contest      Contest?         @relation(fields: [contestId], references: [id], onDelete: SetNull)
  language     Language
  sourceCode   String
  status       SubmissionStatus @default(PENDING)
  timeMs       Int?
  memoryKb     Int?
  errorMessage String?
  createdAt    DateTime         @default(now())
  updatedAt    DateTime         @updatedAt
  @@index([userId])
  @@index([problemId])
  @@index([contestId])
  @@index([status, createdAt])  // 🔧 개선: 워커의 PENDING 조회용
}

model Contest {
  id           Int                  @id @default(autoincrement())
  title        String
  description  String
  startTime    DateTime
  endTime      DateTime
  isPrivate    Boolean              @default(false)
  createdAt    DateTime             @default(now())
  problems     ContestProblem[]
  participants ContestParticipant[]
  submissions  Submission[]
}

model ContestProblem {
  id        Int     @id @default(autoincrement())
  contestId Int
  contest   Contest @relation(fields: [contestId], references: [id], onDelete: Cascade)
  problemId Int
  problem   Problem @relation(fields: [problemId], references: [id])
  label     String  // "A", "B", ...
  order     Int     @default(0)
  @@unique([contestId, label])
  @@index([problemId])
}

model ContestParticipant {
  id        Int     @id @default(autoincrement())
  contestId Int
  contest   Contest @relation(fields: [contestId], references: [id], onDelete: Cascade)
  userId    String
  user      User    @relation(fields: [userId], references: [id], onDelete: Cascade)
  @@unique([contestId, userId])
}

model News {
  id        Int      @id @default(autoincrement())
  title     String
  content   String
  createdAt DateTime @default(now())
}
```

> 기존 개발에서는 마이그레이션이 4번(init → add_user_role → submission_cascade → contest_and_news) 나뉘었다.
> 재구축 시에는 위 스키마를 기준으로 **Phase별로 필요한 모델만 추가**하되, 관계/onDelete 정책은 처음부터 위와 같이 확정한다.

---

## 4. 디렉터리 구조 (목표)

```
Online-judge/
├─ README.md
├─ docs/DEVELOPMENT_PLAN.md          # 이 문서
├─ legacy-php/                       # 참고용 레거시 (실행 X)
└─ oj/
   ├─ AGENTS.md / CLAUDE.md          # Claude Code 작업 규칙
   ├─ docker-compose.yml             # db + piston
   ├─ scripts/install-piston-runtimes.sh   # 🔧 개선
   ├─ prisma/
   │  ├─ schema.prisma
   │  ├─ migrations/
   │  └─ seed.ts                     # 관리자 계정 + 샘플 문제(A+B)
   └─ src/
      ├─ app/
      │  ├─ layout.tsx, providers.tsx, page.tsx, globals.css
      │  ├─ login/, register/
      │  ├─ problems/, problems/[id]/
      │  ├─ submissions/, submissions/[id]/
      │  ├─ ranking/
      │  ├─ contests/, contests/[id]/, contests/[id]/problems/[label]/, contests/[id]/scoreboard/
      │  ├─ news/, news/[id]/
      │  ├─ admin/ (layout.tsx 권한 가드)
      │  │  ├─ page.tsx (대시보드)
      │  │  ├─ problems/ (목록, new, [id]/edit)
      │  │  ├─ contests/ (목록, new, [id]/edit)
      │  │  └─ news/ (목록, new, [id]/edit)
      │  └─ api/
      │     ├─ auth/[...nextauth]/, auth/register/
      │     ├─ submissions/, submissions/[id]/
      │     └─ admin/
      │        ├─ problems/, problems/[id]/, problems/bulk/
      │        ├─ contests/, contests/[id]/, contests/[id]/problems/[cpId]/, contests/[id]/participants/[pid]/
      │        └─ news/, news/[id]/
      ├─ components/
      │  ├─ ui/                      # shadcn 생성 컴포넌트
      │  ├─ nav.tsx, status-badge.tsx, contest-status-badge.tsx
      │  ├─ submit-form.tsx, submission-detail.tsx
      │  └─ admin/                   # problem-form, contest-form, news-form, *-manager, bulk-problem-upload, delete-*-button
      ├─ lib/
      │  ├─ prisma.ts, auth.ts, admin.ts
      │  ├─ validation.ts            # 모든 Zod 스키마
      │  ├─ piston.ts, languageMap.ts, judge.ts
      │  ├─ contest.ts               # 상태 계산, 접근 권한
      │  └─ scoreboard.ts            # 🔧 개선: 스코어보드 계산 순수 함수 분리(테스트 가능)
      ├─ worker/judge.ts             # 🔧 개선: 채점 워커
      └─ types/next-auth.d.ts
```

---

## 5. 개발 단계 (Phase)

> **진행 원칙**
> - Phase 하나 = Claude Code 세션 하나(또는 몇 개) = 커밋 1개 이상.
> - 각 Phase 시작 시 Claude Code에게 **이 문서의 해당 섹션을 읽게 하고** 시작한다.
> - 각 Phase 종료 시 `npm run lint`, `npx tsc --noEmit`, `npm run build`를 통과시키고 완료 기준을 직접 확인한 뒤 커밋한다.

---

### Phase 0. 프로젝트 초기 세팅

**목표**: 빈 Next.js 앱 + 인프라 + 개발 규칙 준비

**작업**
1. `create-next-app`으로 `oj/` 생성 (TypeScript, App Router, `src/` 디렉터리, Tailwind, ESLint, alias `@/*`).
2. `next.config.ts`: `cacheComponents: true`, Turbopack + `@tailwindcss/turbopack` 로더 설정.
3. shadcn/ui 초기화 (style `base-nova`, baseColor `neutral`) 후 컴포넌트 추가:
   `button card input label textarea select table badge separator pagination form sonner`
4. 의존성 설치: `prisma @prisma/client next-auth@beta bcryptjs zod react-hook-form @hookform/resolvers @tanstack/react-query tsx`
5. `docker-compose.yml`: `postgres:16-alpine`(healthcheck 포함) + `ghcr.io/engineer-man/piston`(privileged, 2000 포트).
6. `scripts/install-piston-runtimes.sh`: Piston API(`POST /api/v2/packages`)로 gcc 10.2.0 / python 3.10.0 / java 15.0.2 설치.
7. 루트 `.gitignore`, `oj/CLAUDE.md`(아래 6장 템플릿) 작성.
8. README에 필요한 환경변수 목록 문서화: `DATABASE_URL`, `AUTH_SECRET`, `PISTON_URL`
   (`.env` 파일 자체는 커밋하지 않으며 개발자가 직접 생성).

**완료 기준**
- `docker compose up -d` 후 `curl localhost:2000/api/v2/runtimes`에 c/c++/python/java가 보인다.
- `npm run dev`로 기본 페이지가 뜬다.

**Claude Code 프롬프트 예시**
```
docs/DEVELOPMENT_PLAN.md의 1장, 4장, Phase 0을 읽고 Phase 0을 진행해줘.
Next.js 16은 AGENTS.md 규칙대로 node_modules/next/dist/docs를 먼저 확인해.
완료되면 완료 기준을 직접 검증하고 결과를 알려줘.
```

---

### Phase 1. DB · 인증

**목표**: User 모델, 회원가입/로그인/로그아웃, 역할(Role) 기반 세션

**작업**
1. Prisma 스키마에 `User`, `Role` 추가 → `prisma migrate dev --name init`.
2. `lib/prisma.ts`: 개발 환경 전역 싱글턴.
3. `lib/auth.ts`: Auth.js Credentials provider, `session.strategy = "jwt"`,
   `jwt`/`session` 콜백에서 `id`, `role` 전달. **PrismaAdapter 사용하지 않음** 🔧
4. `types/next-auth.d.ts`: `Session.user`에 `id`, `role` 타입 확장.
5. `lib/validation.ts`: `registerSchema`(email, password ≥ 8, nickname 2~20), `loginSchema`.
6. `POST /api/auth/register`: 중복 이메일 409, bcrypt(10) 해싱.
7. `/login`, `/register` 페이지: React Hook Form + Zod + shadcn Form, 실패 시 sonner 토스트.
8. `components/nav.tsx`: 로그인 상태에 따라 닉네임/로그아웃(Server Action) 또는 로그인/회원가입 버튼.
9. `app/layout.tsx`: `Providers`(QueryClient) + `Nav` + `Toaster`, `lang="ko"`.
10. `prisma/seed.ts`: 관리자 계정 upsert (`admin@example.com` / 개발용 비밀번호).

**완료 기준**
- 회원가입 → 로그인 → 네비게이션에 닉네임 표시 → 로그아웃 흐름 동작
- 중복 이메일, 짧은 비밀번호 등 검증 메시지가 한국어로 표시

**프롬프트 예시**
```
docs/DEVELOPMENT_PLAN.md의 2.2, 2.3, 3장, Phase 1을 읽고 진행해줘.
폼은 React Hook Form + Zod, UI는 shadcn/ui 컴포넌트를 사용해.
```

---

### Phase 2. 문제 · 채점 엔진 연동

**목표**: 문제 조회와 Piston 기반 채점 로직(단위 수준) 완성

**작업**
1. 스키마에 `Problem`, `TestCase`, `Submission`, `SubmissionStatus`, `Language` 추가 → 마이그레이션.
2. `seed.ts`에 샘플 문제 `A+B` (예제 1개 + 히든 2개) 추가. 문제가 이미 있으면 건너뜀.
3. `/problems`: 문제 목록 (번호, 제목, 정답자 수), 페이지네이션.
4. `/problems/[id]`: 설명, 입력/출력 형식, 시간/메모리 제한, **`isSample` 테스트케이스만** 예제로 표시.
5. `lib/languageMap.ts`: `Language` → Piston `{ language, version, filename }` 매핑, 화면 표시용 라벨.
   - Java 파일명은 반드시 `Main.java`.
6. `lib/piston.ts`: `executeOnPiston()` — `run_timeout = timeLimitMs`, `run_memory_limit = memoryLimitKb * 1024`, `compile_timeout = 10000`.
7. `lib/judge.ts`: `judgeSubmission()` — 테스트케이스 순차 실행, 판정 규칙:
   | 조건 | 결과 |
   |---|---|
   | `compile.code !== 0` | COMPILE_ERROR (stderr 저장) |
   | `run.status === "TO"` | TIME_LIMIT_EXCEEDED |
   | `run.code === 137` | MEMORY_LIMIT_EXCEEDED |
   | `run.code !== 0` | RUNTIME_ERROR (stderr 저장) |
   | 정규화된 출력 불일치 | WRONG_ANSWER |
   | 모두 통과 | ACCEPTED |
   - 출력 정규화: `\r\n → \n`, 각 줄 끝 공백 제거, 전체 trim.
   - `timeMs`/`memoryKb`는 테스트케이스 중 최댓값.
   - 🔧 개선: 첫 테스트케이스에서 컴파일 에러가 나면 즉시 종료(이미 그렇게 동작)하고,
     가능하면 컴파일 결과를 재사용하지 못하는 Piston 한계를 주석으로 명시.

**완료 기준**
- A+B 문제를 C/C++/Python/Java 각각 정답·오답·컴파일 에러·무한루프 코드로 `judgeSubmission`을 호출했을 때 기대 판정이 나온다
  (간단한 `scripts/judge-smoke.ts`로 검증).

---

### Phase 3. 제출 · 비동기 채점 워커 · 제출 현황

**목표**: 사용자 제출 → 워커 채점 → 실시간 결과 확인

**작업**
1. `submissionSchema`: problemId, language, sourceCode(1~65536자), contestId(optional).
2. `POST /api/submissions`: 로그인 필수(401), 문제 존재 확인(404), `PENDING`으로 생성 후 즉시 201. 🔧
3. `src/worker/judge.ts` 🔧:
   - 루프: 트랜잭션 안에서 `$queryRaw`로 `status='PENDING' ORDER BY createdAt LIMIT 1 FOR UPDATE SKIP LOCKED` → `JUDGING` 갱신
   - `judgeSubmission` 호출 → 결과 저장, 예외 시 `SYSTEM_ERROR` + "채점 엔진 호출에 실패했습니다."
   - 시작 시 5분 이상 `JUDGING`인 제출을 `PENDING`으로 복구
   - `package.json`에 `"worker": "tsx src/worker/judge.ts"`, 개발 시 `npm run dev`와 함께 실행
4. `/problems/[id]`에 `SubmitForm`(언어 Select + Textarea) → 제출 후 `/submissions/[id]`로 이동.
5. `GET /api/submissions/[id]`: 소스 코드는 **본인 또는 ADMIN**에게만 반환 🔧(기존은 본인만).
6. `/submissions/[id]`: `SubmissionDetail` 클라이언트 컴포넌트, `useQuery` + `refetchInterval`
   (PENDING/COMPILING/JUDGING이면 1초, 최종 상태면 중지). 컴파일/런타임 에러 메시지 표시.
7. `/submissions`: 최근 50건 (제출자, 문제, 언어, 결과 배지, 시간, 메모리). `StatusBadge` 컴포넌트로 상태별 색상/한국어 라벨.
   - 🔧 개선: **진행 중인 대회 제출은 목록에서 숨김**(대회 종료 후 공개).

**완료 기준**
- 제출 직후 화면이 "채점 대기 → 채점 중 → 결과"로 자동 갱신된다.
- 워커를 끈 상태에서 제출하면 PENDING으로 남고, 워커를 켜면 채점된다.

---

### Phase 4. 관리자 — 문제 관리

**목표**: 관리자가 웹에서 문제와 테스트케이스를 관리

**작업**
1. `lib/admin.ts`: `requireAdminSession()`.
2. `app/admin/layout.tsx`: 권한 가드. `/admin` 대시보드에 문제/대회/공지 메뉴 카드.
3. Nav에 ADMIN일 때만 "관리자" 링크.
4. `problemSchema` / `testCaseSchema` (테스트케이스 ≥ 1개).
5. API: `POST /api/admin/problems`, `PATCH|DELETE /api/admin/problems/[id]`
   - 수정 시 트랜잭션으로 테스트케이스 전체 삭제 후 재생성(`order`는 배열 인덱스).
   - 삭제 시 테스트케이스·제출 Cascade (대회에 포함된 문제면 409로 막기 🔧).
6. `components/admin/problem-form.tsx`: `useFieldArray`로 테스트케이스 동적 추가/삭제, 예제 여부 체크.
7. `/admin/problems` 목록, `/new`, `/[id]/edit`, 삭제 확인 버튼.
8. **JSON 일괄 업로드**:
   - `bulkProblemSchema` = `problemSchema[]` (1~200개)
   - `POST /api/admin/problems/bulk` (multipart `file`) → JSON 파싱 실패 400, 검증 실패 시 `"문제 N번 (경로): 메시지"` 형식으로 최대 20개 에러 반환, 성공 시 `$transaction`으로 일괄 생성 후 `{ count }`
   - `bulk-problem-upload.tsx`: 템플릿 JSON 다운로드 버튼 + 파일 선택 업로드

**완료 기준**
- 일반 사용자가 `/admin` 접근 시 리다이렉트, `/api/admin/**` 호출 시 403.
- 템플릿 JSON으로 업로드한 문제가 목록에 나타나고 제출/채점된다.

---

### Phase 5. 랭킹

**작업**
1. `/ranking`: 사용자별 해결 문제 수(서로 다른 problemId의 ACCEPTED), 총 제출 수, 정답률.
2. 정렬: 해결 수 desc → 제출 수 asc → 가입일 asc. 제출 0건 사용자 제외.
3. `groupBy`로 집계 (N+1 쿼리 금지).
4. 🔧 개선: 페이지네이션(50명 단위), 공개 문제(`isPublic`) 기준으로만 집계할지 결정해 일관되게 적용.

---

### Phase 6. 대회 (Contest)

**목표**: ICPC 방식 대회 운영

**작업**
1. 스키마: `Contest`, `ContestProblem`, `ContestParticipant`, `Submission.contestId` → 마이그레이션.
2. `lib/contest.ts`:
   - `getContestStatus()` → `UPCOMING | RUNNING | ENDED` (+ 한국어 라벨)
   - `canViewContestProblems()` → 공개 대회 또는 ADMIN 또는 참가자
   - `toDatetimeLocalValue()` (datetime-local 입력용)
3. 사용자 화면:
   - `/contests`: 상태 배지 포함 목록
   - `/contests/[id]`: 설명, 기간, 문제 목록(시작 전에는 숨김, 비공개 대회는 권한 확인)
   - `/contests/[id]/problems/[label]`: 문제 + 대회용 SubmitForm(`contestId` 포함)
   - `/contests/[id]/scoreboard`
4. 제출 API 대회 검증: 대회에 해당 문제 존재(404), `RUNNING`일 때만(403), 비공개 대회는 참가자/ADMIN만(403).
5. 스코어보드 (`lib/scoreboard.ts` 순수 함수로 분리 🔧):
   - 셀: 해결 여부, 오답 횟수, 해결 시각(대회 시작 기준 분)
   - 해결 후 제출은 무시, 페널티 = 해결 시각 + 오답 × 20분
   - 정렬: 해결 수 desc → 페널티 asc
   - 🔧 개선: `COMPILE_ERROR`, `SYSTEM_ERROR`는 오답 횟수에서 제외, 채점 중 제출은 "?" 표시
6. 관리자:
   - `contestSchema` (종료 > 시작 refine), `contestProblemSchema` (label 1~2자), `contestParticipantSchema` (email)
   - API: `/api/admin/contests`, `/[id]`, `/[id]/problems`, `/[id]/problems/[cpId]`, `/[id]/participants`, `/[id]/participants/[pid]`
   - `contest-form.tsx`, `contest-problem-manager.tsx`(문제 ID + 레이블 추가/삭제), `contest-participant-manager.tsx`(이메일로 초대/삭제)

**완료 기준**
- 비공개 대회: 비참가자는 문제/스코어보드 404, 참가자는 제출 가능
- 대회 시간 외 제출 403
- 2명 이상이 제출했을 때 스코어보드 순위·페널티가 규칙대로 계산(`scoreboard.ts` 단위 테스트로 확인)

---

### Phase 7. 공지 (News)

**작업**
1. 스키마 `News` → 마이그레이션 (대회와 같은 마이그레이션에 포함해도 됨).
2. `/news` 목록(최신순), `/news/[id]` 상세 (본문 `whitespace-pre-wrap`).
3. 관리자: `newsSchema`, `/api/admin/news`, `/api/admin/news/[id]`, `news-form.tsx`, 삭제 버튼.
4. 메인 페이지(`/`)에 최근 공지 3건 + 진행 중 대회 표시.

---

### Phase 8. 품질 · 마무리

**작업**
1. 테스트 도입 🔧: Vitest로 `judge.ts`(출력 정규화/판정 매핑, Piston 응답 mock), `scoreboard.ts`, `validation.ts` 단위 테스트.
2. 에러/로딩 UI: `loading.tsx`, `not-found.tsx`, `error.tsx`.
3. 보안 점검:
   - 모든 admin API 권한 검사 누락 여부 grep 확인
   - 히든 테스트케이스가 어떤 응답에도 노출되지 않는지 확인
   - 제출 API 레이트 리밋(사용자당 N초 1회) 🔧
4. README 갱신: 실행 방법(docker → runtime 설치 → migrate → seed → dev + worker), 환경변수, 기능 범위.
5. `/code-review`, `/security-review`로 최종 점검.

---

## 6. `oj/CLAUDE.md` 템플릿 (Phase 0에서 생성)

```markdown
# 프로젝트 규칙

@AGENTS.md

## 스택
Next.js 16 App Router / React 19 / TypeScript / Tailwind v4 / shadcn/ui(base-nova) /
React Hook Form + Zod v4 / TanStack Query / Prisma 6 + PostgreSQL / Auth.js v5(JWT) / Piston

## 규칙
- 응답, 코드 주석, 커밋 메시지, 문서는 한국어. 변수/함수명은 영어.
- 들여쓰기 2칸.
- 모든 입력 검증 스키마는 src/lib/validation.ts에 두고 클라이언트 폼과 API가 공유한다.
- /api/admin/** 핸들러는 첫 줄에서 requireAdminSession()을 호출한다.
- 페이지 데이터 조회는 서버 컴포넌트에서 Prisma로 직접, 변경 작업은 Route Handler + 클라이언트 fetch.
- 동적 라우트의 params는 Promise이므로 await 한다.
- 히든 테스트케이스(isSample=false)는 절대 클라이언트로 보내지 않는다.
- 채점은 API에서 직접 하지 않고 worker가 처리한다.
- legacy-php/는 기능 참고용이며 수정하지 않는다.

## 명령어
- 인프라: docker compose up -d && ./scripts/install-piston-runtimes.sh
- DB: npx prisma migrate dev / npx tsx prisma/seed.ts
- 개발: npm run dev (앱) + npm run worker (채점 워커)
- 검증: npm run lint && npx tsc --noEmit && npm run build
```

---

## 7. Claude Code 활용 가이드

1. **Phase 단위로 세션을 나눈다** — 한 세션에 여러 Phase를 몰아넣지 않는다. 컨텍스트가 짧을수록 정확하다.
2. **시작 프롬프트 공식**
   ```
   docs/DEVELOPMENT_PLAN.md의 [관련 장]과 Phase N을 읽고 진행해줘.
   먼저 구현 계획을 보여주고, 내가 승인하면 구현해줘.
   완료 후 완료 기준을 직접 검증하고 lint/tsc/build 결과를 알려줘.
   ```
   - 큰 Phase(3, 4, 6)는 Plan 모드(`Shift+Tab`)로 계획부터 확인한다.
3. **레거시 참고가 필요할 때**
   ```
   legacy-php/admin/contest_add.php를 읽고 우리 대회 생성 기능에 빠진 필드가 있는지 비교해줘. 코드는 수정하지 마.
   ```
4. **커밋** — Phase 완료 후 "변경사항을 한국어 커밋 메시지로 커밋해줘"로 Phase별 커밋을 남긴다.
   (기존 커밋 흐름: 초기 구축(MVP+관리자) → 랭킹 → 대회·공지 → 문제 일괄 업로드)
5. **UI 컴포넌트 추가** — shadcn MCP가 연결되어 있으므로 "shadcn에서 dialog 컴포넌트 추가해줘"처럼 요청한다.
6. **검증 습관** — 채점 관련 변경 후에는 반드시 실제 제출로 4개 언어 × (정답/오답/CE/TLE) 확인을 요청한다.

---

## 8. 체크리스트 요약

| Phase | 내용 | 주요 산출물 | 상태 |
|---|---|---|---|
| 0 | 초기 세팅 | Next.js 앱, docker-compose, Piston 런타임 스크립트, CLAUDE.md | ☐ |
| 1 | DB·인증 | User 모델, 로그인/회원가입, Nav, seed | ☐ |
| 2 | 문제·채점 엔진 | Problem/TestCase, piston.ts, judge.ts | ☐ |
| 3 | 제출·워커 | 제출 API, 채점 워커, 제출 현황/상세 폴링 | ☐ |
| 4 | 관리자 문제 관리 | 문제 CRUD, 테스트케이스 편집, JSON 일괄 업로드 | ☐ |
| 5 | 랭킹 | /ranking | ☐ |
| 6 | 대회 | 대회 CRUD, 참가자, 스코어보드 | ☐ |
| 7 | 공지 | 공지 CRUD, 메인 페이지 | ☐ |
| 8 | 품질 | 테스트, 에러 UI, 보안 점검, README | ☐ |

## 9. 이후 확장 로드맵 (legacy-php 기능 기준)
| 기능 | 레거시 참고 파일 |
|---|---|
| 재채점 | `legacy-php/admin/rejudge.php` |
| 문제 XML import/export | `legacy-php/admin/problem_import_xml.php`, `problem_export_xml.php` |
| 팀 계정 일괄 생성 | `legacy-php/admin/team_generate.php` |
| 권한(privilege) 세분화 | `legacy-php/admin/privilege_*.php` |
| 소스 비교/표절 검사 | `legacy-php/template/koreatech/comparesource.php` |
| 대회 통계 | `legacy-php/conteststatistics.php` |
| 사용자 정보/수정 | `legacy-php/modifypage.php`, `template/koreatech/userinfo.php` |
| 비밀번호 찾기 | `template/koreatech/lostpassword*.php` |
