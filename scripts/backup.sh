#!/usr/bin/env bash
set -euo pipefail

# DB 전체 덤프(SPEC 8장 "백업"). 스키마+데이터를 한 번에 받는다.
#
# 사용법:
#   SUPABASE_DB_URL="postgresql://postgres:<비밀번호>@<호스트>:5432/postgres" ./scripts/backup.sh
#
# SUPABASE_DB_URL은 Supabase 대시보드 → Project Settings → Database → Connection string(URI)
# 에서 복사한다(비밀번호는 퍼센트 인코딩 필요). 비밀번호를 쉘 기록에 남기지 않으려면
# 비워 둔 채 실행해 supabase CLI가 물어보게 하거나, 터미널 앞에 공백을 붙여 입력한다.
#
# 옵션(환경변수):
#   BACKUP_DIR        덤프 저장 위치(기본 backups/, .gitignore에 이미 제외됨 - 개인정보 포함)
#   BACKUP_KEEP_DAYS  이보다 오래된 백업은 지운다(기본 30일, 0이면 안 지움)
#
# 이 스크립트는 "지금 한 번" 받는 용도다. 주기적으로 돌리려면 사람이 직접 관리하는 서버나
# GitHub Actions의 스케줄 잡에서 호출한다(Vercel은 파일이 요청마다 사라져 적합하지 않다).
# Supabase 유료 플랜의 자동 백업(Point-in-Time Recovery)과 함께 쓰는 이중 안전장치로 생각한다.

if [ -z "${SUPABASE_DB_URL:-}" ]; then
  echo "SUPABASE_DB_URL 환경변수가 필요합니다." >&2
  echo "Supabase 대시보드 → Project Settings → Database → Connection string(URI)에서 복사하세요." >&2
  exit 1
fi

cd "$(dirname "$0")/.."

OUT_DIR="${BACKUP_DIR:-backups}"
mkdir -p "$OUT_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
FILE="$OUT_DIR/aibridgeon_${TIMESTAMP}.sql"

echo "DB 덤프 시작 → $FILE"
npx supabase db dump --db-url "$SUPABASE_DB_URL" -f "$FILE"

gzip -f "$FILE"
echo "완료: ${FILE}.gz ($(du -h "${FILE}.gz" | cut -f1))"

KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
if [ "$KEEP_DAYS" -gt 0 ]; then
  find "$OUT_DIR" -name 'aibridgeon_*.sql.gz' -mtime "+${KEEP_DAYS}" -print -delete
fi
