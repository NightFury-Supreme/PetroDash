#!/usr/bin/env bash
set -e

RAW_BASE="https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main"
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOCAL_SCRIPT="$SCRIPT_DIR/pterodash.sh"

if [ "${PETRODASH_SCRIPT_REFRESHED:-0}" != "1" ] && [ "${PETRODASH_SKIP_SCRIPT_REFRESH:-0}" != "1" ] && command -v curl >/dev/null 2>&1; then
    TMP_SCRIPT=$(mktemp "/tmp/.pterodash.fresh.XXXXXX" 2>/dev/null || true)
    if [ -n "$TMP_SCRIPT" ] && curl -fsSL --max-time 30 "${RAW_BASE}/pterodash.sh" -o "$TMP_SCRIPT" 2>/dev/null \
        && [ -s "$TMP_SCRIPT" ] \
        && bash -n "$TMP_SCRIPT" 2>/dev/null \
        && grep -q 'load_and_run_modules' "$TMP_SCRIPT" 2>/dev/null; then
        chmod +x "$TMP_SCRIPT"
        exec env PETRODASH_SCRIPT_REFRESHED=1 PETRODASH_SCRIPT_TEMPFILE="$TMP_SCRIPT" bash "$TMP_SCRIPT" "$@"
    fi
    rm -f "$TMP_SCRIPT" 2>/dev/null || true
    echo "[WARN] Failed to fetch the latest pterodash.sh from GitHub." >&2
    USE_LOCAL="n"
    read -rp "Continue with the local script instead? (y/N): " USE_LOCAL || USE_LOCAL="n"
    if [[ ! "$USE_LOCAL" =~ ^[Yy]$ ]]; then
        exit 1
    fi
fi

exec bash "$LOCAL_SCRIPT" "$@"
