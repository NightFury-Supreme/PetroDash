#!/usr/bin/env bash

validate_ptero_app_key() {
    local k="$1"
    [ -n "$k" ] && [[ ! "$k" =~ [[:space:]] ]] && [[ "$k" == ptla_* ]]
}

validate_ptero_client_key() {
    local k="$1"
    [ -n "$k" ] && [[ ! "$k" =~ [[:space:]] ]] && [[ "$k" == ptlc_* ]]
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

prompt_missing_ptero_keys() {
    local cur_app cur_client next_app next_client
    cur_app=$(get_env_var .env PTERO_APP_API_KEY)
    cur_client=$(get_env_var .env PTERO_CLIENT_API_KEY)

    if ! validate_ptero_app_key "$cur_app"; then
        read -rp "Pterodactyl Application API Key (ptla_...) is missing or invalid. Enter it now: " next_app || return 1
        next_app="${next_app//[[:space:]]/}"
        while ! validate_ptero_app_key "$next_app"; do
            echo -e "${RED}[ERROR] Application API Key must be non-empty and start with ptla_.${NC}"
            read -rp "Enter your Pterodactyl Application API Key (ptla_...): " next_app || return 1
            next_app="${next_app//[[:space:]]/}"
        done
        set_env_var .env PTERO_APP_API_KEY "$next_app"
    fi

    if ! validate_ptero_client_key "$cur_client"; then
        read -rp "Pterodactyl Client API Key (ptlc_...) is missing or invalid. Enter it now: " next_client || return 1
        next_client="${next_client//[[:space:]]/}"
        while ! validate_ptero_client_key "$next_client"; do
            echo -e "${RED}[ERROR] Client API Key must be non-empty and start with ptlc_ (not ptla_).${NC}"
            read -rp "Enter your Root-Admin Client API Key (ptlc_...): " next_client || return 1
            next_client="${next_client//[[:space:]]/}"
        done
        set_env_var .env PTERO_CLIENT_API_KEY "$next_client"
    fi
    chmod 600 .env
}

prompt_required_url_var() {
    local key="$1"
    local label="$2"
    local cur next
    cur=$(get_env_var .env "$key")
    if [ -z "$cur" ] || ! validate_env_url "$cur"; then
        read -rp "${key} is missing or invalid. Enter your ${label}: " next || return 1
        next=$(normalize_url_value "$next")
        while ! validate_env_url "$next"; do
            echo -e "${RED}[ERROR] ${key} must be a valid http:// or https:// URL.${NC}"
            read -rp "Enter your ${label}: " next || return 1
            next=$(normalize_url_value "$next")
        done
        set_env_var .env "$key" "$next"
    fi
}

prompt_missing_env_vars() {
    local env_example_file="${1:-}"
    local compose_file="${2:-docker-compose.yml}"

    prompt_missing_ptero_keys
    prompt_required_url_var PTERO_BASE_URL "Pterodactyl Panel URL"
    prompt_required_url_var FRONTEND_URL "Dashboard URL"

    if [ -z "$(get_env_var .env API_URL)" ]; then
        set_env_var .env API_URL "$(get_env_var .env FRONTEND_URL)"
    fi
    if [ -z "$(get_env_var .env INTERNAL_API_URL)" ]; then
        set_env_var .env INTERNAL_API_URL "http://backend:4000"
    fi
    if [ -z "$(get_env_var .env MONGODB_URI)" ] && [ -z "$(get_env_var .env MONGO_URI)" ]; then
        local next_mongo=""
        while [ -z "$next_mongo" ]; do
            read -rsp "MONGODB_URI is missing. Enter your MongoDB connection URI: " next_mongo || return 1
            echo ""
            next_mongo="${next_mongo//[[:space:]]/}"
            if [ -z "$next_mongo" ]; then
                echo -e "${RED}[ERROR] MONGODB_URI cannot be empty.${NC}"
            fi
        done
        set_env_var .env MONGODB_URI "$next_mongo"
    fi

    if [ -n "$compose_file" ] && [ -f "$compose_file" ]; then
        local req_key req_val
        while IFS= read -r -u 3 req_key; do
            [ -n "$req_key" ] || continue
            case "$req_key" in
                PTERO_APP_API_KEY|PTERO_CLIENT_API_KEY|PTERO_BASE_URL|FRONTEND_URL|MONGODB_URI|MONGO_URI|JWT_SECRET|REDIS_PASSWORD)
                    continue
                    ;;
            esac
            if [ -z "$(get_env_var .env "$req_key")" ]; then
                req_val=""
                while [ -z "$req_val" ]; do
                    if is_secret_env_key "$req_key"; then
                        read -rsp "Required setting ${req_key} is missing. Enter value: " req_val || return 1
                        echo ""
                    else
                        read -rp "Required setting ${req_key} is missing. Enter value: " req_val || return 1
                    fi
                    req_val="${req_val#"${req_val%%[![:space:]]*}"}"
                    req_val="${req_val%"${req_val##*[![:space:]]}"}"
                    if [ -z "$req_val" ]; then
                        echo -e "${RED}[ERROR] ${req_key} cannot be empty.${NC}"
                    fi
                done
                set_env_var .env "$req_key" "$req_val"
            fi
        done 3< <(grep -oE '\$\{[A-Z][A-Z0-9_]*:\?' "$compose_file" | sed -e 's/^\${//' -e 's/:?$//' | sort -u)
    fi

    if [ -n "$env_example_file" ] && [ -f "$env_example_file" ]; then
        local line key default_val
        while IFS= read -r -u 3 line || [ -n "$line" ]; do
            line="${line%$'\r'}"
            [ -n "$line" ] || continue
            [[ "$line" =~ ^[[:space:]]*# ]] && continue
            [[ "$line" =~ ^[A-Z][A-Z0-9_]*= ]] || continue
            key="${line%%=*}"
            default_val="${line#*=}"
            case "$key" in
                DOCKER_IMAGE_TAG|MONGO_URI)
                    continue
                    ;;
            esac
            if grep -q "^${key}=" .env; then
                continue
            fi
            if [[ "$default_val" == CHANGE_THIS* ]]; then
                default_val=""
            fi
            case "$key" in
                API_URL)
                    default_val="$(get_env_var .env FRONTEND_URL)"
                    ;;
                INTERNAL_API_URL)
                    default_val="${default_val:-http://backend:4000}"
                    ;;
                PORT)
                    default_val="${default_val:-4000}"
                    ;;
                NODE_ENV)
                    default_val="${default_val:-production}"
                    ;;
                NEXT_PUBLIC_API_BASE)
                    default_val=""
                    ;;
            esac
            set_env_var .env "$key" "$default_val"
            if is_secret_env_key "$key"; then
                echo -e "${YELLOW}[INFO] Auto-added missing env var: ${key} (empty)${NC}"
            elif [ -n "$default_val" ]; then
                echo -e "${YELLOW}[INFO] Auto-added missing env var: ${key}=${default_val}${NC}"
            else
                echo -e "${YELLOW}[INFO] Auto-added missing env var: ${key}=${NC}"
            fi
        done 3< "$env_example_file"
    fi
    chmod 600 .env
}
