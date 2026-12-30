# PteroDash Installation & Management Guide

## ⚡ Install

To install PteroDash, run this command as `root` (or with `sudo`):

```bash
bash <(curl -s https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main/pterodash.sh)
```

Choose **Option `[1] Install PteroDash`** from the interactive menu.

---

## 💡 Life-Long Management (`pterodash` command)

To control and manage PteroDash anytime, run:

```bash
pterodash
```

Or if you are inside the project directory:
```bash
sudo ./pterodash.sh
```

---

## 📋 System Requirements

| Requirement | Minimum | Recommended |
| :--- | :--- | :--- |
| **Operating System** | Ubuntu 20.04 / 22.04 / 24.04 LTS, Debian 11 / 12, or WSL2 | Ubuntu 22.04 LTS |
| **CPU** | 1 vCPU / Core | 2+ vCPU Cores |
| **RAM** | 2 GB | 4 GB |
| **Disk Space** | 10 GB SSD | 20+ GB SSD |
| **Network** | Ports `80` (HTTP) and `443` (HTTPS) open | Domain with DNS `A` record pointing to server IP |

---

## 🛠️ Installer Step-by-Step Overview

When running Option `[1]`, the installer automatically guides you through 6 steps:

1. **Prerequisites & Environment Setup**:
   - Detects if Docker and Docker Compose are installed; automatically installs and enables them if missing.
2. **Domain & Pterodactyl Configuration**:
   - **Dashboard Domain**: Your public domain (e.g. `dashboard.yourdomain.com`) or local domain (e.g. `dashboard.local`).
   - **Pterodactyl Panel URL**: Your panel URL (e.g. `https://panel.yourdomain.com` or `http://localhost:8080`). Slashes and protocols are automatically formatted.
   - **Pterodactyl Application API Key**: Your Application API token starting with `ptla_`.
   - **Pterodactyl Admin Client API Key**: Your root-admin Account/Client API token starting with `ptlc_` (`PTERO_CLIENT_API_KEY`). Required, the same way as the Application API key, for live server console, file manager, backups, databases, schedules, startup, allocations, and subusers.
3. **Initial Administrator Account**:
   - Enter your Admin Email, Username, and secure password (password input is securely masked with `*`).
4. **SSL Certificate Setup**:
   - Select your desired SSL mode:
     - `[1] Let's Encrypt SSL`: Free, auto-renewing certificate (requires a public domain pointing to your server IP).
     - `[2] Self-Signed SSL`: Instant HTTPS certificate (ideal for local testing, WSL, or IP access).
     - `[3] None / HTTP only`: Standard port 80 HTTP (ideal for local development or external reverse proxies).
5. **Writing Environment & Launching Containers**:
   - Generates cryptographically secure 256-bit secrets for MongoDB and JWT.
   - Creates the production `.env` file.
   - Automatically pulls pre-built Docker images from GitHub Container Registry (GHCR) and launches MongoDB, Redis, Backend, and Frontend containers in seconds.
6. **Admin Provisioning & Host Nginx Setup**:
   - Automatically provisions your Administrator account with full admin privileges in the database.
   - Installs and configures host Nginx as a reverse proxy, linking port 80/443 to the Docker services.
   - Automatically opens firewall ports (UFW) if enabled.
   - Installs and starts the **host updater service** (`pterodash-updater`) when systemd is available, enabling one-click and automatic updates from **Admin → Settings → System Updates**.

---

## 🎛️ Management Suite

You can re-run `pterodash` (or `sudo ./pterodash.sh`) at any time to access the full suite of management tools:

```bash
pterodash
```

| Option | Action | Description |
| :--- | :--- | :--- |
| **`[1]`** | **Install PteroDash** | Full interactive installation pulling pre-built GHCR images in seconds. |
| **`[2]`** | **Update PteroDash** | Fetches fresh `scripts/update.sh` from GitHub, resolves the latest release tag, pulls its `docker-compose.yml`, `.env.example`, and images, auto-adds new optional/defaulted `.env` keys (only prompting for missing/invalid required values) before restarting, checks backend + frontend health (rolls back on failure), and refreshes the host updater scripts. |
| **`[3]`** | **Create or Reset Admin Account** | Prompts for email/username/password to instantly promote an existing user or create a new admin. |
| **`[4]`** | **Configure / Reconfigure Nginx & SSL** | Switch domains or change SSL modes (Let's Encrypt, Self-Signed, or HTTP only) with zero downtime. |
| **`[5]`** | **Service Management** | Start, stop, restart, view live container logs, or run health checks. |
| **`[6]`** | **Uninstall PteroDash** | Safely stops containers, deletes Docker volumes, and removes Nginx configurations (including the host updater service). |
| **`[7]`** | **Repair PteroDash** | Fetches fresh `scripts/repair.sh` from GitHub and reinstalls the **currently installed version** (from `DOCKER_IMAGE_TAG` or container metadata/image tag; prompts if undetected instead of pulling `latest`) along with matching `docker-compose.yml`, auto-added missing `.env` keys, and the `pterodash-updater` systemd service while keeping your database and uploaded files safe. |

---

## System Updates & Auto-Update

**Admin → Settings → System Updates** lets an administrator check GitHub for a newer release, update with one click, and enable automatic updates.

### How it works

- The backend queues update requests in a shared `./updater-data` directory mounted into the backend container (`UPDATER_STATE_DIR=/app/updater-data`). The Docker socket is **never** exposed to application containers.
- A host-side worker (`pterodash-updater.service`, running `/var/www/pterodash/pterodash.sh --updater-daemon` as root on the Docker host) watches that directory. It validates that the requested version matches the latest GitHub release, fetches the latest Compose file, pulls the pinned `ghcr.io/nightfury-supreme/pterodash-{backend,frontend}:<version>` images, recreates **backend** and **frontend** only, and waits for `http://127.0.0.1:4000/api/health` to report `ok`.
- **MongoDB and Redis containers and volumes are never touched.** The existing `.env` secrets are preserved, `docker-compose.yml` is backed up to `docker-compose.yml.bak` before replacement, and `.env` stays mode `600`.
- Update progress, live step, errors and recent log output are written to `./updater-data/status.json` and shown in the dashboard while the page polls. The backend restart during an update is expected; polling resumes automatically.
- The host worker writes a heartbeat (`worker.json`). If it is offline, the dashboard shows a warning and disables one-click updates; the manual `pterodash` → **2** update path still works.

### Automatic updates

- Enable **Automatic updates** in **Admin → Settings → System Updates**. PteroDash checks for a new release every **6 hours after the last check** (whether automatic or manual). Settings are stored in MongoDB (`Settings.updates`), so they survive restarts and updates.
- A background job runs every 5 minutes and checks when 6 hours have passed since the last check. When the host updater is online, no update is already queued/running, and GitHub reports a newer release, it queues the update with source `auto`. Last check and last automatic update details are shown in the dashboard.
- Automatic updates work without a browser open, as long as the backend containers and the `pterodash-updater` service are running.

### Upgrading existing installs (one-time activation)

Run the latest installer command once:

```bash
bash <(curl -s https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main/pterodash.sh)
```

1. Choose **`[2] Update PteroDash`** (or **`[7] Repair PteroDash`** to reinstall the currently installed version's frontend, backend, Compose file, and host updater without deleting your data). Running `pterodash` fetches the latest modular scripts under `scripts/` (`common.sh`, `version.sh`, `env.sh`, `sync.sh`, `nginx.sh`, `install.sh`, `update.sh`, `repair.sh`, `updater.sh`, `manage.sh`) from GitHub. During update/repair, it auto-generates missing internal secrets and auto-adds missing optional/defaulted `.env.example` variables without prompting, only asks for truly missing/invalid required keys (`PTERO_APP_API_KEY`, `PTERO_CLIENT_API_KEY`, `PTERO_BASE_URL`, `FRONTEND_URL`, `MONGODB_URI`, or unpopulated `${VAR:?}` Compose keys) after pulling images and before restarting containers, checks backend and frontend health with automatic rollback on failure, and refreshes `/var/www/pterodash/pterodash.sh`, `/var/www/pterodash/scripts/`, and `pterodash-updater.service`.
2. Verify the service is active: `systemctl status pterodash-updater`.
3. Open **Admin → Settings → System Updates** — when healthy, the updater status banner stays hidden and one-click/automatic updates work normally. If it ever shows a red error banner, run `pterodash` in your terminal and choose **`[7] Repair PteroDash`**.

> The host updater requires Linux with systemd and Docker Compose. On hosts without systemd (for example some WSL setups), the service cannot be installed; use `pterodash` → **2** to update manually. The dashboard will show the worker as offline and display manual update instructions.

### Managing the updater service

```bash
# Status
systemctl status pterodash-updater

# Live worker logs
journalctl -u pterodash-updater -f

# Restart / repair (or use: pterodash -> [7] Repair PteroDash)
systemctl restart pterodash-updater

# Shared state directory (owned by 1001:1001, mode 775)
ls -la /var/www/pterodash/updater-data
```

If an update fails, the dashboard shows the failed step, error message and a short log tail. The previous containers keep running unless the failure happened after recreation; in that case check `docker compose logs backend frontend`, fix the issue, and re-run **Admin → Settings → System Updates** or `pterodash` → **2**. A stale `processing.json` left by a host reboot/service restart is automatically converted to a clear failed status the next time the worker starts.

---

## Updating to 2.2.0

Run this command to fetch the latest installer and choose **`[2] Update PteroDash`** (or **`[7] Repair PteroDash`** to reinstall your currently installed version's frontend, backend, and host updater):

```bash
bash <(curl -s https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main/pterodash.sh)
```

Keep your existing MongoDB and Redis volumes. **`[2] Update PteroDash`** resolves the latest GitHub release tag, updates `DOCKER_IMAGE_TAG`, and adds new defaulted variables to `.env` automatically without overwriting your secrets.

- **Required production settings**: `docker-compose.yml` now strictly requires both `SETTINGS_ENCRYPTION_KEY` (64 hex chars or at least 32 chars) and `FRONTEND_URL`. The backend fails fast at startup in production if `SETTINGS_ENCRYPTION_KEY` is missing or invalid, or if `TRUST_PROXY` uses an unsafe permissive value (`true`, `yes`, `on`, `all`, or `*`).
- **MongoDB replica set (`rs0`)**: Required for transactional account deletion (configured automatically in `docker-compose.yml`).
- **New Redis & traffic-surge defaults**: Redis now enforces `--maxmemory` (controlled by `REDIS_MAXMEMORY`, default `256mb`) with `--maxmemory-policy volatile-lru`. Compose also forwards `TRUST_PROXY` (default `1`) and Pterodactyl connection-pool and rate-limiter settings (`PTERO_MAX_SOCKETS`, `PTERO_MAX_FREE_SOCKETS`, `PTERO_APP_*`, `PTERO_CLIENT_*`, `PTERO_BG_*`).
- **Email verification toggle**: Controlled from **Admin → Settings** (`Settings.auth.emailVerification`, defaults to disabled).
- **Major v2.2.0 highlights**: 18 supported languages with faster route-scoped loading, dedicated `staff` role, customizable multi-language Legal pages (`/terms` and `/privacy`), AdSense consent banner and withdrawal control, expanded email notifications (58 templates) with renewal/low-balance reminder job, unified live username availability checks, suspended server auto-purge and confirmed manual force purge under **Admin → Servers**, mandatory Linkvertise anti-bypass verification (token required to enable Linkvertise), grouped Admin Settings navigation, shareable `?tab=` links across tabbed pages, smoother drawer animations, desktop/mobile responsive and accessibility improvements, and traffic-surge hardening.

---

## Updating to 2.1.0

Run this command to fetch the latest installer and choose **`[2] Update PteroDash`** (or **`[7] Repair PteroDash`** to reinstall your currently installed version's frontend, backend, and host updater):

```bash
bash <(curl -s https://raw.githubusercontent.com/NightFury-Supreme/PetroDash/main/pterodash.sh)
```

Keep the existing MongoDB and Redis volumes. **`[2] Update PteroDash`** resolves the latest GitHub release tag and updates `DOCKER_IMAGE_TAG` automatically.

- **Security requirement**: Set `SETTINGS_ENCRYPTION_KEY` (64 hex chars) in `.env` for production deployments (`pterodash` generates it automatically on install/update/repair). Re-encrypt any secrets previously stored under a fallback key before rotating keys.
- **Required Panel API keys**: Both `PTERO_APP_API_KEY` (`ptla_...`) and `PTERO_CLIENT_API_KEY` (`ptlc_...`) are required and validated at backend startup.
- **New features**: Razorpay checkout & webhooks, Multi-Currency/FX pricing, PayPal & Razorpay recurring subscriptions, multi-server Discord Earn rewards, Google/Discord account linking, admin server renewal, and dedicated server status pages.
- **Docker Compose port & Redis environment variables**:
  - `MONGO_HOST_PORT` (default `27018`): Host port mapped to MongoDB container port `27017`.
  - `REDIS_HOST_PORT` (default `6380`): Host port mapped to Redis container port `6379`.
  - `REDIS_URL` (default `redis://:${REDIS_PASSWORD}@redis:6379` in Compose): Redis connection URL used by the backend for caching, sessions, distributed locks, rate limiting, and real-time events.
- **Payment gateway settings**: Configure PayPal and Razorpay mode and credentials directly in **Admin → Settings** (no `.env` entries required for standard installs).

---

## Environment Variables Reference

### Core, Database & Docker Compose

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `DOCKER_IMAGE_TAG` | `latest` | Image version tag used by `docker-compose.yml` |
| `NODE_ENV` | `production` | Runtime environment mode |
| `PORT` | `4000` | Backend HTTP/WebSocket port |
| `MONGO_INITDB_ROOT_USERNAME` | `admin` | MongoDB root username (Compose) |
| `MONGO_INITDB_ROOT_PASSWORD` | required | MongoDB root password (Compose) |
| `MONGO_INITDB_DATABASE` | `pterodash` | Initial MongoDB database name (Compose) |
| `MONGO_HOST_PORT` | `27018` | Host port mapped to MongoDB `27017` |
| `MONGODB_URI` | required | MongoDB connection URI (`replicaSet=rs0` required) |
| `REDIS_PASSWORD` | required | Redis password (Compose) |
| `REDIS_HOST_PORT` | `6380` | Host port mapped to Redis `6379` |
| `REDIS_MAXMEMORY` | `256mb` | Redis memory cap with `volatile-lru` policy |
| `REDIS_URL` | required (Compose auto-fills) | Backend Redis URL for cache, locks, rate limits, and pub/sub |
| `UPDATER_STATE_DIR` | `./updater-data` | Shared updater directory (`/app/updater-data` in Compose) |

### Security, URLs & Networking

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `JWT_SECRET` | required | At least 32 characters |
| `SETTINGS_ENCRYPTION_KEY` | required in production | Separate 64-hex-char secret (or `>= 32` chars) encrypting stored keys and 2FA secrets |
| `FRONTEND_URL` | required | Public dashboard URL (`http://` or `https://`) |
| `API_URL` | `FRONTEND_URL` | Public backend API base URL |
| `INTERNAL_API_URL` | `http://backend:4000` | Internal backend URL for Next.js rewrites (`http://127.0.0.1:4000` locally) |
| `NEXT_PUBLIC_API_BASE` | empty | Optional explicit API base for browser requests |
| `NEXT_PUBLIC_WS_BASE` | empty | Optional build-time WebSocket base for non-Docker source builds (prebuilt GHCR images and the default `frontend/Dockerfile` do not accept it as a build arg and derive WS from `NEXT_PUBLIC_API_BASE` or browser origin) |
| `ALLOWED_ORIGINS` | empty | Comma-separated extra CORS/WebSocket origins for backend |
| `ALLOWED_DEV_ORIGINS` | `localhost:3000` | Comma-separated Next.js dev origins |
| `TRUST_PROXY` | `1` | Hop count (`0`-`10`, where `0` disables), `loopback`/`linklocal`/`uniquelocal`, `false`/`off`, or comma-separated IP/CIDR list (`true`, `yes`, `on`, `all`, `*` are rejected) |
| `PING_ALLOWED_HOSTS` | empty | Optional comma-separated exact hostnames allowed for internal node pings (e.g. `wings`) |

### Pterodactyl API & Connection Pool Tuning

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `PTERO_BASE_URL` | required | Pterodactyl Panel base URL |
| `PTERO_APP_API_KEY` | required | Application API key (`ptla_...`) |
| `PTERO_CLIENT_API_KEY` | required | Root-admin Client API key (`ptlc_...`) |
| `PTERO_MAX_SOCKETS` | `64` | Max concurrent keep-alive sockets to Panel |
| `PTERO_MAX_FREE_SOCKETS` | `16` | Max idle keep-alive sockets kept open |
| `PTERO_APP_CAPACITY` / `PTERO_APP_REFILL_RATE` | `180` / `3` | Application API token bucket capacity & tokens/sec |
| `PTERO_CLIENT_CAPACITY` / `PTERO_CLIENT_REFILL_RATE` | `240` / `4` | Client API token bucket capacity & tokens/sec |
| `PTERO_BG_CAPACITY` / `PTERO_BG_REFILL_RATE` | `60` / `1` | Background worker Client API bucket capacity & tokens/sec |

### Rate Limits, SSE & WebSocket Caps

| Variable | Default | Notes |
| :--- | :--- | :--- |
| `API_RATE_MAX` / `API_RATE_WINDOW_MS` | `500` / `900000` | Global `/api` rate limit per key and window (ms) |
| `CDN_RATE_MAX` / `CDN_RATE_WINDOW_MS` | `600` / `900000` | `/cdn` rate limit per IP and window (ms) |
| `SSE_SERVER_MAX_PER_USER` / `SSE_SERVER_MAX_GLOBAL` | `5` / `500` | Server event stream caps |
| `SSE_STATUS_MAX_PER_IP` / `SSE_STATUS_MAX_GLOBAL` | `5` / `500` | Public status stream caps |
| `SSE_TICKET_MAX_PER_USER` / `SSE_TICKET_MAX_GLOBAL` | `5` / `500` | Ticket stream caps |
| `WS_MAX_PER_USER` / `WS_MAX_PER_SERVER` / `WS_MAX_GLOBAL` | `5` / `20` / `500` | Live console WebSocket caps |
| `WS_MAX_BUFFERED_BYTES` | `1048576` | Per-socket backpressure threshold (bytes; min `65536`) |

Note: Payment gateway credentials/modes (`PayPal`, `Razorpay`) and referral reward amounts are configured directly inside Admin Settings rather than environment variables. `backend/src/utils/createAdmin.js` also reads one-off CLI variables `ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FIRST_NAME`, `ADMIN_LAST_NAME`, and `ENV_PATH`. Legacy fallback aliases `MONGO_URI`, `APP_URL`, `BACKEND_URL`, and `PTERODACTYL_URL` are still read if their primary counterparts are unset.

---

## 🔒 How to Add and Manage SSL

### Option A: Let's Encrypt SSL (Public Domain)

If your domain (e.g. `dashboard.example.com`) has a DNS `A` record pointing to your server's public IP:

1. In the installer, select **`[1] Let's Encrypt SSL`**.
2. Enter your email address for certificate renewal notices.
3. Certbot will obtain and configure the certificate automatically.

**Renewal**: Certbot installs a systemd timer that renews your certificate automatically. To test renewal manually:
```bash
sudo certbot renew --dry-run
```

---

### Option B: Self-Signed SSL (Local Testing / WSL / IP)

If you are running on a local testing environment, WSL, or an internal network:

1. In the installer, select **`[2] Self-Signed SSL`**.
2. The installer generates an RSA-2048 certificate at `/etc/ssl/pterodash/selfsigned.crt`.
3. When you open `https://your-domain` in your browser:
   - Click **Advanced**.
   - Click **Proceed to ... (unsafe)** to accept the local certificate.

---

### Option C: Reconfiguring SSL Anytime

To switch between HTTP and HTTPS or update your SSL certificate:
```bash
pterodash
# Select Option [4] Configure / Reconfigure Nginx & SSL
```

---

## 🌐 How to Edit Nginx Configuration

PteroDash manages its host reverse proxy configuration at:
`/etc/nginx/sites-available/pterodash.conf`

To open and edit the configuration:
```bash
sudo nano /etc/nginx/sites-available/pterodash.conf
```

### Key Settings to Customize:

1. **Change Domain Name (`server_name`)**:
   ```nginx
   server_name dashboard.yourdomain.com;
   ```

2. **Adjust File Upload Limits (`client_max_body_size`)**:
   Default is `10M` (allows uploads up to 10MB for avatars and egg icons). To allow larger files:
   ```nginx
   client_max_body_size 50M;
   ```

3. **Custom SSL Certificate Paths**:
   If you have custom SSL certificates from your registrar or Cloudflare:
   ```nginx
   ssl_certificate /path/to/fullchain.pem;
   ssl_certificate_key /path/to/privkey.pem;
   ```

4. **Test and Apply Configuration**:
   Always test your Nginx configuration syntax before reloading:
   ```bash
   sudo nginx -t
   sudo systemctl reload nginx
   ```
   *(On WSL: `sudo service nginx reload`)*

5. **Direct WebSocket Console Proxying (Optional)**:
   For high-traffic non-Docker source builds, set `NEXT_PUBLIC_WS_BASE` (for example `wss://api.yourdomain.com`) at frontend build time so live server console connections route directly to the backend WebSocket endpoint instead of traversing the Next.js proxy (the default `frontend/Dockerfile` does not currently declare `ARG NEXT_PUBLIC_WS_BASE`, so add it if using a custom Docker build). Ensure your reverse proxy forwards `Upgrade` and `Connection: upgrade` headers for `/api/servers/*/ws` and `/api/admin/servers/*/ws`.

---

## 💻 Manual Container & Service Commands

All containers can also be managed directly using Docker Compose:

```bash
# View running containers and health status
sudo docker compose ps

# View live consolidated logs
sudo docker compose logs -f

# View logs for a specific service
sudo docker compose logs -f backend
sudo docker compose logs -f frontend

# Restart all containers
sudo docker compose restart

# Pull latest images and restart containers
sudo docker compose pull
sudo docker compose up -d --force-recreate
```

---

## ❓ Troubleshooting & FAQ

### 1. `ERR_CONNECTION_REFUSED` when signing in
- **Cause**: Nginx is not running or the frontend is requesting `https` when Nginx is only listening on `http` (port 80).
- **Fix**: Run `pterodash` (or `sudo ./pterodash.sh`), select **`[4] Configure / Reconfigure Nginx & SSL`**, and match your SSL setting with your domain.

### 2. Pterodactyl Panel Connection Errors
- Ensure your Pterodactyl Panel URL in `.env` includes the protocol (`http://` or `https://`).
- Verify that `PTERO_APP_API_KEY` is an **Application API Key** (`ptla_...`) created under Pterodactyl Admin (`/admin/api`).
- `PTERO_CLIENT_API_KEY` is required. Set it to a root-admin **Client/Account API Key** (`ptlc_...`) created under `/account/api`. Install `[1]`, update `[2]`, and repair `[7]` prompt until a valid key is entered.

### 3. Check Service Health
```bash
curl -I http://127.0.0.1:4000/api/health
curl -I http://127.0.0.1:3000/
```
Both endpoints should return `HTTP 200 OK`.
