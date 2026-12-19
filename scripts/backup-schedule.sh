#!/usr/bin/env bash
set -euo pipefail

# 운영 DB 주간 자동 백업(macOS launchd). scripts/backup.sh를 매주 월요일 12:30에 실행한다.
#   ./scripts/backup-schedule.sh install <운영 프로젝트 ref>   등록(바로 한 번 실행해 확인)
#   ./scripts/backup-schedule.sh status                        최근 실행 결과
#   ./scripts/backup-schedule.sh uninstall                     해제
#
# - Mac이 잠자기 중이었으면 깨어날 때 실행되고, 꺼져 있었으면 그 주는 건너뛴다.
# - Docker Desktop이 꺼져 있으면 실패하고 알림 센터에 알린다.
# - 로그: ~/Backups/aibridge-on/backup.log

LABEL="com.aibridgeon.backup"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG_DIR="${BACKUP_DIR:-$HOME/Backups/aibridge-on}"
LOG="$LOG_DIR/backup.log"

case "${1:-}" in
  install)
    REF="${2:-}"
    if [ -z "$REF" ]; then
      echo "사용법: $0 install <운영 프로젝트 ref>" >&2
      exit 1
    fi
    mkdir -p "$LOG_DIR" "$HOME/Library/LaunchAgents"
    chmod 700 "$LOG_DIR"
    cat >"$PLIST" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/bash</string>
    <string>-c</string>
    <string>echo "=== \$(date '+%F %T')"; "$REPO_DIR/scripts/backup.sh" || { code=\$?; /usr/bin/osascript -e 'display notification "운영 DB 백업 실패 - ~/Backups/aibridge-on/backup.log 확인" with title "AI Bridge:ON 백업"'; exit \$code; }</string>
  </array>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>BACKUP_PROJECT_REF</key><string>$REF</string>
  </dict>
  <key>StartCalendarInterval</key>
  <dict>
    <key>Weekday</key><integer>1</integer>
    <key>Hour</key><integer>12</integer>
    <key>Minute</key><integer>30</integer>
  </dict>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    echo "등록했습니다: 매주 월요일 12:30 → $LOG"
    echo "확인을 위해 지금 한 번 실행합니다."
    launchctl kickstart "gui/$(id -u)/$LABEL"
    ;;
  status)
    launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null | grep -E "state|last exit code|runs" || echo "등록되어 있지 않습니다."
    tail -n 5 "$LOG" 2>/dev/null || true
    ls -1d "$LOG_DIR"/20*_* 2>/dev/null | tail -n 3 || true
    ;;
  uninstall)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "해제했습니다(백업 파일은 남겨 둡니다)."
    ;;
  *)
    echo "사용법: $0 install <운영 프로젝트 ref> | status | uninstall" >&2
    exit 1
    ;;
esac
