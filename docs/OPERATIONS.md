# 운영 가이드 — AI Bridge:ON

정식 오픈 뒤 운영자가 보는 문서. 기능 명세는 [`SPEC.md`](SPEC.md), 개발 환경은 [`../README.md`](../README.md), 채점 서버는 [`../worker/README.md`](../worker/README.md).

## 1. 구성

| 구성 | 어디 | 비고 |
| --- | --- | --- |
| 웹 | Vercel(`icn1`), 도메인 `NEXT_PUBLIC_SITE_URL` | `main`에 push하면 자동 배포 |
| DB·로그인·파일 | Supabase **운영** 프로젝트 `czzkthybjmqbdilyzjcb`(서울) | 개발·E2E는 **개발** 프로젝트 `ndanqrowufliyauavzbi`(아래 3장) |
| 채점 서버 | Google Cloud Compute Engine `aibridge-judge`(서울) | Piston + 워커, `judge_worker` 역할로만 DB 접속 |
| 메일 | Resend | 로그인 코드(Supabase SMTP), 보호자 동의 요청 |
| AI | Anthropic | 교사의 AI 토론 주제 생성 |
| 예약 작업 | Vercel Cron(휴지통 정리, 매일 03:00 KST), Supabase pg_cron(만료 계정 삭제) | |
| 백업 | 운영자 Mac launchd(매주 월 12:30) → `~/Backups/aibridge-on` | 4장 |

## 2. 배포 순서

1. 개발 프로젝트에 마이그레이션 적용 → 로컬에서 `npm run lint && npm run typecheck && npm test`, 필요한 E2E
2. **운영 프로젝트에 마이그레이션 적용**(웹보다 먼저 — 새 코드가 새 컬럼·함수를 찾으므로)
   마이그레이션 파일은 저장소에 있으므로 저장소 루트에서 연결을 잠시 운영으로 바꿔 적용한다.
   ```bash
   npx supabase link --project-ref <운영 ref> </dev/null && npx supabase db push --yes </dev/null
   npx supabase link --project-ref <개발 ref> </dev/null      # 끝나면 반드시 개발로 되돌린다
   ```
3. `git push origin main` → Vercel 자동 배포 → 사이트에서 주요 화면 확인
4. 판정 로직(`lib/judge/verdict.ts` 등)이 바뀌었으면 채점 서버도 업데이트([worker/README.md 4.4](../worker/README.md))

**캐시 주의**: 공개 메뉴·게시물은 Vercel 데이터 캐시에 최대 1시간 남고, 이 캐시는 새로 배포해도 지워지지 않는다.
마이그레이션으로 메뉴·게시물 데이터를 직접 바꿨다면(예: P11의 공지사항 → AI소식) 배포 뒤 다음 중 하나를 한다.
- 관리자 화면에서 메뉴(또는 게시물)를 한 번 저장해 캐시를 지운다.
- 행 모양이 바뀌었다면 `lib/menus/queries.ts`·`lib/posts/public.ts`의 캐시 키(버전)를 올려서 배포한다.

방침·약관을 바꿀 때는 시행일을 7일 뒤로 잡고 개정 안내를 함께 올린다(방침 11장).

## 3. 개발·운영 분리

- 로컬 `.env.local`과 저장소의 `supabase link`는 **개발** 프로젝트를 가리킨다. E2E는 회원을 만들고 지우며 실제 메일도 보내므로 운영 프로젝트로 돌리지 않는다.
- 운영 값(`SUPABASE_SERVICE_ROLE_KEY` 등)은 Vercel 환경변수에만 둔다.
- 개발 프로젝트를 새로 만들 때:
  1. Supabase 대시보드에서 새 프로젝트(서울 리전) 생성
  2. `npx supabase link --project-ref <개발 ref> </dev/null && npx supabase db push --yes </dev/null`
  3. `.env.local`의 `NEXT_PUBLIC_SUPABASE_URL`·`NEXT_PUBLIC_SUPABASE_ANON_KEY`·`SUPABASE_SERVICE_ROLE_KEY`를 개발 프로젝트 값으로 교체
  4. README "인증 설정"(이메일 코드 템플릿·Rate Limits·URL)을 개발 프로젝트에도 똑같이 적용
  5. 개발 프로젝트에서도 `judge_worker` 비밀번호를 정해 `worker/.env.dev`에 둔다. 로컬 `npm run judge:worker`는 이 파일을 읽는다(`worker/.env`와 GCE 서버는 운영 값)

## 4. 백업과 복원

### 백업

- 자동: 매주 월요일 12:30, `scripts/backup.sh` → `~/Backups/aibridge-on/<시각>/{roles,schema,data}.sql.gz`, 30일 보관. Mac이 꺼져 있던 주는 건너뛰고, 실패하면 알림 센터에 뜬다.
- 확인: `./scripts/backup-schedule.sh status`(마지막 종료 코드 0, 최근 폴더 날짜)
- 수동(학기 시작 전, 큰 마이그레이션 전): `BACKUP_PROJECT_REF=<운영 ref> ./scripts/backup.sh`
- 들어가지 않는 것: Storage 파일 본문(이미지·첨부). 학기마다 대시보드 Storage에서 버킷을 내려받아 따로 보관한다.
- 백업 폴더는 개인정보다. 외장 디스크에 옮길 때는 암호화된 디스크를 쓴다.

### 복원(빈 프로젝트에)

`psql`이 필요하다(`brew install libpq && brew link --force libpq`). 대상은 **새로 만든 빈 Supabase 프로젝트**다 — 운영 프로젝트에 덮어쓰지 않는다.

```bash
B=~/Backups/aibridge-on/<시각>
gunzip -k $B/*.sql.gz
psql --single-transaction --variable ON_ERROR_STOP=1 \
  --file $B/roles.sql --file $B/schema.sql \
  --command 'SET session_replication_role = replica' --file $B/data.sql \
  --dbname "postgresql://postgres:<비밀번호>@<새 프로젝트 호스트>:5432/postgres"
```

복원 뒤 Vercel 환경변수를 새 프로젝트 값으로 바꾸고, `judge_worker` 비밀번호를 다시 정해 채점 서버 `.env`를 고친다. 학기에 한 번은 개발용 빈 프로젝트에 복원해 보는 연습을 한다(복원한 개발 프로젝트는 연습 뒤 지운다 — 실제 회원 정보가 들어 있다).

## 5. 정기 점검

| 주기 | 할 일 |
| --- | --- |
| 매주 | 백업 `status` 확인, 관리자 대시보드(승인 대기·신고·채점 서버·AI 비용) |
| 매월 | AI 월 비용과 Anthropic 콘솔 한도, Resend 발송량, Supabase 사용량(DB·Storage·Auth), GCE 청구액 |
| 학기 시작 전 | 수동 백업 + Storage 내려받기, 채점 서버 스모크 테스트(11개), 레벨 기준표·대회 일정 점검, 복원 연습 |
| 방학 | 채점 서버 VM 중지(제출은 대기로 남는다), 시작 전에 켜고 스모크 테스트 |
| 키 교체(유출 의심 시 즉시) | Supabase service role·anon 키 재발급 → Vercel 환경변수, `judge_worker` 비밀번호 → GCE `.env`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY`, `CRON_SECRET` |

## 6. 장애 대응

| 증상 | 먼저 볼 곳 | 조치 |
| --- | --- | --- |
| 로그인 코드 메일이 안 옴 | Supabase → Authentication → Logs, Resend 대시보드 | SMTP가 Resend인지, Rate Limits(시간당 발송 수) 확인 |
| 보호자 동의 메일이 안 감 | Vercel 함수 로그(`guardian_mail_failed`), Resend | 관리자 → 회원 → 보호자 동의 대기에서 재발송 |
| "채점 서버 점검 중" | 관리자 → 온라인 저지 → 채점 서버, GCE VM 상태 | [worker/README.md 4.5](../worker/README.md) |
| AI 생성이 막힘 | 관리자 대시보드 AI 비용(예산 100%?), 설정의 AI 끄기 스위치 | 예산 조정 또는 다음 달까지 대기 |
| 사이트 전체 오류 | Vercel 배포 로그, `/api/health` | 직전 배포로 Instant Rollback |
| 잘못된 마이그레이션 | Supabase 로그 | 되돌리는 새 마이그레이션 작성(이미 적용된 파일은 고치지 않는다). 데이터 손상이면 4장 복원 |
| 개인정보 유출 의심 | 관리자 감사 로그, Supabase Auth 로그 | 키 교체(5장), 72시간 안에 개인정보보호위원회 신고 여부 판단, 대상자 통지 |
