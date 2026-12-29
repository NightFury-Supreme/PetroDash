#!/usr/bin/env bash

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

refresh_installed_cli_scripts() {
    local log_file="$1"
    if ! install_script_file "${RAW_BASE}/pterodash.sh" "$INSTALL_DIR/pterodash.sh" ""; then
        echo "[updater] failed to refresh pterodash.sh" >>"$log_file" 2>&1 || true
    fi
    local mod
    for mod in "${PETRODASH_MODULES[@]}"; do
        if ! install_script_file "${RAW_BASE}/scripts/${mod}.sh" "$INSTALL_DIR/scripts/${mod}.sh" ""; then
            echo "[updater] failed to refresh scripts/${mod}.sh" >>"$log_file" 2>&1 || true
        fi
    done
    ln -sf "$INSTALL_DIR/pterodash.sh" /usr/local/bin/pterodash 2>/dev/null || true
}

process_pending_request() {
    local req_file="$UPDATER_STATE_DIR/processing.json"
    local log_file="$UPDATER_STATE_DIR/.update.log"
    local compose_tmp=""
    updater_read_request "$req_file"
    UPDATER_RUN_STARTED_AT=$(date -u +"%Y-%m-%dT%H:%M:%SZ")
    : > "$log_file" 2>/dev/null || true

    if [ -z "$UPDATER_REQUEST_TARGET" ] || ! is_valid_semver "$UPDATER_REQUEST_TARGET"; then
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

    local prev_tag compose_backup release_raw_base
    prev_tag=$(get_env_var .env DOCKER_IMAGE_TAG)
    compose_backup="$INSTALL_DIR/docker-compose.yml.bak"
    release_raw_base="${REPO_RAW_BASE}/v${UPDATER_REQUEST_TARGET}"
    compose_tmp="$INSTALL_DIR/.docker-compose.yml.new.$$"
    if ! curl -fsSL --max-time 30 "${release_raw_base}/docker-compose.yml" -o "$compose_tmp" 2>>"$log_file"; then
        if ! curl -fsSL --max-time 30 "${RAW_BASE}/docker-compose.yml" -o "$compose_tmp" 2>>"$log_file"; then
            rm -f "$compose_tmp"
            updater_fail "Failed to fetch docker-compose.yml." "$(tail -n 20 "$log_file" 2>/dev/null || true)" 20
            rm -f "$log_file"
            return 1
        fi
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
    refresh_installed_cli_scripts "$log_file"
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
