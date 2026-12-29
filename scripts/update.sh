#!/usr/bin/env bash

update_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Updating PteroDash to Latest Release...${NC}\n"

    if ! ensure_update_env; then
        return 1
    fi
    ensure_updater_state_dir

    local latest_tag="" installed_tag="" release_raw_base="$RAW_BASE"
    latest_tag=$(normalize_version_tag "$(fetch_latest_release_version || true)")
    if is_valid_semver "$latest_tag"; then
        release_raw_base="${REPO_RAW_BASE}/v${latest_tag}"
        installed_tag=$(detect_installed_version .env || true)
        if [ -n "$installed_tag" ] && [ "$installed_tag" = "$latest_tag" ]; then
            echo -e "${GREEN}[INFO] PteroDash is already running the latest release (v${latest_tag}).${NC}"
            local proceed_same="n"
            read -rp "Re-pull and re-check environment for v${latest_tag} anyway? (y/N): " proceed_same || proceed_same="n"
            if [[ ! "$proceed_same" =~ ^[Yy]$ ]]; then
                return 0
            fi
        else
            echo -e "${GREEN}[INFO] Updating to latest release: v${latest_tag}${NC}"
        fi
    else
        echo -e "${YELLOW}[WARN] Could not resolve the latest GitHub release tag; falling back to latest image tag.${NC}"
        latest_tag="latest"
    fi

    if sync_and_recreate_app "update" "$latest_tag" "$release_raw_base"; then
        echo -e "\n${GREEN}[OK] PteroDash updated successfully!${NC}"
    else
        return 1
    fi
}
