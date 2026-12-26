#!/usr/bin/env bash

set -e

RAW_BASE="https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main"
DEFAULT_INSTALL_DIR="/var/www/pterodash"

if [ -d "$DEFAULT_INSTALL_DIR" ] && [ -f "$DEFAULT_INSTALL_DIR/docker-compose.yml" ]; then
    INSTALL_DIR="$DEFAULT_INSTALL_DIR"
elif [ -n "${BASH_SOURCE[0]}" ] && [ -f "${BASH_SOURCE[0]}" ] && [ -f "$(dirname "${BASH_SOURCE[0]}")/docker-compose.yml" ]; then
    INSTALL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
else
    INSTALL_DIR="$DEFAULT_INSTALL_DIR"
fi

SELF_SCRIPT_PATH=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ] && [[ "${BASH_SOURCE[0]}" == *.sh ]]; then
    SELF_SCRIPT_PATH="$(realpath "${BASH_SOURCE[0]}" 2>/dev/null || printf '%s/%s' "$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)" "$(basename "${BASH_SOURCE[0]}")")"
fi

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

COMPOSE_CMD=""
if docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
fi

validate_domain() {
    local d="$1"
    [[ "$d" =~ ^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$ || "$d" == "localhost" || "$d" =~ ^([0-9]{1,3}\.){3}[0-9]{1,3}$ ]]
}

normalize_domain() {
    local d="$1"
    d="${d//[[:space:]]/}"
    d="${d#https://}"
    d="${d#http://}"
    d="${d%/}"
    printf '%s' "$d"
}

set_env_var() {
    local file="$1"
    local key="$2"
    local value="$3"
    local tmp_file
    tmp_file=$(mktemp "$(dirname "$file")/.env.tmp.XXXXXX")
    EV_KEY="$key" EV_VAL="$value" awk '
        BEGIN { k = ENVIRON["EV_KEY"]; v = ENVIRON["EV_VAL"]; updated = 0 }
        index($0, k "=") == 1 {
            if (!updated) {
                print k "=" v
                updated = 1
            }
            next
        }
        { print }
        END {
            if (!updated) {
                print k "=" v
            }
        }
    ' "$file" > "$tmp_file"
    chmod 600 "$tmp_file"
    mv "$tmp_file" "$file"
}

get_env_var() {
    local file="$1"
    local key="$2"
    EV_KEY="$key" awk '
        BEGIN { k = ENVIRON["EV_KEY"] }
        index($0, k "=") == 1 {
            print substr($0, length(k) + 2)
            exit
        }
    ' "$file"
}

UPDATER_STATE_DIR="$INSTALL_DIR/updater-data"
UPDATER_SERVICE_NAME="pterodash-updater"

json_escape() {
    local s="$1"
    s="${s//\\/\\\\}"
    s="${s//\"/\\\"}"
    s="${s//$'\r'/}"
    s="${s//$'\t'/ }"
    s="${s//$'\n'/\\n}"
    printf '%s' "$s" | tr -d '\000-\010\013\014\016-\037'
}

json_get_string() {
    local file="$1"
    local key="$2"
    [ -f "$file" ] || return 0
    if command -v python3 >/dev/null 2>&1; then
        python3 - "$file" "$key" <<'PY' 2>/dev/null || true
import json, sys
try:
    with open(sys.argv[1], 'r', encoding='utf-8') as f:
        data = json.load(f)
    val = data.get(sys.argv[2], '')
    if val is None:
        val = ''
    print(val, end='')
except Exception:
    pass
PY
        return 0
    fi
    sed -n 's/.*"'"$key"'"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$file" | head -n 1
}

validate_compose_file() {
    local file="$1"
    [ -s "$file" ] || return 1
    grep -qE '^[[:space:]]*services:' "$file" || return 1
    if [ -n "$COMPOSE_CMD" ] && [ -f "$INSTALL_DIR/.env" ]; then
        $COMPOSE_CMD --env-file "$INSTALL_DIR/.env" -f "$file" config -q >/dev/null 2>&1 || return 1
    fi
    return 0
}

wait_for_stack_health() {
    local max_attempts="${1:-60}"
    local attempt
    for attempt in $(seq 1 "$max_attempts"); do
        if curl -fsS --max-time 3 http://127.0.0.1:4000/api/health 2>/dev/null | grep -q '"status":"ok"' && \
           curl -fsS --max-time 3 -o /dev/null http://127.0.0.1:3000/login 2>/dev/null; then
            return 0
        fi
        sleep 2
    done
    return 1
}

rollback_compose_update() {
    local backup_compose="$1"
    local prev_tag="$2"
    local log_file="${3:-/dev/null}"
    echo "[updater] rolling back to previous configuration..." >>"$log_file" 2>&1 || true
    if [ -f "$backup_compose" ]; then
        cp -p "$backup_compose" "$INSTALL_DIR/docker-compose.yml"
    fi
    if [ -f "$INSTALL_DIR/.env" ]; then
        if [ -n "$prev_tag" ]; then
            set_env_var "$INSTALL_DIR/.env" DOCKER_IMAGE_TAG "$prev_tag"
        else
            set_env_var "$INSTALL_DIR/.env" DOCKER_IMAGE_TAG "latest"
        fi
    fi
    local rollback_tag="${prev_tag:-latest}"
    env DOCKER_IMAGE_TAG="$rollback_tag" $COMPOSE_CMD up -d --no-deps --force-recreate backend frontend >>"$log_file" 2>&1 || true
}

ensure_updater_state_dir() {
    mkdir -p "$UPDATER_STATE_DIR" 2>/dev/null || true
    chown 1001:1001 "$UPDATER_STATE_DIR" 2>/dev/null || true
    chmod 775 "$UPDATER_STATE_DIR" 2>/dev/null || true
}

write_updater_heartbeat() {
    ensure_updater_state_dir
    local now tmp
    now=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    tmp="$UPDATER_STATE_DIR/.worker.json.tmp.$$"
    cat > "$tmp" <<EOF
{
  "pid": $$,
  "hostname": "$(json_escape "$(hostname 2>/dev/null || echo unknown)")",
  "lastSeenAt": "$now",
  "updaterVersion": "1"
}
EOF
    mv -f "$tmp" "$UPDATER_STATE_DIR/worker.json"
    chmod 644 "$UPDATER_STATE_DIR/worker.json" 2>/dev/null || true
}

write_updater_status() {
    local status="$1"
    local step="$2"
    local progress="$3"
    local message="$4"
    local target_version="${5:-}"
    local from_version="${6:-}"
    local source_name="${7:-}"
    local requested_by="${8:-}"
    local started_at="${9:-}"
    local finished_at="${10:-}"
    local error_text="${11:-}"
    local log_tail="${12:-}"
    local requested_at="${13:-}"
    local request_id="${14:-}"
    local now tmp
    now=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    ensure_updater_state_dir
    tmp="$UPDATER_STATE_DIR/.status.json.tmp.$$"
    {
        printf '{\n'
        printf '  "status": "%s",\n' "$(json_escape "$status")"
        printf '  "step": "%s",\n' "$(json_escape "$step")"
        printf '  "progress": %s,\n' "${progress:-0}"
        printf '  "message": "%s",\n' "$(json_escape "$message")"
        printf '  "requestId": "%s",\n' "$(json_escape "$request_id")"
        printf '  "targetVersion": "%s",\n' "$(json_escape "$target_version")"
        printf '  "fromVersion": "%s",\n' "$(json_escape "$from_version")"
        printf '  "source": "%s",\n' "$(json_escape "$source_name")"
        printf '  "requestedBy": "%s",\n' "$(json_escape "$requested_by")"
        printf '  "requestedAt": "%s",\n' "$(json_escape "$requested_at")"
        printf '  "startedAt": "%s",\n' "$(json_escape "$started_at")"
        printf '  "finishedAt": "%s",\n' "$(json_escape "$finished_at")"
        printf '  "updatedAt": "%s",\n' "$now"
        printf '  "error": "%s",\n' "$(json_escape "$error_text")"
        printf '  "logTail": "%s"\n' "$(json_escape "$log_tail")"
        printf '}\n'
    } > "$tmp"
    mv -f "$tmp" "$UPDATER_STATE_DIR/status.json"
    chmod 644 "$UPDATER_STATE_DIR/status.json" 2>/dev/null || true
}

updater_read_request() {
    local file="$1"
    UPDATER_REQUEST_ID=$(json_get_string "$file" id)
    UPDATER_REQUEST_TARGET=$(json_get_string "$file" targetVersion)
    UPDATER_REQUEST_FROM=$(json_get_string "$file" fromVersion)
    UPDATER_REQUEST_SOURCE=$(json_get_string "$file" source)
    UPDATER_REQUEST_BY=$(json_get_string "$file" requestedBy)
    UPDATER_REQUEST_AT=$(json_get_string "$file" requestedAt)
    [ -n "$UPDATER_REQUEST_SOURCE" ] || UPDATER_REQUEST_SOURCE="manual"
}

validate_ptero_app_key() {
    local k="$1"
    [ -n "$k" ] && [[ ! "$k" =~ [[:space:]] ]] && [[ "$k" == ptla_* ]]
}

validate_ptero_client_key() {
    local k="$1"
    [ -z "$k" ] && return 0
    [[ ! "$k" =~ [[:space:]] ]] && [[ "$k" == ptlc_* ]]
}

ensure_update_env() {
    if [ ! -f ".env" ]; then
        echo -e "${RED}[ERROR] No .env file found. Please run a full installation first.${NC}"
        return 1
    fi

    chmod 600 .env
    if ! grep -q '^PTERO_CLIENT_API_KEY=' .env; then
        set_env_var .env PTERO_CLIENT_API_KEY ""
    fi
    if [ -z "$(get_env_var .env SETTINGS_ENCRYPTION_KEY)" ]; then
        set_env_var .env SETTINGS_ENCRYPTION_KEY "$(openssl rand -hex 32)"
    fi
    if [ -z "$(get_env_var .env REDIS_PASSWORD)" ]; then
        local new_redis_pass
        new_redis_pass=$(openssl rand -hex 24)
        set_env_var .env REDIS_PASSWORD "$new_redis_pass"
        local cur_redis_url
        cur_redis_url=$(get_env_var .env REDIS_URL)
        if [ -z "$cur_redis_url" ] || [ "$cur_redis_url" = "redis://redis:6379" ]; then
            set_env_var .env REDIS_URL "redis://:${new_redis_pass}@redis:6379"
        fi
    fi
    if [ -z "$(get_env_var .env INTERNAL_API_URL)" ]; then
        set_env_var .env INTERNAL_API_URL "http://backend:4000"
    fi
    if [ -z "$(get_env_var .env API_URL)" ]; then
        local cur_frontend_url
        cur_frontend_url=$(get_env_var .env FRONTEND_URL)
        if [ -n "$cur_frontend_url" ]; then
            set_env_var .env API_URL "$cur_frontend_url"
        fi
    fi
    return 0
}

fetch_latest_release_version() {
    curl -fsSL --max-time 20 \
        -H "User-Agent: PetroDash-Updater" \
        -H "Accept: application/vnd.github+json" \
        "https://api.github.com/repos/NightFury-Supreme/PetroDash/releases/latest" 2>/dev/null \
        | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"v\{0,1\}\([^"]*\)".*/\1/p' \
        | head -n 1
}

updater_status_running() {
    local step="$1"
    local progress="$2"
    local message="$3"
    write_updater_status "running" "$step" "$progress" "$message" \
        "$UPDATER_REQUEST_TARGET" "$UPDATER_REQUEST_FROM" "$UPDATER_REQUEST_SOURCE" "$UPDATER_REQUEST_BY" \
        "$UPDATER_RUN_STARTED_AT" "" "" "" "$UPDATER_REQUEST_AT" "$UPDATER_REQUEST_ID"
}

updater_fail() {
    local message="$1"
    local log_tail="${2:-}"
    local progress_value="${3:-0}"
    write_updater_status "failed" "failed" "$progress_value" "$message" \
        "$UPDATER_REQUEST_TARGET" "$UPDATER_REQUEST_FROM" "$UPDATER_REQUEST_SOURCE" "$UPDATER_REQUEST_BY" \
        "$UPDATER_RUN_STARTED_AT" "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" "$message" "$log_tail" \
        "$UPDATER_REQUEST_AT" "$UPDATER_REQUEST_ID"
}

process_pending_request() {
    local req_file="$UPDATER_STATE_DIR/processing.json"
    local log_file="$UPDATER_STATE_DIR/.update.log"
    local compose_tmp=""
    updater_read_request "$req_file"
    UPDATER_RUN_STARTED_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    : > "$log_file" 2>/dev/null || true

    if [ -z "$UPDATER_REQUEST_TARGET" ] || [[ ! "$UPDATER_REQUEST_TARGET" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]; then
        updater_fail "Invalid target version in update request." "" 0
        rm -f "$log_file"
        return 1
    fi
    if [ "$UPDATER_REQUEST_TARGET" = "$UPDATER_REQUEST_FROM" ]; then
        updater_fail "PteroDash is already running v${UPDATER_REQUEST_TARGET}." "" 0
        rm -f "$log_file"
        return 1
    fi
    if [ -z "$COMPOSE_CMD" ]; then
        updater_fail "Docker Compose is not available on this host." "" 0
        rm -f "$log_file"
        return 1
    fi
    if ! cd "$INSTALL_DIR"; then
        updater_fail "Installation directory is not available." "" 0
        rm -f "$log_file"
        return 1
    fi
    if [ ! -f ".env" ]; then
        updater_fail "No .env file found in the installation directory." "" 0
        rm -f "$log_file"
        return 1
    fi

    updater_status_running "validating" 10 "Validating release v${UPDATER_REQUEST_TARGET}..."
    local latest_version
    latest_version=$(fetch_latest_release_version)
    if [ -z "$latest_version" ]; then
        updater_fail "Could not verify the latest release with GitHub." "" 10
        rm -f "$log_file"
        return 1
    fi
    if [ "$latest_version" != "$UPDATER_REQUEST_TARGET" ]; then
        updater_fail "v${UPDATER_REQUEST_TARGET} is not the latest release (GitHub reports v${latest_version})." "" 10
        rm -f "$log_file"
        return 1
    fi

    updater_status_running "preparing" 20 "Preparing update environment..."
    if ! ensure_update_env; then
        updater_fail "Failed to prepare the environment file." "$(tail -n 20 "$log_file" 2>/dev/null || true)" 20
        rm -f "$log_file"
        return 1
    fi
    ensure_updater_state_dir

    local prev_tag compose_backup
    prev_tag=$(get_env_var .env DOCKER_IMAGE_TAG)
    compose_backup="$INSTALL_DIR/docker-compose.yml.bak"

    compose_tmp="$INSTALL_DIR/.docker-compose.yml.new.$$"
    if ! curl -fsSL --max-time 30 "${RAW_BASE}/docker-compose.yml" -o "$compose_tmp" 2>>"$log_file"; then
        rm -f "$compose_tmp"
        updater_fail "Failed to fetch the latest docker-compose.yml." "$(tail -n 20 "$log_file" 2>/dev/null || true)" 20
        rm -f "$log_file"
        return 1
    fi
    if ! validate_compose_file "$compose_tmp"; then
        rm -f "$compose_tmp"
        updater_fail "Downloaded docker-compose.yml failed validation." "$(tail -n 20 "$log_file" 2>/dev/null || true)" 20
        rm -f "$log_file"
        return 1
    fi
    if [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
        cp -p "$INSTALL_DIR/docker-compose.yml" "$compose_backup"
    fi
    mv -f "$compose_tmp" "$INSTALL_DIR/docker-compose.yml"

    if [ -n "$prev_tag" ] && [ "$prev_tag" != "latest" ]; then
        set_env_var .env DOCKER_IMAGE_TAG "$UPDATER_REQUEST_TARGET"
    fi

    updater_status_running "pulling" 40 "Pulling PteroDash v${UPDATER_REQUEST_TARGET} images..."
    if ! env DOCKER_IMAGE_TAG="$UPDATER_REQUEST_TARGET" $COMPOSE_CMD pull backend frontend >>"$log_file" 2>&1; then
        rollback_compose_update "$compose_backup" "$prev_tag" "$log_file"
        updater_fail "Failed to pull the new Docker images. Previous version restored." "$(tail -n 25 "$log_file" 2>/dev/null || true)" 40
        rm -f "$log_file"
        return 1
    fi

    updater_status_running "recreating" 65 "Recreating backend container..."
    if ! env DOCKER_IMAGE_TAG="$UPDATER_REQUEST_TARGET" $COMPOSE_CMD up -d --no-deps --force-recreate backend >>"$log_file" 2>&1; then
        rollback_compose_update "$compose_backup" "$prev_tag" "$log_file"
        updater_fail "Failed to recreate the backend container. Previous version restored." "$(tail -n 25 "$log_file" 2>/dev/null || true)" 65
        rm -f "$log_file"
        return 1
    fi

    updater_status_running "recreating" 75 "Recreating frontend container..."
    if ! env DOCKER_IMAGE_TAG="$UPDATER_REQUEST_TARGET" $COMPOSE_CMD up -d --no-deps --force-recreate frontend >>"$log_file" 2>&1; then
        rollback_compose_update "$compose_backup" "$prev_tag" "$log_file"
        updater_fail "Failed to recreate the frontend container. Previous version restored." "$(tail -n 25 "$log_file" 2>/dev/null || true)" 75
        rm -f "$log_file"
        return 1
    fi

    updater_status_running "verifying" 85 "Waiting for PteroDash to become healthy..."
    if ! wait_for_stack_health 60; then
        local health_log
        health_log=$($COMPOSE_CMD logs --tail=25 backend frontend 2>&1 | tail -n 25)
        rollback_compose_update "$compose_backup" "$prev_tag" "$log_file"
        updater_fail "Update failed health checks (backend/frontend). Previous version restored." "$health_log" 85
        rm -f "$log_file"
        return 1
    fi

    updater_status_running "finalizing" 95 "Finishing up..."
    local script_tmp
    script_tmp=$(mktemp "$INSTALL_DIR/.pterodash.sh.new.XXXXXX" 2>/dev/null || true)
    if [ -n "$script_tmp" ] && curl -fsSL --max-time 30 "${RAW_BASE}/pterodash.sh" -o "$script_tmp" 2>>"$log_file"; then
        if bash -n "$script_tmp" 2>>"$log_file"; then
            chmod +x "$script_tmp"
            mv -f "$script_tmp" "$INSTALL_DIR/pterodash.sh"
            ln -sf "$INSTALL_DIR/pterodash.sh" /usr/local/bin/pterodash 2>/dev/null || true
        else
            rm -f "$script_tmp"
        fi
    else
        rm -f "$script_tmp" 2>/dev/null || true
    fi
    docker image prune -f >/dev/null 2>&1 || true

    local finished_at
    finished_at=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    write_updater_status "completed" "done" 100 "Updated to v${UPDATER_REQUEST_TARGET}" \
        "$UPDATER_REQUEST_TARGET" "$UPDATER_REQUEST_FROM" "$UPDATER_REQUEST_SOURCE" "$UPDATER_REQUEST_BY" \
        "$UPDATER_RUN_STARTED_AT" "$finished_at" "" "" "$UPDATER_REQUEST_AT" "$UPDATER_REQUEST_ID"
    rm -f "$log_file"
    return 0
}

recover_stale_updater_request() {
    local processing="$UPDATER_STATE_DIR/processing.json"
    [ -f "$processing" ] || return 0
    updater_read_request "$processing"
    local current_status current_request
    current_status=$(json_get_string "$UPDATER_STATE_DIR/status.json" status)
    current_request=$(json_get_string "$UPDATER_STATE_DIR/status.json" requestId)
    if { [ "$current_status" = "completed" ] || [ "$current_status" = "failed" ]; } && \
       [ -n "$current_request" ] && [ "$current_request" = "$UPDATER_REQUEST_ID" ]; then
        rm -f "$processing" "$UPDATER_STATE_DIR/.update.log"
        return 0
    fi
    local now
    now=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    write_updater_status "failed" "failed" 0 "The previous update was interrupted before it finished. Please try again." \
        "$UPDATER_REQUEST_TARGET" "$UPDATER_REQUEST_FROM" "$UPDATER_REQUEST_SOURCE" "$UPDATER_REQUEST_BY" \
        "$UPDATER_REQUEST_AT" "$now" "The updater service restarted during an update." "" \
        "$UPDATER_REQUEST_AT" "$UPDATER_REQUEST_ID"
    rm -f "$processing" "$UPDATER_STATE_DIR/.update.log"
}

run_updater_daemon() {
    if ! cd "$INSTALL_DIR"; then
        echo -e "${RED}[ERROR] Installation directory not found: $INSTALL_DIR${NC}" >&2
        exit 1
    fi
    ensure_updater_state_dir
    if command -v flock >/dev/null 2>&1; then
        exec 9>"$UPDATER_STATE_DIR/.worker.lock"
        if ! flock -n 9; then
            echo "[pterodash-updater] another updater instance is already running" >&2
            exit 0
        fi
    fi
    recover_stale_updater_request
    echo "[pterodash-updater] Host updater started (state: $UPDATER_STATE_DIR)"
    while true; do
        write_updater_heartbeat || true
        if [ -f "$UPDATER_STATE_DIR/request.json" ]; then
            if mv "$UPDATER_STATE_DIR/request.json" "$UPDATER_STATE_DIR/processing.json" 2>/dev/null; then
                (
                    exec 9>&-
                    trap 'exit 0' TERM INT
                    while true; do
                        write_updater_heartbeat || true
                        sleep 5 &
                        wait $! 2>/dev/null || true
                    done
                ) &
                local heartbeat_pid=$!
                process_pending_request || true
                kill "$heartbeat_pid" 2>/dev/null || true
                wait "$heartbeat_pid" 2>/dev/null || true
                rm -f "$UPDATER_STATE_DIR/processing.json"
                write_updater_heartbeat || true
            fi
        fi
        sleep 5 9>&-
    done
}

ensure_updater_script() {
    local dest="$INSTALL_DIR/pterodash.sh"
    local tmp_dest
    mkdir -p "$INSTALL_DIR"
    if [ -n "$SELF_SCRIPT_PATH" ] && [ -f "$SELF_SCRIPT_PATH" ]; then
        local dest_real
        dest_real=$(realpath "$dest" 2>/dev/null || printf '%s' "$dest")
        if [ "$SELF_SCRIPT_PATH" != "$dest_real" ]; then
            cp -f "$SELF_SCRIPT_PATH" "$dest"
        fi
    elif [ ! -f "$dest" ] || ! grep -q -- '--updater-daemon' "$dest" 2>/dev/null; then
        tmp_dest=$(mktemp "$INSTALL_DIR/.pterodash.script.XXXXXX")
        if ! curl -fsSL --max-time 30 "${RAW_BASE}/pterodash.sh" -o "$tmp_dest"; then
            rm -f "$tmp_dest"
            echo -e "${RED}[ERROR] Failed to download the PteroDash management script.${NC}" >&2
            return 1
        fi
        mv "$tmp_dest" "$dest"
    fi
    chmod +x "$dest" 2>/dev/null || true
    ln -sf "$dest" /usr/local/bin/pterodash 2>/dev/null || true
    return 0
}

setup_updater_service() {
    if ! command -v systemctl >/dev/null 2>&1 || [ ! -d /run/systemd/system ]; then
        echo -e "${YELLOW}[WARN] systemd is not running on this host. The host updater service was not installed; updates can still be run with 'pterodash' -> [2].${NC}"
        return 1
    fi
    if ! ensure_updater_script; then
        return 1
    fi
    ensure_updater_state_dir
    local service_file="/etc/systemd/system/${UPDATER_SERVICE_NAME}.service"
    cat > "$service_file" <<EOF
[Unit]
Description=PteroDash Host Updater
After=network-online.target docker.service
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=${INSTALL_DIR}
ExecStart=/bin/bash "${INSTALL_DIR}/pterodash.sh" --updater-daemon
Restart=always
RestartSec=5
Environment=PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

[Install]
WantedBy=multi-user.target
EOF
    systemctl daemon-reload
    systemctl enable "$UPDATER_SERVICE_NAME.service" >/dev/null 2>&1 || true
    systemctl restart "$UPDATER_SERVICE_NAME.service" || true
    sleep 2
    if systemctl is-active --quiet "$UPDATER_SERVICE_NAME.service"; then
        echo -e "${GREEN}[OK] Host updater service is running.${NC}"
        return 0
    fi
    echo -e "${YELLOW}[WARN] Host updater service was installed but is not active. Check: systemctl status ${UPDATER_SERVICE_NAME}${NC}"
    return 1
}

prompt_missing_ptero_keys() {
    local cur_app cur_client next_app next_client
    cur_app=$(get_env_var .env PTERO_APP_API_KEY)
    cur_client=$(get_env_var .env PTERO_CLIENT_API_KEY)

    if ! validate_ptero_app_key "$cur_app"; then
        read -rp "Pterodactyl Application API Key (ptla_...) is missing or invalid. Enter it now: " next_app
        next_app="${next_app//[[:space:]]/}"
        while ! validate_ptero_app_key "$next_app"; do
            echo -e "${RED}[ERROR] Application API Key must be non-empty and start with ptla_.${NC}"
            read -rp "Enter your Pterodactyl Application API Key (ptla_...): " next_app
            next_app="${next_app//[[:space:]]/}"
        done
        set_env_var .env PTERO_APP_API_KEY "$next_app"
    fi

    if [ -z "$cur_client" ]; then
        read -rp "Root-Admin Client API Key (ptlc_...) is not set. Enter it now or press Enter to skip: " next_client
        next_client="${next_client//[[:space:]]/}"
        while ! validate_ptero_client_key "$next_client"; do
            echo -e "${RED}[ERROR] Client API Key must start with ptlc_ (not ptla_), or leave blank to skip.${NC}"
            read -rp "Enter your Root-Admin Client API Key (ptlc_..., Enter to skip): " next_client
            next_client="${next_client//[[:space:]]/}"
        done
        if [ -n "$next_client" ]; then
            set_env_var .env PTERO_CLIENT_API_KEY "$next_client"
        fi
    elif ! validate_ptero_client_key "$cur_client"; then
        read -rp "Existing PTERO_CLIENT_API_KEY is invalid. Enter a ptlc_... key or press Enter to clear: " next_client
        next_client="${next_client//[[:space:]]/}"
        while ! validate_ptero_client_key "$next_client"; do
            echo -e "${RED}[ERROR] Client API Key must start with ptlc_ (not ptla_), or leave blank to clear.${NC}"
            read -rp "Enter your Root-Admin Client API Key (ptlc_..., Enter to clear): " next_client
            next_client="${next_client//[[:space:]]/}"
        done
        set_env_var .env PTERO_CLIENT_API_KEY "$next_client"
    fi
    chmod 600 .env
}

sync_and_recreate_app() {
    local action_label="$1"
    local prev_tag compose_backup compose_tmp
    prev_tag=$(get_env_var .env DOCKER_IMAGE_TAG)
    compose_backup="$INSTALL_DIR/docker-compose.yml.bak"
    compose_tmp="$INSTALL_DIR/.docker-compose.yml.new.$$"

    echo -e "${YELLOW}[INFO] Fetching and validating latest docker-compose.yml...${NC}"
    if ! curl -fsSL --max-time 30 "${RAW_BASE}/docker-compose.yml" -o "$compose_tmp"; then
        rm -f "$compose_tmp"
        echo -e "${RED}[ERROR] Failed to download docker-compose.yml.${NC}"
        return 1
    fi
    if ! validate_compose_file "$compose_tmp"; then
        rm -f "$compose_tmp"
        echo -e "${RED}[ERROR] Downloaded docker-compose.yml failed validation.${NC}"
        return 1
    fi

    if [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
        cp -p "$INSTALL_DIR/docker-compose.yml" "$compose_backup"
        echo -e "${YELLOW}[INFO] Backed up existing docker-compose.yml to docker-compose.yml.bak${NC}"
    fi
    mv -f "$compose_tmp" "$INSTALL_DIR/docker-compose.yml"

    echo -e "${YELLOW}[INFO] Pulling latest backend and frontend images...${NC}"
    if ! $COMPOSE_CMD pull backend frontend; then
        rollback_compose_update "$compose_backup" "$prev_tag"
        echo -e "${RED}[ERROR] Failed to pull new images. Restored previous configuration.${NC}"
        return 1
    fi

    prompt_missing_ptero_keys

    echo -e "${YELLOW}[INFO] Recreating backend and frontend containers...${NC}"
    if ! $COMPOSE_CMD up -d --no-deps --force-recreate backend frontend; then
        rollback_compose_update "$compose_backup" "$prev_tag"
        echo -e "${RED}[ERROR] Failed to restart containers. Restored previous configuration.${NC}"
        return 1
    fi

    echo -e "${YELLOW}[INFO] Waiting for backend and frontend health checks...${NC}"
    if ! wait_for_stack_health 60; then
        rollback_compose_update "$compose_backup" "$prev_tag"
        echo -e "${RED}[ERROR] Health check failed after ${action_label}. Restored previous configuration.${NC}"
        return 1
    fi

    echo -e "${YELLOW}[INFO] Cleaning dangling Docker images...${NC}"
    docker image prune -f >/dev/null 2>&1 || true

    ensure_updater_script || true
    setup_updater_service || true
    return 0
}

repair_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Repairing PteroDash (Frontend, Backend & Updater)...${NC}\n"
    echo -e "${YELLOW}[INFO] Your MongoDB, Redis, .env secrets, and uploaded files are preserved.${NC}\n"

    if ! ensure_update_env; then
        return 1
    fi
    ensure_updater_state_dir

    if sync_and_recreate_app "repair"; then
        echo -e "\n${GREEN}[OK] PteroDash repaired successfully! Frontend, backend, and host updater are up to date.${NC}"
    else
        return 1
    fi
}

run_create_admin() {
    local email="$1"
    local username="$2"
    local password="$3"
    printf '%s\n%s\n%s\n' "$email" "$username" "$password" | \
        $COMPOSE_CMD exec -T backend sh -c '
            IFS= read -r ADMIN_EMAIL
            IFS= read -r ADMIN_USERNAME
            IFS= read -r ADMIN_PASSWORD
            export ADMIN_EMAIL ADMIN_USERNAME ADMIN_PASSWORD
            exec node src/utils/createAdmin.js
        '
}

fetch_remote_file() {
    local url="$1"
    local dest="$2"
    local tmp_dest
    mkdir -p "$(dirname "$dest")"
    tmp_dest=$(mktemp "$(dirname "$dest")/.fetch.XXXXXX")
    if ! curl -fsSL "$url" -o "$tmp_dest"; then
        rm -f "$tmp_dest"
        echo -e "${RED}[ERROR] Failed to download: $url${NC}"
        exit 1
    fi
    mv "$tmp_dest" "$dest"
}

ensure_installation_directory() {
    mkdir -p "$INSTALL_DIR"
    cd "$INSTALL_DIR"

    if [ ! -f "$INSTALL_DIR/docker-compose.yml" ]; then
        echo -e "${CYAN}[INFO] Fetching PteroDash docker-compose.yml...${NC}"
        fetch_remote_file "${RAW_BASE}/docker-compose.yml" "$INSTALL_DIR/docker-compose.yml"
    fi
    if [ ! -f "$INSTALL_DIR/docker/mongodb/init/01-init-db.js" ]; then
        echo -e "${CYAN}[INFO] Fetching PteroDash MongoDB init script...${NC}"
        fetch_remote_file "${RAW_BASE}/docker/mongodb/init/01-init-db.js" "$INSTALL_DIR/docker/mongodb/init/01-init-db.js"
    fi

    if [ ! -L "/usr/local/bin/pterodash" ] && [ -f "$0" ]; then
        ln -sf "$(realpath "$0")" /usr/local/bin/pterodash 2>/dev/null || true
    fi
}

write_nginx_config() {
    local domain="$1"
    local ssl_mode="$2"
    local cert_path="$3"
    local key_path="$4"
    local out_file="$5"

    if ! validate_domain "$domain"; then
        echo -e "${RED}[ERROR] Invalid domain or hostname: ${domain}${NC}" >&2
        return 1
    fi

    local hsts_header=""
    local forwarded_proto='$scheme'
    if [ "$ssl_mode" = "selfsigned" ]; then
        hsts_header='    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;'
        forwarded_proto="https"
    fi

    local common_headers
    common_headers=$(cat <<EOF
${hsts_header}
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), interest-cohort=()" always;
EOF
)

    local loc_headers
    loc_headers=$(printf '%s\n' "$common_headers" | sed 's/^/    /')

    {
        cat <<EOF
upstream pterodash_frontend {
    server 127.0.0.1:3000;
    keepalive 32;
}

upstream pterodash_backend {
    server 127.0.0.1:4000;
    keepalive 32;
}
EOF
        if [ "$ssl_mode" = "selfsigned" ]; then
            cat <<EOF

server {
    listen 80;
    server_name ${domain};
    server_tokens off;
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl;
    server_name ${domain};
    server_tokens off;

    ssl_certificate ${cert_path};
    ssl_certificate_key ${key_path};
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
EOF
        else
            cat <<EOF

server {
    listen 80;
    server_name ${domain};
    server_tokens off;
EOF
        fi

        cat <<EOF

    proxy_hide_header X-Powered-By;
${common_headers}

    client_max_body_size 10M;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml application/json application/javascript application/xml+rss application/atom+xml image/svg+xml;

    location ~* ^/api/.*/stream\$ {
        proxy_pass http://pterodash_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};

        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    location /cdn/ {
        proxy_pass http://pterodash_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};

        proxy_connect_timeout 10s;
        proxy_send_timeout 30s;
        proxy_read_timeout 30s;

        expires 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header Cross-Origin-Resource-Policy "cross-origin" always;
${loc_headers}
    }

    location /api/ {
        proxy_pass http://pterodash_backend;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    location /_next/static/ {
        proxy_pass http://pterodash_frontend/_next/static/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;

        expires 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
${loc_headers}
    }

    location / {
        proxy_pass http://pterodash_frontend;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
EOF
    } > "$out_file"
}

if [ "${1:-}" = "--render-nginx" ]; then
    if [ "$#" -ne 6 ]; then
        echo "Usage: $0 --render-nginx <domain> <ssl_mode> <cert_path> <key_path> <out_file>" >&2
        exit 1
    fi
    write_nginx_config "$2" "$3" "$4" "$5" "$6"
    exit 0
fi

cd "$INSTALL_DIR" 2>/dev/null || true

print_banner() {
    clear 2>/dev/null || true
    echo -e "${CYAN}${BOLD}"
    cat << "EOF"
==================================================================
   ____  _                  ____            _     
  |  _ \| |_ ___ _ __ ___  |  _ \  __ _ ___| |__  
  | |_) | __/ _ \ '__/ _ \ | | | |/ _` / __| '_ \ 
  |  __/| ||  __/ | | (_) || |_| | (_| \__ \ | | |
  |_|    \__\___|_|  \___/ |____/ \__,_|___/_| |_|
==================================================================
EOF
    echo -e "            ${GREEN}PteroDash Installation & Management Suite${CYAN}"
    echo -e "==================================================================${NC}\n"
}

read_masked_password() {
    local prompt="$1"
    local password=""
    local char=""
    while [ -z "$password" ]; do
        password=""
        printf "%b" "$prompt"
        while IFS= read -r -s -n 1 char; do
            if [[ -z "$char" || "$char" == $'\n' || "$char" == $'\r' ]]; then
                break
            elif [[ "$char" == $'\177' || "$char" == $'\b' ]]; then
                if [ ${#password} -gt 0 ]; then
                    password="${password%?}"
                    printf "\b \b"
                fi
            else
                password+="$char"
                printf "*"
            fi
        done
        echo ""
        if [ -z "$password" ]; then
            echo -e "${RED}[ERROR] Password cannot be empty. Please enter a password.${NC}"
        fi
    done
    ADMIN_PASSWORD="$password"
}

check_root() {
    if [ "$(id -u)" -ne 0 ]; then
        echo -e "${RED}[ERROR] This script must be run as root (use sudo).${NC}"
        exit 1
    fi
}

install_docker_if_missing() {
    if ! command -v docker &>/dev/null; then
        echo -e "${YELLOW}[INFO] Installing Docker...${NC}"
        apt-get update && apt-get install -y docker.io 2>/dev/null || {
            curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh
            rm -f /tmp/get-docker.sh
        }
        systemctl enable --now docker
    fi

    if ! docker compose version &>/dev/null && ! command -v docker-compose &>/dev/null; then
        echo -e "${YELLOW}[INFO] Installing Docker Compose plugin...${NC}"
        apt-get update && apt-get install -y docker-compose-plugin 2>/dev/null || true
    fi

    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD="docker compose"
    elif command -v docker-compose >/dev/null 2>&1; then
        COMPOSE_CMD="docker-compose"
    else
        echo -e "${RED}[ERROR] Docker Compose installation failed.${NC}"
        exit 1
    fi
    echo -e "${GREEN}[OK] Docker & Docker Compose ready.${NC}"
}

reload_nginx() {
    nginx -t 2>/dev/null || { echo -e "${RED}[ERROR] Nginx syntax test failed.${NC}"; return 1; }
    systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || nginx -s reload 2>/dev/null || systemctl restart nginx 2>/dev/null || service nginx restart 2>/dev/null || return 1
}

setup_nginx_and_ssl() {
    local DOMAIN="$1"
    local SSL_MODE="$2"
    local SSL_EMAIL="$3"

    if ! validate_domain "$DOMAIN"; then
        echo -e "${RED}[ERROR] Invalid domain or hostname.${NC}"
        return 1
    fi

    echo -e "\n${CYAN}--- Configuring Host Nginx for ${DOMAIN} ---${NC}"
    if ! command -v nginx &>/dev/null; then
        echo -e "${YELLOW}[INFO] Installing Nginx on host...${NC}"
        apt-get update && apt-get install -y nginx
    fi

    systemctl start nginx 2>/dev/null || service nginx start 2>/dev/null || true
    mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled

    if [ "$SSL_MODE" = "selfsigned" ]; then
        echo -e "${YELLOW}[INFO] Generating self-signed SSL certificate for ${DOMAIN}...${NC}"
        mkdir -p /etc/ssl/pterodash
        openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
            -keyout /etc/ssl/pterodash/selfsigned.key \
            -out /etc/ssl/pterodash/selfsigned.crt \
            -subj "/CN=${DOMAIN}" >/dev/null 2>&1
        chmod 600 /etc/ssl/pterodash/selfsigned.key

        write_nginx_config "$DOMAIN" "selfsigned" /etc/ssl/pterodash/selfsigned.crt /etc/ssl/pterodash/selfsigned.key /etc/nginx/sites-available/pterodash.conf
        ln -sf /etc/nginx/sites-available/pterodash.conf /etc/nginx/sites-enabled/
        rm -f /etc/nginx/sites-enabled/default
        reload_nginx
        echo -e "${GREEN}[OK] Self-signed SSL configured on port 443 with HTTP redirect.${NC}"
    else
        write_nginx_config "$DOMAIN" "http" "" "" /etc/nginx/sites-available/pterodash.conf
        ln -sf /etc/nginx/sites-available/pterodash.conf /etc/nginx/sites-enabled/
        rm -f /etc/nginx/sites-enabled/default
        reload_nginx
        echo -e "${GREEN}[OK] Nginx reverse proxy enabled.${NC}"

        if [ "$SSL_MODE" = "letsencrypt" ]; then
            echo -e "${YELLOW}[INFO] Configuring SSL with Let's Encrypt (Certbot)...${NC}"
            apt-get install -y certbot python3-certbot-nginx 2>/dev/null || true
            certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$SSL_EMAIL" --redirect || {
                echo -e "${YELLOW}[WARN] Certbot setup encountered an issue (is your domain pointing to this IP?).${NC}"
                echo -e "${YELLOW}[INFO] You can re-run Certbot manually with: sudo certbot --nginx -d ${DOMAIN}${NC}"
            }
            reload_nginx
        fi
    fi
}

install_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${BOLD}${CYAN}>>> Step 1/6: Prerequisites & Environment Setup${NC}\n"
    install_docker_if_missing

    echo -e "\n${BOLD}${CYAN}>>> Step 2/6: Domain & Pterodactyl Configuration${NC}\n"
    read -rp "Enter your Dashboard Domain (e.g., dashboard.yourdomain.com): " DOMAIN
    DOMAIN=$(normalize_domain "$DOMAIN")
    if [ -z "$DOMAIN" ] || ! validate_domain "$DOMAIN"; then
        echo -e "${RED}[ERROR] Please enter a valid domain name or IPv4 address.${NC}"
        return 1
    fi

    read -rp "Enter your Pterodactyl Panel URL (e.g., https://panel.yourdomain.com): " PTERO_URL
    PTERO_URL="${PTERO_URL//[[:space:]]/}"
    PTERO_URL="${PTERO_URL%/}"
    if [[ ! "$PTERO_URL" =~ ^https?:// ]]; then
        if [[ "$PTERO_URL" =~ ^(localhost|127\.0\.0\.1) ]]; then
            PTERO_URL="http://${PTERO_URL}"
        else
            PTERO_URL="https://${PTERO_URL}"
        fi
    fi

    read -rp "Enter your Pterodactyl Application API Key (ptla_...): " PTERO_KEY
    PTERO_KEY="${PTERO_KEY//[[:space:]]/}"
    while ! validate_ptero_app_key "$PTERO_KEY"; do
        echo -e "${RED}[ERROR] Application API Key must be non-empty and start with ptla_.${NC}"
        read -rp "Enter your Pterodactyl Application API Key (ptla_...): " PTERO_KEY
        PTERO_KEY="${PTERO_KEY//[[:space:]]/}"
    done

    read -rp "Enter your Root-Admin Client API Key (ptlc_..., optional for live console/files - Enter to skip): " PTERO_CLIENT_KEY
    PTERO_CLIENT_KEY="${PTERO_CLIENT_KEY//[[:space:]]/}"
    while ! validate_ptero_client_key "$PTERO_CLIENT_KEY"; do
        echo -e "${RED}[ERROR] Client API Key must start with ptlc_ (not ptla_), or leave blank to skip.${NC}"
        read -rp "Enter your Root-Admin Client API Key (ptlc_..., Enter to skip): " PTERO_CLIENT_KEY
        PTERO_CLIENT_KEY="${PTERO_CLIENT_KEY//[[:space:]]/}"
    done

    echo -e "\n${BOLD}${CYAN}>>> Step 3/6: Initial Administrator Account${NC}\n"
    read -rp "Admin Email (e.g., admin@${DOMAIN}): " ADMIN_EMAIL
    ADMIN_EMAIL="${ADMIN_EMAIL//[[:space:]]/}"
    read -rp "Admin Username (e.g., admin): " ADMIN_USERNAME
    ADMIN_USERNAME="${ADMIN_USERNAME//[[:space:]]/}"
    read_masked_password "Admin Password: "

    echo -e "\n${BOLD}${CYAN}>>> Step 4/6: SSL Certificate Setup${NC}\n"
    echo -e "Choose an SSL option:"
    echo -e "  [1] Let's Encrypt SSL (Free, auto-renewing - requires public domain pointing to server)"
    echo -e "  [2] Self-Signed SSL (Instant HTTPS - ideal for local testing, WSL, or IP access)"
    echo -e "  [3] None / HTTP only (Port 80 - ideal for localhost or behind an external proxy)"
    read -rp "Select option [1-3] (Default 1): " SSL_OPT
    SSL_OPT=${SSL_OPT:-1}

    SSL_MODE="none"
    PROTOCOL="http"
    SSL_EMAIL=""

    case "$SSL_OPT" in
        1)
            SSL_MODE="letsencrypt"
            PROTOCOL="https"
            read -rp "Enter Email for Let's Encrypt renewal notices: " SSL_EMAIL
            SSL_EMAIL=${SSL_EMAIL:-$ADMIN_EMAIL}
            ;;
        2)
            SSL_MODE="selfsigned"
            PROTOCOL="https"
            ;;
        *)
            SSL_MODE="none"
            PROTOCOL="http"
            ;;
    esac

    echo -e "\n${BOLD}${CYAN}>>> Step 5/6: Writing Environment & Launching Containers${NC}\n"
    MONGO_PASS=$(openssl rand -hex 24)
    REDIS_PASS=$(openssl rand -hex 24)
    JWT_SECRET=$(openssl rand -hex 32)
    SETTINGS_ENCRYPTION_KEY=$(openssl rand -hex 32)

    (
        umask 077
        cat > .env << ENVEOF
MONGO_INITDB_ROOT_USERNAME=admin
MONGO_INITDB_ROOT_PASSWORD=${MONGO_PASS}
MONGO_INITDB_DATABASE=pterodash
MONGODB_URI=mongodb://admin:${MONGO_PASS}@mongodb:27017/pterodash?authSource=admin&replicaSet=rs0
JWT_SECRET=${JWT_SECRET}
SETTINGS_ENCRYPTION_KEY=${SETTINGS_ENCRYPTION_KEY}
PTERO_BASE_URL=${PTERO_URL}
PTERO_APP_API_KEY=${PTERO_KEY}
PTERO_CLIENT_API_KEY=${PTERO_CLIENT_KEY}
FRONTEND_URL=${PROTOCOL}://${DOMAIN}
API_URL=${PROTOCOL}://${DOMAIN}
INTERNAL_API_URL=http://backend:4000
NEXT_PUBLIC_API_BASE=
NODE_ENV=production
PORT=4000
REDIS_PASSWORD=${REDIS_PASS}
REDIS_URL=redis://:${REDIS_PASS}@redis:6379
ENVEOF
    )
    chmod 600 .env
    ensure_updater_state_dir

    echo -e "${GREEN}[OK] .env configuration generated (mode 600).${NC}"
    docker rm -f pterodash-backend pterodash-frontend pterodash-nginx 2>/dev/null || true
    $COMPOSE_CMD pull
    $COMPOSE_CMD up -d --force-recreate

    echo -e "${YELLOW}[INFO] Waiting for backend service to become ready...${NC}"
    local backend_ready=0
    for _ in {1..30}; do
        if curl -fsS http://127.0.0.1:4000/api/health 2>/dev/null | grep -q "ok"; then
            echo -e "${GREEN}[OK] Backend and database are ready.${NC}"
            backend_ready=1
            break
        fi
        sleep 2
    done
    if [ "$backend_ready" -ne 1 ]; then
        echo -e "${RED}[ERROR] Backend did not report healthy in time. Check logs with '$COMPOSE_CMD logs backend'.${NC}"
        return 1
    fi

    echo -e "\n${BOLD}${CYAN}>>> Step 6/6: Creating Administrator Account${NC}\n"
    if ! run_create_admin "$ADMIN_EMAIL" "$ADMIN_USERNAME" "$ADMIN_PASSWORD"; then
        echo -e "${YELLOW}[WARN] Admin user creation script will retry...${NC}"
        sleep 3
        run_create_admin "$ADMIN_EMAIL" "$ADMIN_USERNAME" "$ADMIN_PASSWORD"
    fi

    setup_nginx_and_ssl "$DOMAIN" "$SSL_MODE" "$SSL_EMAIL"

    if command -v ufw &>/dev/null && ufw status | grep -q "active"; then
        ufw allow 80/tcp >/dev/null 2>&1 || true
        ufw allow 443/tcp >/dev/null 2>&1 || true
    fi

    setup_updater_service || true

    echo -e "\n=================================================================="
    echo -e "${GREEN}${BOLD}PteroDash Successfully Installed!${NC}"
    echo -e "=================================================================="
    echo -e "  Dashboard URL : ${CYAN}${PROTOCOL}://${DOMAIN}${NC}"
    echo -e "  Admin Username: ${BOLD}${ADMIN_USERNAME}${NC}"
    echo -e "  Admin Email   : ${BOLD}${ADMIN_EMAIL}${NC}"
    echo -e "  Admin Password: (hidden - use the password you entered)"
    echo -e "=================================================================="
    echo -e "  Tip: You can manage PteroDash anytime simply by running:"
    echo -e "       ${CYAN}${BOLD}pterodash${NC}"
    echo -e "==================================================================\n"
}

update_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Updating PteroDash to Latest Release...${NC}\n"

    if ! ensure_update_env; then
        return 1
    fi
    ensure_updater_state_dir

    if sync_and_recreate_app "update"; then
        echo -e "\n${GREEN}[OK] PteroDash updated successfully!${NC}"
    else
        return 1
    fi
}

manage_admin() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Create or Promote Administrator Account${NC}\n"
    read -rp "Admin Email (e.g., admin@example.com): " ADMIN_EMAIL
    read -rp "Admin Username (e.g., admin): " ADMIN_USERNAME
    if [ -z "$ADMIN_EMAIL" ] && [ -z "$ADMIN_USERNAME" ]; then
        echo -e "${RED}[ERROR] Email or Username is required.${NC}"
        return 1
    fi
    read_masked_password "Admin Password: "

    echo -e "${YELLOW}[INFO] Provisioning administrator in database...${NC}"
    run_create_admin "$ADMIN_EMAIL" "$ADMIN_USERNAME" "$ADMIN_PASSWORD"

    echo -e "${GREEN}[OK] Administrator account updated successfully.${NC}"
}

reconfigure_nginx() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Reconfigure Nginx & SSL${NC}\n"
    read -rp "Enter Domain Name (e.g., dashboard.yourdomain.com): " DOMAIN
    DOMAIN=$(normalize_domain "$DOMAIN")
    if [ -z "$DOMAIN" ] || ! validate_domain "$DOMAIN"; then
        echo -e "${RED}[ERROR] Please enter a valid domain name or IPv4 address.${NC}"
        return 1
    fi

    echo -e "Choose an SSL option:"
    echo -e "  [1] Let's Encrypt SSL (Requires domain pointed to server)"
    echo -e "  [2] Self-Signed SSL (Local testing / WSL / IP)"
    echo -e "  [3] None / HTTP only"
    read -rp "Select option [1-3] (Default 1): " SSL_OPT
    SSL_OPT=${SSL_OPT:-1}

    SSL_MODE="none"
    PROTOCOL="http"
    SSL_EMAIL=""
    case "$SSL_OPT" in
        1)
            SSL_MODE="letsencrypt"
            PROTOCOL="https"
            read -rp "Enter Email for Let's Encrypt: " SSL_EMAIL
            ;;
        2)
            SSL_MODE="selfsigned"
            PROTOCOL="https"
            ;;
        *)
            SSL_MODE="none"
            PROTOCOL="http"
            ;;
    esac

    setup_nginx_and_ssl "$DOMAIN" "$SSL_MODE" "$SSL_EMAIL"

    read -rp "Do you want to update .env with this domain and restart containers? (y/n) [y]: " RESTART
    RESTART=${RESTART:-y}
    if [[ "$RESTART" =~ ^[Yy]$ ]] && [ -f ".env" ]; then
        set_env_var .env FRONTEND_URL "${PROTOCOL}://${DOMAIN}"
        set_env_var .env API_URL "${PROTOCOL}://${DOMAIN}"
        set_env_var .env NEXT_PUBLIC_API_BASE ""
        chmod 600 .env
        echo -e "${YELLOW}[INFO] Restarting containers with updated domain (${PROTOCOL}://${DOMAIN})...${NC}"
        $COMPOSE_CMD up -d --force-recreate
        echo -e "${GREEN}[OK] Containers updated successfully.${NC}"
    fi
}

manage_services() {
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}Service Management${NC}"
    echo -e "  [1] Start all services"
    echo -e "  [2] Stop all services"
    echo -e "  [3] Restart all services"
    echo -e "  [4] View live logs"
    echo -e "  [5] Check status & health"
    echo -e "  [0] Back to main menu"
    echo ""
    read -rp "Select an option [0-5]: " SVC_OPT
    case "$SVC_OPT" in
        1) $COMPOSE_CMD up -d ;;
        2) $COMPOSE_CMD stop ;;
        3) $COMPOSE_CMD restart ;;
        4) $COMPOSE_CMD logs -f ;;
        5)
            $COMPOSE_CMD ps
            echo -e "\n${YELLOW}Host Updater Service:${NC}"
            if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet "${UPDATER_SERVICE_NAME}.service"; then
                echo -e "${GREEN}active${NC}"
            else
                echo -e "${YELLOW}inactive${NC} (run option [7] Repair PteroDash)"
            fi
            echo -e "\n${YELLOW}Testing Backend Health Check:${NC}"
            curl -fsS http://127.0.0.1:4000/api/health || echo -e "${RED}Failed to reach backend${NC}"
            echo ""
            ;;
        *) return 0 ;;
    esac
}

uninstall_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${RED}${BOLD}WARNING: This will completely uninstall PteroDash!${NC}\n"
    read -rp "Are you sure you want to proceed? Type 'yes' to confirm: " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        echo -e "${GREEN}[INFO] Uninstall canceled.${NC}"
        return 0
    fi

    echo -e "${YELLOW}[INFO] Stopping host updater service...${NC}"
    if command -v systemctl >/dev/null 2>&1; then
        systemctl disable --now "${UPDATER_SERVICE_NAME}.service" >/dev/null 2>&1 || true
    fi
    rm -f "/etc/systemd/system/${UPDATER_SERVICE_NAME}.service"
    if command -v systemctl >/dev/null 2>&1; then
        systemctl daemon-reload >/dev/null 2>&1 || true
    fi
    rm -rf "$UPDATER_STATE_DIR"

    read -rp "Do you want to permanently delete database volumes (MongoDB & Redis data)? (y/n) [n]: " DEL_DATA
    if [[ "$DEL_DATA" =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}[INFO] Stopping containers and removing volumes...${NC}"
        $COMPOSE_CMD down -v --rmi all 2>/dev/null || true
    else
        echo -e "${YELLOW}[INFO] Stopping containers...${NC}"
        $COMPOSE_CMD down 2>/dev/null || true
    fi

    read -rp "Do you want to remove Nginx configuration for PteroDash? (y/n) [y]: " DEL_NGINX
    DEL_NGINX=${DEL_NGINX:-y}
    if [[ "$DEL_NGINX" =~ ^[Yy]$ ]]; then
        rm -f /etc/nginx/sites-available/pterodash.conf
        rm -f /etc/nginx/sites-enabled/pterodash.conf
        systemctl reload nginx 2>/dev/null || true
        echo -e "${GREEN}[OK] Nginx configuration removed.${NC}"
    fi

    rm -f /usr/local/bin/pterodash
    echo -e "\n${GREEN}[OK] PteroDash uninstalled.${NC}"
}

if [ "${1:-}" = "--updater-daemon" ]; then
    run_updater_daemon
    exit 0
fi

ensure_installation_directory

while true; do
    print_banner
    echo -e "${BOLD}Select an action:${NC}"
    echo -e "  ${CYAN}[1]${NC} Install PteroDash (Full stack: Docker, Nginx, SSL, .env, Auto-Admin)"
    echo -e "  ${CYAN}[2]${NC} Update PteroDash (Pull latest images & restart containers)"
    echo -e "  ${CYAN}[3]${NC} Create or Reset Admin Account"
    echo -e "  ${CYAN}[4]${NC} Configure / Reconfigure Nginx & SSL"
    echo -e "  ${CYAN}[5]${NC} Service Management (Start, Stop, Restart, Status, Logs)"
    echo -e "  ${CYAN}[6]${NC} Uninstall PteroDash"
    echo -e "  ${CYAN}[7]${NC} Repair PteroDash (Reinstall frontend, backend & updater)"
    echo -e "  ${CYAN}[0]${NC} Exit"
    echo ""
    read -rp "Enter choice [0-7]: " CHOICE

    case "$CHOICE" in
        1) install_pterodash; read -rp "Press Enter to return to menu..." ;;
        2) update_pterodash; read -rp "Press Enter to return to menu..." ;;
        3) manage_admin; read -rp "Press Enter to return to menu..." ;;
        4) reconfigure_nginx; read -rp "Press Enter to return to menu..." ;;
        5) manage_services; read -rp "Press Enter to return to menu..." ;;
        6) uninstall_pterodash; read -rp "Press Enter to return to menu..." ;;
        7) repair_pterodash; read -rp "Press Enter to return to menu..." ;;
        0) echo -e "\nGoodbye!"; exit 0 ;;
        *) echo -e "${RED}Invalid option.${NC}"; sleep 1 ;;
    esac
done
