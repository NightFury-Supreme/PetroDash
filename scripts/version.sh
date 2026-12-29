#!/usr/bin/env bash

fetch_latest_release_version() {
    curl -fsSL --max-time 20 \
        -H "User-Agent: PetroDash-Updater" \
        -H "Accept: application/vnd.github+json" \
        "https://api.github.com/repos/NightFury-Supreme/PetroDash/releases/latest" 2>/dev/null \
        | sed -n 's/.*"tag_name"[[:space:]]*:[[:space:]]*"v\{0,1\}\([^"]*\)".*/\1/p' \
        | head -n 1
}

extract_version_from_container() {
    local container="$1"
    local v=""
    if ! command -v docker >/dev/null 2>&1; then
        return 1
    fi
    if docker exec "$container" true >/dev/null 2>&1; then
        v=$(docker exec "$container" node -e "const fs=require('fs');const p='/app/package.json';if(fs.existsSync(p))console.log(JSON.parse(fs.readFileSync(p,'utf8')).version||'');" 2>/dev/null || true)
        v=$(normalize_version_tag "$v")
        if is_valid_semver "$v"; then
            printf '%s' "$v"
            return 0
        fi
    fi
    v=$(docker inspect --format '{{ index .Config.Labels "org.opencontainers.image.version" }}' "$container" 2>/dev/null || true)
    v=$(normalize_version_tag "$v")
    if is_valid_semver "$v"; then
        printf '%s' "$v"
        return 0
    fi
    local image_ref
    image_ref=$(docker inspect --format '{{ .Config.Image }}' "$container" 2>/dev/null || true)
    if [[ "$image_ref" == *:* ]]; then
        v=$(normalize_version_tag "${image_ref##*:}")
        if is_valid_semver "$v"; then
            printf '%s' "$v"
            return 0
        fi
    fi
    return 1
}

detect_installed_version() {
    local env_file="${1:-.env}"
    local v=""
    if [ -f "$env_file" ]; then
        v=$(normalize_version_tag "$(get_env_var "$env_file" DOCKER_IMAGE_TAG)")
        if is_valid_semver "$v"; then
            printf '%s' "$v"
            return 0
        fi
    fi
    if v=$(extract_version_from_container pterodash-backend); then
        printf '%s' "$v"
        return 0
    fi
    if v=$(extract_version_from_container pterodash-frontend); then
        printf '%s' "$v"
        return 0
    fi
    return 1
}
