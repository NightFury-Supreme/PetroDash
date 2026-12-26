#!/usr/bin/env bash
set -euo pipefail

COMPOSE_FILE="${COMPOSE_FILE:-qa/docker-compose.qa.yml}"
OUT_ENV="${OUT_ENV:-qa/.qa.env}"
WINGS_CONFIG_DIR="/etc/pterodactyl"
WINGS_DATA_DIR="/var/lib/pterodactyl"

if [ "$(id -u)" -eq 0 ]; then
  mkdir -p "$WINGS_CONFIG_DIR" "$WINGS_DATA_DIR/volumes" /tmp/pterodactyl /run/wings
else
  sudo mkdir -p "$WINGS_CONFIG_DIR" "$WINGS_DATA_DIR/volumes" /tmp/pterodactyl /run/wings
fi

ENV_ARGS=()
if [ -f "$OUT_ENV" ]; then
  ENV_ARGS=(--env-file "$OUT_ENV")
fi

echo "Disabling MariaDB client TLS requirement for local QA panel container..."
docker compose -f "$COMPOSE_FILE" "${ENV_ARGS[@]}" exec -T ptero-panel sh -c 'printf "[client]\nssl=0\n" > /root/.my.cnf && chmod 600 /root/.my.cnf && if [ -d /etc/my.cnf.d ]; then printf "[client]\nssl=0\n" > /etc/my.cnf.d/99-qa-no-ssl.cnf; fi'

echo "Running Pterodactyl database migrations and seeds..."
docker compose -f "$COMPOSE_FILE" "${ENV_ARGS[@]}" exec -T ptero-panel php artisan migrate --seed --force

PTERO_ADMIN_PASSWORD="${QA_PTERO_ADMIN_PASSWORD:-$(openssl rand -hex 16)}"

echo "Bootstrapping real Pterodactyl admin, location, node, allocations, egg, API key, and Wings config..."
if ! BOOTSTRAP_JSON=$(docker compose -f "$COMPOSE_FILE" "${ENV_ARGS[@]}" exec -T -e PTERO_ADMIN_PASSWORD="$PTERO_ADMIN_PASSWORD" ptero-panel php artisan tinker --execute='
use Pterodactyl\Models\User;
use Pterodactyl\Models\Location;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Allocation;
use Pterodactyl\Models\Nest;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\ApiKey;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

$admin = User::where("email", "qa-ptero-admin@petrodash.local")->first();
if (!$admin) {
    $admin = new User();
    $admin->uuid = (string) Str::uuid();
    $admin->email = "qa-ptero-admin@petrodash.local";
    $admin->username = "qapteroadmin";
    $admin->name_first = "QA";
    $admin->name_last = "Admin";
    $admin->password = Hash::make(getenv("PTERO_ADMIN_PASSWORD"));
    $admin->root_admin = true;
    $admin->language = "en";
    $admin->save();
}

$location = Location::where("short", "qa-loc")->first();
if (!$location) {
    $location = new Location();
    $location->short = "qa-loc";
    $location->long = "PetroDash QA Location";
    $location->save();
}

$node = Node::where("name", "qa-node")->first();
if (!$node) {
    $node = new Node();
    $node->uuid = (string) Str::uuid();
    $node->public = true;
    $node->name = "qa-node";
    $node->description = "Real QA Wings Node";
    $node->location_id = $location->id;
    $node->fqdn = "wings";
    $node->scheme = "http";
    $node->behind_proxy = false;
    $node->maintenance_mode = false;
    $node->memory = 4096;
    $node->memory_overallocate = 0;
    $node->disk = 20480;
    $node->disk_overallocate = 0;
    $node->upload_size = 100;
    $node->daemon_token_id = Str::random(16);
    $node->daemon_token = encrypt(Str::random(64));
    $node->daemonListen = 8080;
    $node->daemonSFTP = 2022;
    $node->daemonBase = "/var/lib/pterodactyl/volumes";
    $node->save();
}

for ($port = 25565; $port <= 25575; $port++) {
    $alloc = Allocation::where("node_id", $node->id)->where("ip", "0.0.0.0")->where("port", $port)->first();
    if (!$alloc) {
        $alloc = new Allocation();
        $alloc->node_id = $node->id;
        $alloc->ip = "0.0.0.0";
        $alloc->port = $port;
        $alloc->ip_alias = "127.0.0.1";
        $alloc->save();
    }
}

$nest = Nest::where("name", "QA Nest")->first();
if (!$nest) {
    $nest = new Nest();
    $nest->uuid = (string) Str::uuid();
    $nest->author = "qa@petrodash.local";
    $nest->name = "QA Nest";
    $nest->description = "Automated QA Nest";
    $nest->save();
}

$egg = Egg::where("nest_id", $nest->id)->where("name", "QA Alpine")->first();
if (!$egg) {
    $egg = new Egg();
    $egg->uuid = (string) Str::uuid();
    $egg->nest_id = $nest->id;
    $egg->author = "qa@petrodash.local";
    $egg->name = "QA Alpine";
    $egg->description = "Lightweight Alpine container for real E2E Wings tests";
    $egg->features = [];
    $egg->docker_images = ["Alpine 3.20" => "docker.io/library/alpine:3.20"];
    $egg->file_denylist = [];
    $egg->config_files = "{}";
    $egg->config_startup = "{\"done\":\"QA_READY\"}";
    $egg->config_logs = "{}";
    $egg->config_stop = "^^C";
    $egg->startup = "sh -c \"echo QA_READY; sleep 600\"";
    $egg->script_install = "#!/bin/sh\necho ready > /mnt/server/qa_ready.txt\n";
    $egg->script_entry = "sh";
    $egg->script_container = "docker.io/library/alpine:3.20";
    $egg->save();
}

ApiKey::where("memo", "PetroDash QA Key")->delete();
$plainToken = Str::random(ApiKey::KEY_LENGTH);
$apiKey = new ApiKey();
$apiKey->user_id = $admin->id;
$apiKey->key_type = ApiKey::TYPE_APPLICATION;
$apiKey->identifier = ApiKey::generateTokenIdentifier(ApiKey::TYPE_APPLICATION);
$apiKey->token = encrypt($plainToken);
$apiKey->memo = "PetroDash QA Key";
$apiKey->allowed_ips = [];
$apiKey->r_servers = 3;
$apiKey->r_nodes = 3;
$apiKey->r_allocations = 3;
$apiKey->r_users = 3;
$apiKey->r_locations = 3;
$apiKey->r_nests = 3;
$apiKey->r_eggs = 3;
$apiKey->r_database_hosts = 3;
$apiKey->r_server_databases = 3;
$apiKey->save();

ApiKey::where("memo", "PetroDash QA Client Key")->delete();
$plainClientToken = Str::random(ApiKey::KEY_LENGTH);
$clientApiKey = new ApiKey();
$clientApiKey->user_id = $admin->id;
$clientApiKey->key_type = ApiKey::TYPE_ACCOUNT;
$clientApiKey->identifier = ApiKey::generateTokenIdentifier(ApiKey::TYPE_ACCOUNT);
$clientApiKey->token = encrypt($plainClientToken);
$clientApiKey->memo = "PetroDash QA Client Key";
$clientApiKey->allowed_ips = [];
$clientApiKey->save();

$yaml = $node->getYamlConfiguration();
echo "QA_RESULT_JSON:" . json_encode([
    "apiKey" => $apiKey->identifier . $plainToken,
    "clientApiKey" => $clientApiKey->identifier . $plainClientToken,
    "locationId" => $location->id,
    "nestId" => $nest->id,
    "eggId" => $egg->id,
    "wingsConfig" => $yaml,
]) . "\n";
' 2>&1); then
  echo "Pterodactyl tinker bootstrap failed:" >&2
  printf '%s\n' "$BOOTSTRAP_JSON" >&2
  exit 1
fi

LINE=$(printf '%s\n' "$BOOTSTRAP_JSON" | grep '^QA_RESULT_JSON:' | tail -n 1 || true)
if [ -z "$LINE" ]; then
  echo "Failed to parse Pterodactyl bootstrap output:" >&2
  printf '%s\n' "$BOOTSTRAP_JSON" >&2
  exit 1
fi

PAYLOAD="${LINE#QA_RESULT_JSON:}"
PTERO_API_KEY=$(printf '%s' "$PAYLOAD" | jq -r '.apiKey')
PTERO_CLIENT_API_KEY=$(printf '%s' "$PAYLOAD" | jq -r '.clientApiKey')
PTERO_LOCATION_ID=$(printf '%s' "$PAYLOAD" | jq -r '.locationId')
PTERO_NEST_ID=$(printf '%s' "$PAYLOAD" | jq -r '.nestId')
PTERO_EGG_ID=$(printf '%s' "$PAYLOAD" | jq -r '.eggId')

printf '%s' "$PAYLOAD" | jq -r '.wingsConfig' | sed -e 's|remote: .*|remote: http://ptero-panel|' > /tmp/qa-wings-config.yml

node -e '
const fs = require("fs");
let y = fs.readFileSync("/tmp/qa-wings-config.yml", "utf8");
if (!/allowed_mounts:/.test(y)) {
  y += "\nallowed_mounts: []\n";
}
if (!/network:/.test(y)) {
  y += "\ndocker:\n  network:\n    name: pterodactyl_nw\n    interface: 172.29.0.1\n";
}
fs.writeFileSync("/tmp/qa-wings-config.yml", y, "utf8");
'
if [ "$(id -u)" -eq 0 ]; then
  mv -f /tmp/qa-wings-config.yml "$WINGS_CONFIG_DIR/config.yml"
else
  sudo mv -f /tmp/qa-wings-config.yml "$WINGS_CONFIG_DIR/config.yml"
fi

{
  echo "PTERO_APP_API_KEY=${PTERO_API_KEY}"
  echo "PTERO_CLIENT_API_KEY=${PTERO_CLIENT_API_KEY}"
  echo "PTERO_LOCATION_ID=${PTERO_LOCATION_ID}"
  echo "PTERO_NEST_ID=${PTERO_NEST_ID}"
  echo "PTERO_EGG_ID=${PTERO_EGG_ID}"
} >> "$OUT_ENV"

if [ -n "${GITHUB_ENV:-}" ]; then
  {
    echo "PTERO_APP_API_KEY=${PTERO_API_KEY}"
    echo "PTERO_CLIENT_API_KEY=${PTERO_CLIENT_API_KEY}"
    echo "PTERO_LOCATION_ID=${PTERO_LOCATION_ID}"
    echo "PTERO_NEST_ID=${PTERO_NEST_ID}"
    echo "PTERO_EGG_ID=${PTERO_EGG_ID}"
  } >> "$GITHUB_ENV"
fi

echo "Pterodactyl bootstrap complete (location=${PTERO_LOCATION_ID}, nest=${PTERO_NEST_ID}, egg=${PTERO_EGG_ID})."
