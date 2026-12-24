#!/usr/bin/env bash
set -euo pipefail

mkdir -p qa/reports
RESULTS_FILE="qa/reports/installer-results.json"
PASS=0
FAIL=0
DETAILS=()

record() {
  local name="$1"
  local status="$2"
  local detail="$3"
  if [ "$status" = "PASS" ]; then
    PASS=$((PASS + 1))
  else
    FAIL=$((FAIL + 1))
  fi
  DETAILS+=("$(jq -nc --arg n "$name" --arg s "$status" --arg d "$detail" '{name:$n,status:$s,detail:$d}')")
  echo "[$status] $name - $detail"
}

if bash -n install.sh && bash -n pterodash.sh; then
  record "Installer bash syntax check" "PASS" "install.sh and pterodash.sh passed bash -n"
else
  record "Installer bash syntax check" "FAIL" "Syntax error detected"
fi

if command -v shellcheck >/dev/null 2>&1; then
  if shellcheck -S error install.sh pterodash.sh; then
    record "Installer shellcheck (error)" "PASS" "Zero shellcheck errors"
  else
    record "Installer shellcheck (error)" "FAIL" "shellcheck reported errors"
  fi
else
  record "Installer shellcheck (error)" "FAIL" "shellcheck not installed on runner"
fi

if docker compose -f docker-compose.yml --env-file .env.example config >/dev/null; then
  record "docker-compose.yml schema validation" "PASS" "Valid compose configuration"
else
  record "docker-compose.yml schema validation" "FAIL" "docker compose config failed"
fi

if command -v nginx >/dev/null 2>&1 && command -v openssl >/dev/null 2>&1; then
  TMP_DIR=$(mktemp -d)
  trap 'rm -rf "$TMP_DIR"' EXIT
  mkdir -p "$TMP_DIR/sites-available" "$TMP_DIR/sites-enabled" "$TMP_DIR/ssl"
  openssl req -x509 -nodes -days 1 -newkey rsa:2048 \
    -keyout "$TMP_DIR/ssl/selfsigned.key" \
    -out "$TMP_DIR/ssl/selfsigned.crt" \
    -subj "/CN=qa.petrodash.local" >/dev/null 2>&1

  cat > "$TMP_DIR/pterodash-http.conf" <<'EOF'
server {
    listen 80;
    server_name qa.petrodash.local;
    location /api/ { proxy_pass http://127.0.0.1:4000/api/; }
    location /cdn/ { proxy_pass http://127.0.0.1:4000/cdn/; }
    location / { proxy_pass http://127.0.0.1:3000/; }
}
EOF
  cat > "$TMP_DIR/pterodash-ssl.conf" <<EOF
server {
    listen 443 ssl;
    server_name qa.petrodash.local;
    ssl_certificate $TMP_DIR/ssl/selfsigned.crt;
    ssl_certificate_key $TMP_DIR/ssl/selfsigned.key;
    location /api/ { proxy_pass http://127.0.0.1:4000/api/; }
    location /cdn/ { proxy_pass http://127.0.0.1:4000/cdn/; }
    location / { proxy_pass http://127.0.0.1:3000/; }
}
EOF
  cat > "$TMP_DIR/nginx.conf" <<EOF
worker_processes 1;
pid $TMP_DIR/nginx.pid;
events { worker_connections 64; }
http {
    access_log off;
    error_log $TMP_DIR/error.log;
    include $TMP_DIR/pterodash-http.conf;
    include $TMP_DIR/pterodash-ssl.conf;
}
EOF
  if nginx -t -c "$TMP_DIR/nginx.conf" >/dev/null 2>&1; then
    record "Nginx HTTP and self-signed SSL config test" "PASS" "nginx -t passed"
  else
    record "Nginx HTTP and self-signed SSL config test" "FAIL" "$(cat "$TMP_DIR/error.log" 2>/dev/null || echo 'nginx -t failed')"
  fi
else
  record "Nginx HTTP and self-signed SSL config test" "FAIL" "nginx or openssl missing"
fi

if docker compose -f qa/docker-compose.qa.yml exec -T \
  -e ADMIN_EMAIL="${QA_ADMIN_EMAIL:-admin@test.com}" \
  -e ADMIN_USERNAME="${QA_ADMIN_USERNAME:-admin}" \
  -e ADMIN_PASSWORD="${QA_ADMIN_PASSWORD:-QaAdmin!Vault#987}" \
  backend node src/utils/createAdmin.js >/dev/null; then
  record "Installer createAdmin.js idempotency" "PASS" "Repeated admin creation succeeded cleanly"
else
  record "Installer createAdmin.js idempotency" "FAIL" "createAdmin.js failed on repeat run"
fi

if docker compose -f qa/docker-compose.qa.yml exec -T \
  -e ADMIN_EMAIL="qa-second-admin@test.com" \
  -e ADMIN_USERNAME="qasecondadmin" \
  -e ADMIN_PASSWORD="QaSecond!Vault#987" \
  backend node src/utils/createAdmin.js >/dev/null; then
  record "Second admin creation with null Panel ID" "PASS" "No E11000 duplicate index error"
else
  record "Second admin creation with null Panel ID" "FAIL" "Second admin creation failed"
fi

printf '%s\n' "${DETAILS[@]}" | jq -s --argjson p "$PASS" --argjson f "$FAIL" '{suite:"installer",passed:$p,failed:$f,skipped:0,results:.}' > "$RESULTS_FILE"
if [ "$FAIL" -gt 0 ]; then
  exit 1
fi
