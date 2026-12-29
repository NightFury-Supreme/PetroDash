#!/usr/bin/env bash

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

install_script_file() {
    local src_url="$1"
    local dest="$2"
    local local_fallback="${3:-}"
    local tmp_file
    mkdir -p "$(dirname "$dest")"
    if [ -n "$local_fallback" ] && [ -f "$local_fallback" ]; then
        local src_real dest_real
        src_real=$(realpath "$local_fallback" 2>/dev/null || printf '%s' "$local_fallback")
        dest_real=$(realpath "$dest" 2>/dev/null || printf '%s' "$dest")
        if [ "$src_real" != "$dest_real" ] && bash -n "$local_fallback" 2>/dev/null; then
            cp -f "$local_fallback" "$dest"
            chmod +x "$dest" 2>/dev/null || true
            return 0
        fi
        if [ "$src_real" = "$dest_real" ]; then
            chmod +x "$dest" 2>/dev/null || true
            return 0
        fi
    fi
    tmp_file=$(mktemp "$(dirname "$dest")/.script.XXXXXX" 2>/dev/null || true)
    if [ -n "$tmp_file" ] && curl -fsSL --max-time 30 "$src_url" -o "$tmp_file" 2>/dev/null && [ -s "$tmp_file" ] && bash -n "$tmp_file" 2>/dev/null; then
        chmod +x "$tmp_file"
        mv -f "$tmp_file" "$dest"
        return 0
    fi
    rm -f "$tmp_file" 2>/dev/null || true
    return 1
}

ensure_updater_script() {
    local dest="$INSTALL_DIR/pterodash.sh"
    mkdir -p "$INSTALL_DIR/scripts"
    if ! install_script_file "${RAW_BASE}/pterodash.sh" "$dest" "${PETRODASH_SELF_PATH:-}"; then
        echo -e "${RED}[ERROR] Failed to install the PteroDash launcher script.${NC}" >&2
        return 1
    fi
    local mod local_mod
    for mod in "${PETRODASH_MODULES[@]}"; do
        local_mod=""
        if [ -n "${PETRODASH_MODULE_DIR:-}" ] && [ -f "${PETRODASH_MODULE_DIR}/${mod}.sh" ]; then
            local_mod="${PETRODASH_MODULE_DIR}/${mod}.sh"
        elif [ -n "${PETRODASH_SCRIPT_DIR:-}" ] && [ -f "${PETRODASH_SCRIPT_DIR}/scripts/${mod}.sh" ]; then
            local_mod="${PETRODASH_SCRIPT_DIR}/scripts/${mod}.sh"
        fi
        if ! install_script_file "${RAW_BASE}/scripts/${mod}.sh" "$INSTALL_DIR/scripts/${mod}.sh" "$local_mod"; then
            echo -e "${RED}[ERROR] Failed to install scripts/${mod}.sh.${NC}" >&2
            return 1
        fi
    done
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

sync_and_recreate_app() {
    local action_label="$1"
    local target_tag="${2:-}"
    local release_raw_base="${3:-$RAW_BASE}"
    local prev_tag compose_backup compose_tmp env_example_tmp compose_updated
    prev_tag=$(get_env_var .env DOCKER_IMAGE_TAG)
    compose_backup="$INSTALL_DIR/docker-compose.yml.bak"
    compose_tmp="$INSTALL_DIR/.docker-compose.yml.new.$$"
    env_example_tmp="$INSTALL_DIR/.env.example.new.$$"
    compose_updated=0

    echo -e "${YELLOW}[INFO] Fetching and validating docker-compose.yml (${release_raw_base##*/})...${NC}"
    if curl -fsSL --max-time 30 "${release_raw_base}/docker-compose.yml" -o "$compose_tmp" 2>/dev/null && validate_compose_file "$compose_tmp"; then
        compose_updated=1
    elif [ "$action_label" != "repair" ] && [ "$release_raw_base" != "$RAW_BASE" ] \
        && curl -fsSL --max-time 30 "${RAW_BASE}/docker-compose.yml" -o "$compose_tmp" 2>/dev/null \
        && validate_compose_file "$compose_tmp"; then
        compose_updated=1
    else
        rm -f "$compose_tmp"
        if [ "$action_label" = "repair" ] && [ -f "$INSTALL_DIR/docker-compose.yml" ] && validate_compose_file "$INSTALL_DIR/docker-compose.yml"; then
            echo -e "${YELLOW}[WARN] Could not fetch docker-compose.yml for v${target_tag}; keeping existing validated docker-compose.yml.${NC}"
        else
            echo -e "${RED}[ERROR] Failed to download or validate docker-compose.yml.${NC}"
            return 1
        fi
    fi

    if [ "$compose_updated" -eq 1 ]; then
        if [ -f "$INSTALL_DIR/docker-compose.yml" ]; then
            cp -p "$INSTALL_DIR/docker-compose.yml" "$compose_backup"
            echo -e "${YELLOW}[INFO] Backed up existing docker-compose.yml to docker-compose.yml.bak${NC}"
        fi
        mv -f "$compose_tmp" "$INSTALL_DIR/docker-compose.yml"
    fi

    if ! curl -fsSL --max-time 30 "${release_raw_base}/.env.example" -o "$env_example_tmp" 2>/dev/null; then
        if [ "$action_label" != "repair" ] && [ "$release_raw_base" != "$RAW_BASE" ]; then
            curl -fsSL --max-time 30 "${RAW_BASE}/.env.example" -o "$env_example_tmp" 2>/dev/null || rm -f "$env_example_tmp"
        else
            rm -f "$env_example_tmp"
        fi
    fi

    local effective_tag="${target_tag:-${prev_tag:-latest}}"
    if [ "$action_label" = "repair" ]; then
        echo -e "${YELLOW}[INFO] Pulling backend and frontend images for installed version v${effective_tag}...${NC}"
    else
        echo -e "${YELLOW}[INFO] Pulling backend and frontend images (${effective_tag})...${NC}"
    fi
    if ! env DOCKER_IMAGE_TAG="$effective_tag" $COMPOSE_CMD pull backend frontend; then
        rm -f "$env_example_tmp"
        rollback_compose_update "$compose_backup" "$prev_tag"
        echo -e "${RED}[ERROR] Failed to pull images for ${effective_tag}. Restored previous configuration.${NC}"
        return 1
    fi

    prompt_missing_ptero_keys
    if ! prompt_missing_env_vars "$env_example_tmp" "$INSTALL_DIR/docker-compose.yml"; then
        rm -f "$env_example_tmp"
        rollback_compose_update "$compose_backup" "$prev_tag"
        echo -e "${RED}[ERROR] Missing required environment variables. Restored previous configuration.${NC}"
        return 1
    fi
    rm -f "$env_example_tmp"

    if [ -n "$target_tag" ] && [ "$target_tag" != "latest" ]; then
        set_env_var .env DOCKER_IMAGE_TAG "$target_tag"
    elif [ "$action_label" = "update" ] && [ -n "$prev_tag" ] && [ "$prev_tag" != "latest" ]; then
        set_env_var .env DOCKER_IMAGE_TAG "latest"
    fi

    echo -e "${YELLOW}[INFO] Recreating backend and frontend containers (${effective_tag})...${NC}"
    if ! env DOCKER_IMAGE_TAG="$effective_tag" $COMPOSE_CMD up -d --no-deps --force-recreate backend frontend; then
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
