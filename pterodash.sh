#!/usr/bin/env bash
set -e

REPO_RAW_BASE="https://raw.githubusercontent.com/NightFury-Supreme/PetroDash"
RAW_BASE="${REPO_RAW_BASE}/main"
DEFAULT_INSTALL_DIR="/var/www/pterodash"

if [ -n "${PETRODASH_SCRIPT_TEMPFILE:-}" ] && [ -f "${PETRODASH_SCRIPT_TEMPFILE}" ]; then
    trap 'rm -f "${PETRODASH_SCRIPT_TEMPFILE}" 2>/dev/null || true' EXIT
fi

PETRODASH_SCRIPT_DIR=""
PETRODASH_SELF_PATH=""
if [ -n "${BASH_SOURCE[0]:-}" ] && [ -f "${BASH_SOURCE[0]}" ]; then
    PETRODASH_SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
    if [[ "${BASH_SOURCE[0]}" == *.sh ]]; then
        PETRODASH_SELF_PATH="$(realpath "${BASH_SOURCE[0]}" 2>/dev/null || printf '%s/%s' "$PETRODASH_SCRIPT_DIR" "$(basename "${BASH_SOURCE[0]}")")"
    fi
fi

if [ -d "$DEFAULT_INSTALL_DIR" ] && [ -f "$DEFAULT_INSTALL_DIR/docker-compose.yml" ]; then
    INSTALL_DIR="$DEFAULT_INSTALL_DIR"
elif [ -n "$PETRODASH_SCRIPT_DIR" ] && [ -f "$PETRODASH_SCRIPT_DIR/docker-compose.yml" ]; then
    INSTALL_DIR="$PETRODASH_SCRIPT_DIR"
else
    INSTALL_DIR="$DEFAULT_INSTALL_DIR"
fi

export PETRODASH_SCRIPT_DIR PETRODASH_SELF_PATH INSTALL_DIR

refresh_launcher_if_needed() {
    if [ "${PETRODASH_SCRIPT_REFRESHED:-0}" = "1" ] || [ "${PETRODASH_SKIP_SCRIPT_REFRESH:-0}" = "1" ]; then
        return 0
    fi
    if ! command -v curl >/dev/null 2>&1; then
        echo "[WARN] curl is not available; continuing with current launcher." >&2
        return 0
    fi

    local tmp_dir="/tmp"
    local writable_install=0
    if [ -d "$INSTALL_DIR" ] && [ -w "$INSTALL_DIR" ]; then
        tmp_dir="$INSTALL_DIR"
        writable_install=1
    elif [ "$(id -u)" -eq 0 ] && mkdir -p "$INSTALL_DIR" 2>/dev/null && [ -w "$INSTALL_DIR" ]; then
        tmp_dir="$INSTALL_DIR"
        writable_install=1
    fi

    local tmp_launcher
    tmp_launcher=$(mktemp "${tmp_dir}/.pterodash.launcher.XXXXXX" 2>/dev/null || true)
    if [ -n "$tmp_launcher" ] && curl -fsSL --max-time 30 "${RAW_BASE}/pterodash.sh" -o "$tmp_launcher" 2>/dev/null \
        && [ -s "$tmp_launcher" ] \
        && bash -n "$tmp_launcher" 2>/dev/null \
        && grep -q 'load_and_run_modules' "$tmp_launcher" 2>/dev/null; then
        chmod +x "$tmp_launcher"
        if [ "$writable_install" -eq 1 ]; then
            mv -f "$tmp_launcher" "$INSTALL_DIR/pterodash.sh"
            ln -sf "$INSTALL_DIR/pterodash.sh" /usr/local/bin/pterodash 2>/dev/null || true
            exec env PETRODASH_SCRIPT_REFRESHED=1 bash "$INSTALL_DIR/pterodash.sh" "$@"
        fi
        exec env PETRODASH_SCRIPT_REFRESHED=1 PETRODASH_SCRIPT_TEMPFILE="$tmp_launcher" bash "$tmp_launcher" "$@"
    fi
    rm -f "$tmp_launcher" 2>/dev/null || true
    echo "[WARN] Could not refresh pterodash.sh from GitHub; continuing with installed launcher." >&2
    return 0
}

fetch_module_bundle() {
    local dest_dir="$1"
    shift
    local mod target
    for mod in "$@"; do
        target="${dest_dir}/${mod}.sh"
        if ! curl -fsSL --max-time 30 "${RAW_BASE}/scripts/${mod}.sh" -o "$target" 2>/dev/null \
            || [ ! -s "$target" ] \
            || ! bash -n "$target" 2>/dev/null; then
            return 1
        fi
    done
    return 0
}

has_local_module_bundle() {
    local mod
    [ -n "$PETRODASH_SCRIPT_DIR" ] || return 1
    for mod in "$@"; do
        [ -f "${PETRODASH_SCRIPT_DIR}/scripts/${mod}.sh" ] || return 1
    done
    return 0
}

run_local_modules() {
    local entry_fn="$1"
    shift
    local mod
    if ! has_local_module_bundle "$@"; then
        echo "[ERROR] Required local script modules are missing under ${PETRODASH_SCRIPT_DIR}/scripts/." >&2
        return 1
    fi
    (
        export PETRODASH_MODULE_DIR="${PETRODASH_SCRIPT_DIR}/scripts"
        for mod in "$@"; do
            source "${PETRODASH_SCRIPT_DIR}/scripts/${mod}.sh"
        done
        "$entry_fn"
    )
}

load_and_run_modules() {
    local entry_fn="$1"
    shift
    if [ "${PETRODASH_SKIP_SCRIPT_REFRESH:-0}" = "1" ]; then
        run_local_modules "$entry_fn" "$@"
        return $?
    fi

    local tmp_dir=""
    local rc=0
    if command -v curl >/dev/null 2>&1; then
        tmp_dir=$(mktemp -d "/tmp/.pterodash.mods.XXXXXX" 2>/dev/null || true)
        if [ -n "$tmp_dir" ] && fetch_module_bundle "$tmp_dir" "$@"; then
            (
                export PETRODASH_MODULE_DIR="$tmp_dir"
                local mod
                for mod in "$@"; do
                    source "${tmp_dir}/${mod}.sh"
                done
                "$entry_fn"
            ) || rc=$?
            rm -rf "$tmp_dir"
            return "$rc"
        fi
        [ -n "$tmp_dir" ] && rm -rf "$tmp_dir"
    fi

    echo "[WARN] Failed to fetch fresh installer modules from GitHub ($*)." >&2
    local use_local="n"
    read -rp "Continue using locally installed scripts instead? (y/N): " use_local || use_local="n"
    if [[ ! "$use_local" =~ ^[Yy]$ ]]; then
        return 1
    fi
    run_local_modules "$entry_fn" "$@"
}

if [ "${1:-}" = "--render-nginx" ]; then
    if [ "$#" -ne 6 ]; then
        echo "Usage: $0 --render-nginx <domain> <ssl_mode> <cert_path> <key_path> <out_file>" >&2
        exit 1
    fi
    source "${PETRODASH_SCRIPT_DIR}/scripts/common.sh"
    source "${PETRODASH_SCRIPT_DIR}/scripts/nginx.sh"
    write_nginx_config "$2" "$3" "$4" "$5" "$6"
    exit 0
fi

if [ "${1:-}" = "--updater-daemon" ]; then
    if has_local_module_bundle common version env sync updater; then
        run_local_modules run_updater_daemon common version env sync updater
    else
        load_and_run_modules run_updater_daemon common version env sync updater
    fi
    exit $?
fi

refresh_launcher_if_needed "$@"

case "${1:-}" in
    --action-install)
        load_and_run_modules install_pterodash common env sync nginx install
        exit $?
        ;;
    --action-update)
        load_and_run_modules update_pterodash common version env sync update
        exit $?
        ;;
    --action-repair)
        load_and_run_modules repair_pterodash common version env sync repair
        exit $?
        ;;
esac

if [ "${PETRODASH_SKIP_SCRIPT_REFRESH:-0}" != "1" ] && command -v curl >/dev/null 2>&1; then
    _BANNER_DIR=$(mktemp -d "/tmp/.pterodash.ui.XXXXXX" 2>/dev/null || true)
    if [ -n "$_BANNER_DIR" ] && fetch_module_bundle "$_BANNER_DIR" common; then
        source "${_BANNER_DIR}/common.sh"
        rm -rf "$_BANNER_DIR"
    else
        [ -n "$_BANNER_DIR" ] && rm -rf "$_BANNER_DIR"
        [ -f "${PETRODASH_SCRIPT_DIR}/scripts/common.sh" ] && source "${PETRODASH_SCRIPT_DIR}/scripts/common.sh"
    fi
elif [ -f "${PETRODASH_SCRIPT_DIR}/scripts/common.sh" ]; then
    source "${PETRODASH_SCRIPT_DIR}/scripts/common.sh"
fi

while true; do
    if declare -F print_banner >/dev/null 2>&1; then
        print_banner
    else
        echo "=== PteroDash Installation & Management Suite ==="
    fi
    echo -e "${BOLD:-}Select an action:${NC:-}"
    echo -e "  ${CYAN:-}[1]${NC:-} Install PteroDash (Full stack: Docker, Nginx, SSL, .env, Auto-Admin)"
    echo -e "  ${CYAN:-}[2]${NC:-} Update PteroDash (Pull latest images & restart containers)"
    echo -e "  ${CYAN:-}[3]${NC:-} Create or Reset Admin Account"
    echo -e "  ${CYAN:-}[4]${NC:-} Configure / Reconfigure Nginx & SSL"
    echo -e "  ${CYAN:-}[5]${NC:-} Service Management (Start, Stop, Restart, Status, Logs)"
    echo -e "  ${CYAN:-}[6]${NC:-} Uninstall PteroDash"
    echo -e "  ${CYAN:-}[7]${NC:-} Repair PteroDash (Reinstall same version: frontend, backend & updater)"
    echo -e "  ${CYAN:-}[0]${NC:-} Exit"
    echo ""
    read -rp "Enter choice [0-7]: " CHOICE

    case "$CHOICE" in
        1) load_and_run_modules install_pterodash common env sync nginx install || true; read -rp "Press Enter to return to menu..." || true ;;
        2) load_and_run_modules update_pterodash common version env sync update || true; read -rp "Press Enter to return to menu..." || true ;;
        3) load_and_run_modules manage_admin common manage || true; read -rp "Press Enter to return to menu..." || true ;;
        4) load_and_run_modules reconfigure_nginx common nginx manage || true; read -rp "Press Enter to return to menu..." || true ;;
        5) load_and_run_modules manage_services common manage || true; read -rp "Press Enter to return to menu..." || true ;;
        6) load_and_run_modules uninstall_pterodash common manage || true; read -rp "Press Enter to return to menu..." || true ;;
        7) load_and_run_modules repair_pterodash common version env sync repair || true; read -rp "Press Enter to return to menu..." || true ;;
        0) echo -e "\nGoodbye!"; exit 0 ;;
        *) echo -e "${RED:-}Invalid option.${NC:-}"; sleep 1 ;;
    esac
done
