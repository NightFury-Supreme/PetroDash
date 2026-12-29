#!/usr/bin/env bash

REPO_RAW_BASE="https://raw.githubusercontent.com/NightFury-Supreme/PetroDash"
RAW_BASE="${REPO_RAW_BASE}/main"
DEFAULT_INSTALL_DIR="/var/www/pterodash"

if [ -z "${INSTALL_DIR:-}" ]; then
    if [ -d "$DEFAULT_INSTALL_DIR" ] && [ -f "$DEFAULT_INSTALL_DIR/docker-compose.yml" ]; then
        INSTALL_DIR="$DEFAULT_INSTALL_DIR"
    elif [ -n "${PETRODASH_SCRIPT_DIR:-}" ] && [ -f "${PETRODASH_SCRIPT_DIR}/docker-compose.yml" ]; then
        INSTALL_DIR="$PETRODASH_SCRIPT_DIR"
    else
        INSTALL_DIR="$DEFAULT_INSTALL_DIR"
    fi
fi

UPDATER_STATE_DIR="$INSTALL_DIR/updater-data"
UPDATER_SERVICE_NAME="pterodash-updater"
PETRODASH_MODULES=(common version env sync nginx install update repair updater manage)

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
BOLD='\033[1m'
NC='\033[0m'

COMPOSE_CMD=""
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
    COMPOSE_CMD="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
    COMPOSE_CMD="docker-compose"
fi

check_root() {
    if [ "$(id -u)" -ne 0 ]; then
        echo -e "${RED}[ERROR] This script must be run as root (use sudo).${NC}"
        exit 1
    fi
}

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

normalize_version_tag() {
    local v="$1"
    v="${v//[[:space:]]/}"
    v="${v#v}"
    printf '%s' "$v"
}

is_valid_semver() {
    local v
    v=$(normalize_version_tag "$1")
    [[ "$v" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-[0-9A-Za-z.-]+)?$ ]]
}

is_secret_env_key() {
    local k="$1"
    [[ "$k" =~ (SECRET|TOKEN|PASSWORD|PASS|PRIVATE_KEY|API_KEY)$ || "$k" =~ _(SECRET|TOKEN|PASSWORD|PASS|PRIVATE_KEY|API_KEY)_ ]]
}

normalize_url_value() {
    local u="$1"
    u="${u//[[:space:]]/}"
    u="${u%/}"
    if [ -n "$u" ] && [[ ! "$u" =~ ^https?:// ]]; then
        if [[ "$u" =~ ^(localhost|127\.0\.0\.1) ]]; then
            u="http://${u}"
        else
            u="https://${u}"
        fi
    fi
    printf '%s' "$u"
}

validate_env_url() {
    local u="$1"
    [[ "$u" =~ ^https?://[^[:space:]]+$ ]]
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

fetch_remote_file() {
    local url="$1"
    local dest="$2"
    local tmp_dest
    mkdir -p "$(dirname "$dest")"
    tmp_dest=$(mktemp "$(dirname "$dest")/.fetch.XXXXXX")
    if ! curl -fsSL --max-time 30 "$url" -o "$tmp_dest"; then
        rm -f "$tmp_dest"
        echo -e "${RED}[ERROR] Failed to download: $url${NC}"
        exit 1
    fi
    mv "$tmp_dest" "$dest"
}

ensure_updater_state_dir() {
    mkdir -p "$UPDATER_STATE_DIR" 2>/dev/null || true
    chown 1001:1001 "$UPDATER_STATE_DIR" 2>/dev/null || true
    chmod 775 "$UPDATER_STATE_DIR" 2>/dev/null || true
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
    if [ -n "${PETRODASH_SELF_PATH:-}" ] && [ -f "${PETRODASH_SELF_PATH}" ] && [ ! -L "/usr/local/bin/pterodash" ]; then
        ln -sf "$PETRODASH_SELF_PATH" /usr/local/bin/pterodash 2>/dev/null || true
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
