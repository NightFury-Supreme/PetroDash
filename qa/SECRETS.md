# PetroDash Full QA GitHub Secrets & Domain Guide

The zero-mock QA workflow (`.github/workflows/full-e2e.yml`) always boots real:
- Pterodactyl Panel (`ghcr.io/pterodactyl/panel`) + MariaDB 10.11 + Redis 7
- Pterodactyl Wings (`ghcr.io/pterodactyl/wings`) with a real Alpine egg
- MongoDB 7 replica set (`rs0`), Redis 7, Mailpit real SMTP
- PetroDash backend + frontend built from the commit being tested
- Installer checks (`bash -n`, `shellcheck`, `docker compose config`, `nginx -t`, `createAdmin.js`)
- Playwright Chromium E2E across auth, member, admin, 6 locales (`ar` RTL), Light/Dark/System themes, and rate-limit recovery

External third-party integrations (PayPal webhooks, Discord/Google OAuth, Linkvertise) run **automatically when you add their optional GitHub Secrets**, and are honestly marked `SKIP` otherwise.

## Using Your Domain (Required for Live PayPal Webhooks & OAuth Callbacks)

### Option A — Cloudflare Tunnel (Recommended for GitHub Actions, Single Domain)
1. In Cloudflare Zero Trust, create a Tunnel and copy **only the token** (`eyJ...`, after `service install `). Do **not** install it as a service on your PC — GitHub Actions runs `cloudflared` temporarily during QA.
2. Add **3 Published Application routes** on the **same hostname** (in this exact order, most specific first):
   - `qa.yourdomain.com`, Path `^/api(/|$)` -> `http://127.0.0.1:4000`
   - `qa.yourdomain.com`, Path `^/cdn(/|$)` -> `http://127.0.0.1:4000`
   - `qa.yourdomain.com`, Path *(empty)* -> `http://127.0.0.1:3000`
3. Add these GitHub repository secrets (**Settings -> Secrets and variables -> Actions**):
   - `CLOUDFLARE_TUNNEL_TOKEN` = your tunnel token (`eyJ...` only)
   - `QA_PUBLIC_URL` = `https://qa.yourdomain.com`
   - `QA_PUBLIC_API_URL` = `https://qa.yourdomain.com`
4. GitHub Actions automatically connects `cloudflared` during the QA run so PayPal Sandbox webhooks, OAuth callbacks, and Playwright all use the same HTTPS domain.

### Option B — Permanent Staging Subdomain (VPS)
Point DNS `A` records on your domain to a dedicated staging VPS:
- `qa.yourdomain.com` -> PetroDash frontend/backend (Nginx + Let's Encrypt via `pterodash.sh`)
- `panel-qa.yourdomain.com` -> Staging Pterodactyl Panel
- `wings-qa.yourdomain.com` -> Staging Wings daemon (`:8080` / `:2022`)

## Optional GitHub Secrets Table

| Secret Name | Where to Get It | Notes / URLs to Configure |
| --- | --- | --- |
| `CLOUDFLARE_TUNNEL_TOKEN` | Cloudflare Zero Trust -> Networks -> Tunnels | Routes HTTPS traffic on your domain to the CI runner |
| `QA_PUBLIC_URL` | Your domain | e.g. `https://qa.yourdomain.com` |
| `QA_PUBLIC_API_URL` | Your domain | e.g. `https://qa-api.yourdomain.com` |
| `PAYPAL_MODE` | `sandbox` or `live` | Always use `sandbox` for QA |
| `PAYPAL_CLIENT_ID` | developer.paypal.com -> Apps & Credentials (Sandbox) | Sandbox REST app client ID |
| `PAYPAL_CLIENT_SECRET` | developer.paypal.com -> Apps & Credentials (Sandbox) | Sandbox REST app secret |
| `PAYPAL_WEBHOOK_ID` | developer.paypal.com -> Webhooks | Webhook URL: `https://qa.yourdomain.com/api/paypal/webhook` |
| `DISCORD_CLIENT_ID` | discord.com/developers/applications -> OAuth2 | Redirect URL: `https://qa.yourdomain.com/api/oauth/discord/callback` |
| `DISCORD_CLIENT_SECRET` | discord.com/developers/applications -> OAuth2 | Match client ID |
| `GOOGLE_CLIENT_ID` | console.cloud.google.com -> Credentials -> OAuth 2.0 | Redirect URI: `https://qa.yourdomain.com/api/oauth/google/callback` |
| `GOOGLE_CLIENT_SECRET` | console.cloud.google.com -> Credentials -> OAuth 2.0 | Match client ID |
| `LINKVERTISE_TOKEN` | Linkvertise publisher dashboard -> Anti-Bypass | Anti-bypass verification token |
| `LINKVERTISE_URL` | Linkvertise publisher dashboard -> Links | Full Linkvertise link URL (`https://link-center.net/...`) |

## Release Gating Behavior

- Pushing a `release: vX.Y.Z` commit to `main` (or pushing a `v*` tag / running `Release` manually) now runs **`.github/workflows/full-e2e.yml` FIRST**.
- Docker images (`ghcr.io/...`) and the GitHub Release are published **only after** `full-e2e.yml` succeeds.
