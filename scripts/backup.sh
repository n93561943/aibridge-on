#!/usr/bin/env bash
set -euo pipefail

# 운영 DB 백업(SPEC 8장 "백업"). 역할·스키마·데이터를 각각 덤프해 날짜 폴더 하나에 gzip으로 둔다.
#   주의: `supabase db dump`는 옵션이 없으면 스키마만 받는다. 데이터는 --data-only로 따로 받아야 한다.
#   Storage에 올린 파일 본문(이미지·첨부)은 들어가지 않는다(파일 목록 storage.objects만 들어감).
#
# 접속 방법(둘 중 하나):
#   1) 비밀번호 없이(권장): supabase CLI 로그인 + 운영 프로젝트에 연결된 전용 작업 폴더
#        BACKUP_PROJECT_REF=<운영 ref> ./scripts/backup.sh
#      처음 실행하면 BACKUP_WORKDIR(기본 ~/.aibridge-backup)에 운영 프로젝트를 연결해 둔다.
#      저장소의 supabase/ 연결(개발 프로젝트)과 섞이지 않는다.
#   2) 접속 주소: SUPABASE_DB_URL="postgresql://postgres:<비밀번호>@<호스트>:5432/postgres" ./scripts/backup.sh
#
# 옵션(환경변수):
#   BACKUP_DIR        저장 위치(기본 ~/Backups/aibridge-on, 권한 700). 개인정보가 들어 있으니 클라우드 동기화 폴더는 피한다
#   BACKUP_KEEP_DAYS  이보다 오래된 백업은 지운다(기본 30일, 0이면 안 지움)
#
# `supabase db dump`는 Docker로 pg_dump를 돌린다 → Docker Desktop이 켜져 있어야 한다.
# 매주 자동 실행: scripts/backup-schedule.sh install (macOS launchd)

OUT_ROOT="${BACKUP_DIR:-$HOME/Backups/aibridge-on}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
WORKDIR="${BACKUP_WORKDIR:-$HOME/.aibridge-backup}"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
SUPABASE=(npx --prefix "$REPO_DIR" supabase)

if ! docker info >/dev/null 2>&1; then
  echo "Docker가 실행 중이 아닙니다. Docker Desktop을 켠 뒤 다시 실행하세요." >&2
  exit 2
fi

if [ -n "${SUPABASE_DB_URL:-}" ]; then
  TARGET=(--db-url "$SUPABASE_DB_URL")
elif [ -n "${BACKUP_PROJECT_REF:-}" ]; then
  mkdir -p "$WORKDIR"
  if [ "$(cat "$WORKDIR/supabase/.temp/project-ref" 2>/dev/null)" != "$BACKUP_PROJECT_REF" ]; then
    echo "백업용 작업 폴더(${WORKDIR})를 운영 프로젝트 ${BACKUP_PROJECT_REF}에 연결합니다."
    (cd "$WORKDIR" && [ -f supabase/config.toml ] || "${SUPABASE[@]}" init --workdir "$WORKDIR" </dev/null >/dev/null)
    "${SUPABASE[@]}" link --workdir "$WORKDIR" --project-ref "$BACKUP_PROJECT_REF" </dev/null
  fi
  TARGET=(--linked --workdir "$WORKDIR")
else
  echo "BACKUP_PROJECT_REF(권장) 또는 SUPABASE_DB_URL이 필요합니다." >&2
  exit 1
fi

umask 077
mkdir -p "$OUT_ROOT"
chmod 700 "$OUT_ROOT"
OUT="$OUT_ROOT/$(date +%Y%m%d_%H%M%S)"
mkdir -p "$OUT"

echo "DB 덤프 시작 → $OUT"
"${SUPABASE[@]}" db dump "${TARGET[@]}" --role-only -f "$OUT/roles.sql" </dev/null
"${SUPABASE[@]}" db dump "${TARGET[@]}" -f "$OUT/schema.sql" </dev/null
"${SUPABASE[@]}" db dump "${TARGET[@]}" --data-only --use-copy -f "$OUT/data.sql" </dev/null

# 데이터가 실제로 들어 있는지 확인(회원 표가 없으면 실패로 본다)
if ! grep -q '^COPY "auth"."users"' "$OUT/data.sql" || ! grep -q '^COPY "public"."profiles"' "$OUT/data.sql"; then
  echo "데이터 덤프에 회원 표가 없습니다. 백업이 불완전합니다: ${OUT}" >&2
  exit 3
fi

gzip -f "$OUT"/*.sql
echo "완료: $OUT ($(du -sh "$OUT" | cut -f1))"

if [ "$KEEP_DAYS" -gt 0 ]; then
  find "$OUT_ROOT" -mindepth 1 -maxdepth 1 -type d -name '20*_*' -mtime "+${KEEP_DAYS}" -print -exec rm -rf {} +
fi
