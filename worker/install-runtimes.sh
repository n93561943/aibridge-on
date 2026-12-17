#!/usr/bin/env bash
# Piston 언어 런타임 설치(SPEC 12.1, D12: Python 먼저).
# 사용법: ./worker/install-runtimes.sh  (PISTON_URL 기본값 http://127.0.0.1:2000)
set -euo pipefail

PISTON_URL="${PISTON_URL:-http://127.0.0.1:2000}"

# 설치할 런타임 목록 "언어 버전". 언어를 늘릴 때 여기에 추가한다.
RUNTIMES=(
  "python 3.10.0"
)

# Piston API가 뜰 때까지 최대 60초 기다린다.
for _ in $(seq 1 30); do
  if curl -fsS "$PISTON_URL/api/v2/runtimes" >/dev/null 2>&1; then
    break
  fi
  sleep 2
done
curl -fsS "$PISTON_URL/api/v2/runtimes" >/dev/null || {
  echo "Piston API($PISTON_URL)에 연결할 수 없습니다. docker compose가 실행 중인지 확인하세요." >&2
  exit 1
}

for entry in "${RUNTIMES[@]}"; do
  read -r language version <<<"$entry"
  if curl -fsS "$PISTON_URL/api/v2/runtimes" | grep -q "\"language\":\"$language\",\"version\":\"$version\""; then
    echo "이미 설치됨: $language $version"
    continue
  fi
  echo "설치 중: $language $version (수 분 걸릴 수 있습니다)"
  curl -fsS -X POST "$PISTON_URL/api/v2/packages" \
    -H "Content-Type: application/json" \
    -d "{\"language\":\"$language\",\"version\":\"$version\"}"
  echo
done

echo "설치된 런타임:"
curl -fsS "$PISTON_URL/api/v2/runtimes"
echo
