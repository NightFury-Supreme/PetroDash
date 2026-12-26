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
  mkdir -p "$TMP_DIR/ssl" "$TMP_DIR/body" "$TMP_DIR/proxy" "$TMP_DIR/fastcgi" "$TMP_DIR/uwsgi" "$TMP_DIR/scgi"
  openssl req -x509 -nodes -days 1 -newkey rsa:2048 \
    -keyout "$TMP_DIR/ssl/selfsigned.key" \
    -out "$TMP_DIR/ssl/selfsigned.crt" \
    -subj "/CN=qa.petrodash.local" >/dev/null 2>&1

  bash pterodash.sh --render-nginx qa.petrodash.local http "" "" "$TMP_DIR/pterodash-http.conf"
  bash pterodash.sh --render-nginx qa.petrodash.local selfsigned "$TMP_DIR/ssl/selfsigned.crt" "$TMP_DIR/ssl/selfsigned.key" "$TMP_DIR/pterodash-ssl.conf"

  HTTP_CONF_TEST="$TMP_DIR/pterodash-http-test.conf"
  SSL_CONF_TEST="$TMP_DIR/pterodash-ssl-test.conf"
  LISTEN_OK=1
  if ! grep -q 'listen 80;' "$TMP_DIR/pterodash-http.conf" || ! grep -q 'listen 443 ssl;' "$TMP_DIR/pterodash-ssl.conf"; then
    LISTEN_OK=0
  fi
  if [ "$(id -u)" -eq 0 ]; then
    cp "$TMP_DIR/pterodash-http.conf" "$HTTP_CONF_TEST"
    cp "$TMP_DIR/pterodash-ssl.conf" "$SSL_CONF_TEST"
  else
    sed -e 's/listen 80;/listen 18080;/g' "$TMP_DIR/pterodash-http.conf" > "$HTTP_CONF_TEST"
    sed -e 's/listen 80;/listen 18080;/g' -e 's/listen 443 ssl;/listen 18443 ssl;/g' "$TMP_DIR/pterodash-ssl.conf" > "$SSL_CONF_TEST"
  fi

  cat > "$TMP_DIR/nginx-http.conf" <<EOF
worker_processes 1;
pid $TMP_DIR/nginx-http.pid;
error_log $TMP_DIR/error-http.log;
events { worker_connections 64; }
http {
    access_log off;
    error_log $TMP_DIR/error-http.log;
    client_body_temp_path $TMP_DIR/body;
    proxy_temp_path $TMP_DIR/proxy;
    fastcgi_temp_path $TMP_DIR/fastcgi;
    uwsgi_temp_path $TMP_DIR/uwsgi;
    scgi_temp_path $TMP_DIR/scgi;
    include $HTTP_CONF_TEST;
}
EOF
  cat > "$TMP_DIR/nginx-ssl.conf" <<EOF
worker_processes 1;
pid $TMP_DIR/nginx-ssl.pid;
error_log $TMP_DIR/error-ssl.log;
events { worker_connections 64; }
http {
    access_log off;
    error_log $TMP_DIR/error-ssl.log;
    client_body_temp_path $TMP_DIR/body;
    proxy_temp_path $TMP_DIR/proxy;
    fastcgi_temp_path $TMP_DIR/fastcgi;
    uwsgi_temp_path $TMP_DIR/uwsgi;
    scgi_temp_path $TMP_DIR/scgi;
    include $SSL_CONF_TEST;
}
EOF

  HTTP_OK=1
  SSL_OK=1
  HTTP_OUT="$(nginx -t -e "$TMP_DIR/startup-http.log" -c "$TMP_DIR/nginx-http.conf" 2>&1)" || HTTP_OK=0
  SSL_OUT="$(nginx -t -e "$TMP_DIR/startup-ssl.log" -c "$TMP_DIR/nginx-ssl.conf" 2>&1)" || SSL_OK=0
  if [ "$LISTEN_OK" -eq 1 ] && [ "$HTTP_OK" -eq 1 ] && [ "$SSL_OK" -eq 1 ]; then
    record "Nginx HTTP and self-signed SSL config test" "PASS" "Rendered pterodash.sh HTTP and SSL templates passed nginx -t"
  else
    ERR_DETAIL="$(printf 'listen_ok=%s\n%s\n%s\n' "$LISTEN_OK" "$HTTP_OUT" "$SSL_OUT"; cat "$TMP_DIR/startup-http.log" "$TMP_DIR/startup-ssl.log" "$TMP_DIR/error-http.log" "$TMP_DIR/error-ssl.log" 2>/dev/null || true)"
    record "Nginx HTTP and self-signed SSL config test" "FAIL" "${ERR_DETAIL:-nginx -t failed}"
  fi
else
  record "Nginx HTTP and self-signed SSL config test" "FAIL" "nginx or openssl missing"
fi

if [ "$(tr -cd '\r' < install.sh | wc -c)" -eq 0 ] && [ "$(tr -cd '\r' < pterodash.sh | wc -c)" -eq 0 ]; then
  record "Installer LF line endings" "PASS" "install.sh and pterodash.sh have zero CRLF bytes"
else
  record "Installer LF line endings" "FAIL" "CRLF bytes detected in shell scripts"
fi

MENU_BAD=0
for forbidden in "manage_ptero_keys" "manage_updater_service" "Host Auto-Update Service" "Configure Pterodactyl Panel & API Keys" "Enter choice \[0-8\]" "\[8\]"; do
  if grep -qE "$forbidden" pterodash.sh; then
    MENU_BAD=1
  fi
done
if [ "$MENU_BAD" -eq 0 ] && grep -q '\[7\].*Repair PteroDash' pterodash.sh && grep -q 'Enter choice \[0-7\]:' pterodash.sh; then
  record "Installer menu consolidation ([7] Repair PteroDash)" "PASS" "Old [8]/updater split removed and [7] Repair PteroDash present"
else
  record "Installer menu consolidation ([7] Repair PteroDash)" "FAIL" "Expected [0-7] menu with [7] Repair PteroDash"
fi

DAEMON_BODY=$(awk '/^process_pending_request\(\)/,/^recover_stale_updater_request\(\)/' pterodash.sh)
SYNC_BODY=$(awk '/^sync_and_recreate_app\(\)/,/^repair_pterodash\(\)/' pterodash.sh)
PULL_LINE=$(printf '%s\n' "$SYNC_BODY" | grep -n 'pull backend frontend' | head -n 1 | cut -d: -f1)
PROMPT_LINE=$(printf '%s\n' "$SYNC_BODY" | grep -n 'prompt_missing_ptero_keys' | head -n 1 | cut -d: -f1)
UP_LINE=$(printf '%s\n' "$SYNC_BODY" | grep -n 'up -d --no-deps --force-recreate backend frontend' | head -n 1 | cut -d: -f1)
if ! printf '%s\n' "$DAEMON_BODY" | grep -q 'prompt_missing_ptero_keys' && [ -n "$PULL_LINE" ] && [ -n "$PROMPT_LINE" ] && [ -n "$UP_LINE" ] && [ "$PULL_LINE" -lt "$PROMPT_LINE" ] && [ "$PROMPT_LINE" -lt "$UP_LINE" ]; then
  record "Installer API-key prompt placement" "PASS" "Runs after pull and before restart; excluded from headless daemon"
else
  record "Installer API-key prompt placement" "FAIL" "Unexpected prompt placement (PULL=$PULL_LINE PROMPT=$PROMPT_LINE UP=$UP_LINE)"
fi

KEY_TMP=$(mktemp -d)
EXTRACT="$KEY_TMP/helpers.sh"
{
  echo 'RED=""; GREEN=""; YELLOW=""; CYAN=""; BOLD=""; NC=""'
  awk '/^set_env_var\(\)/,/^UPDATER_STATE_DIR=/' pterodash.sh | sed '$d'
  awk '/^validate_ptero_app_key\(\)/,/^fetch_latest_release_version\(\)/' pterodash.sh | sed '$d'
  awk '/^prompt_missing_ptero_keys\(\)/,/^sync_and_recreate_app\(\)/' pterodash.sh | sed '$d'
} > "$EXTRACT"
KEY_OK=1
(
  cd "$KEY_TMP"
  source "$EXTRACT"
  printf 'PTERO_APP_API_KEY=ptla_app1\nPTERO_CLIENT_API_KEY=\n' > .env
  ensure_update_env
  printf '\n' | prompt_missing_ptero_keys >/dev/null
  [ "$(get_env_var .env PTERO_CLIENT_API_KEY)" = "" ]
  [ "$(stat -c '%a' .env)" = "600" ]
  printf 'ptla_wrong\nptlc_good\n' | prompt_missing_ptero_keys >/dev/null
  [ "$(get_env_var .env PTERO_CLIENT_API_KEY)" = "ptlc_good" ]
  printf 'ignored\n' | prompt_missing_ptero_keys >"$KEY_TMP/out"
  [ ! -s "$KEY_TMP/out" ]
  [ "$(get_env_var .env PTERO_CLIENT_API_KEY)" = "ptlc_good" ]
  printf 'PTERO_APP_API_KEY=\n' > .env
  ensure_update_env
  printf 'bad\nptla_new\nptlc_new\n' | prompt_missing_ptero_keys >/dev/null
  [ "$(get_env_var .env PTERO_APP_API_KEY)" = "ptla_new" ]
  [ "$(get_env_var .env PTERO_CLIENT_API_KEY)" = "ptlc_new" ]
) || KEY_OK=0
rm -rf "$KEY_TMP"
if [ "$KEY_OK" -eq 1 ]; then
  record "Installer PTERO key prompt behavior" "PASS" "Skip, reject ptla_ as client key, preserve ptlc_, require ptla_ app key"
else
  record "Installer PTERO key prompt behavior" "FAIL" "prompt_missing_ptero_keys unit check failed"
fi

ENV_ARGS=()
if [ -f qa/.qa.env ]; then
  ENV_ARGS=(--env-file qa/.qa.env)
fi

if docker compose -f qa/docker-compose.qa.yml "${ENV_ARGS[@]}" exec -T backend node -e '
const { spawnSync } = require("child_process");
function check(val, expectOk) {
  const r = spawnSync("node", ["-e", "require(\"./src/lib/env\").validateEnv()"], {
    env: { ...process.env, PTERO_CLIENT_API_KEY: val },
    encoding: "utf8"
  });
  if ((r.status === 0) !== expectOk) process.exit(1);
}
check("", true);
check("ptlc_valid_test_key", true);
check("ptla_wrong_prefix", false);
check("invalid_prefix", false);
' >/dev/null; then
  record "Backend PTERO_CLIENT_API_KEY validation" "PASS" "Empty and ptlc_ accepted; ptla_ and malformed rejected"
else
  record "Backend PTERO_CLIENT_API_KEY validation" "FAIL" "env.js PTERO_CLIENT_API_KEY check failed"
fi

if docker compose -f qa/docker-compose.qa.yml "${ENV_ARGS[@]}" exec -T \
  -e ADMIN_EMAIL="${QA_ADMIN_EMAIL:-admin@test.com}" \
  -e ADMIN_USERNAME="${QA_ADMIN_USERNAME:-admin}" \
  -e ADMIN_PASSWORD="${QA_ADMIN_PASSWORD:-QaAdmin!Vault#987}" \
  backend node src/utils/createAdmin.js >/dev/null; then
  record "Installer createAdmin.js idempotency" "PASS" "Repeated admin creation succeeded cleanly"
else
  record "Installer createAdmin.js idempotency" "FAIL" "createAdmin.js failed on repeat run"
fi

if docker compose -f qa/docker-compose.qa.yml "${ENV_ARGS[@]}" exec -T \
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
