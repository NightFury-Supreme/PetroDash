#!/usr/bin/env bash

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

    local installed_tag=""
    if installed_tag=$(detect_installed_version .env); then
        echo -e "${GREEN}[INFO] Detected installed version: v${installed_tag}${NC}"
    else
        echo -e "${YELLOW}[WARN] Could not automatically detect the currently installed PteroDash version.${NC}"
        local manual_tag=""
        read -rp "Enter the installed version to repair (e.g., 2.0.3), or press Enter to cancel: " manual_tag || return 1
        manual_tag=$(normalize_version_tag "$manual_tag")
        if [ -z "$manual_tag" ] || ! is_valid_semver "$manual_tag"; then
            echo -e "${RED}[ERROR] Repair canceled (a valid installed version such as 2.0.3 is required so latest is not pulled accidentally).${NC}"
            return 1
        fi
        installed_tag="$manual_tag"
    fi

    if sync_and_recreate_app "repair" "$installed_tag" "${REPO_RAW_BASE}/v${installed_tag}"; then
        echo -e "\n${GREEN}[OK] PteroDash v${installed_tag} repaired successfully! Frontend, backend, and host updater are ready.${NC}"
    else
        return 1
    fi
}
