#!/usr/bin/env bash

install_docker_if_missing() {
    if ! command -v docker &>/dev/null; then
        echo -e "${YELLOW}[INFO] Installing Docker...${NC}"
        apt-get update && apt-get install -y docker.io 2>/dev/null || {
            curl -fsSL https://get.docker.com -o /tmp/get-docker.sh && sh /tmp/get-docker.sh
            rm -f /tmp/get-docker.sh
        }
        systemctl enable --now docker
    fi

    if ! docker compose version &>/dev/null && ! command -v docker-compose &>/dev/null; then
        echo -e "${YELLOW}[INFO] Installing Docker Compose plugin...${NC}"
        apt-get update && apt-get install -y docker-compose-plugin 2>/dev/null || true
    fi

    if docker compose version >/dev/null 2>&1; then
        COMPOSE_CMD="docker compose"
    elif command -v docker-compose >/dev/null 2>&1; then
        COMPOSE_CMD="docker-compose"
    else
        echo -e "${RED}[ERROR] Docker Compose installation failed.${NC}"
        exit 1
    fi
    echo -e "${GREEN}[OK] Docker & Docker Compose ready.${NC}"
}

install_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${BOLD}${CYAN}>>> Step 1/6: Prerequisites & Environment Setup${NC}\n"
    install_docker_if_missing

    echo -e "\n${BOLD}${CYAN}>>> Step 2/6: Domain & Pterodactyl Configuration${NC}\n"
    read -rp "Enter your Dashboard Domain (e.g., dashboard.yourdomain.com): " DOMAIN
    DOMAIN=$(normalize_domain "$DOMAIN")
    if [ -z "$DOMAIN" ] || ! validate_domain "$DOMAIN"; then
        echo -e "${RED}[ERROR] Please enter a valid domain name or IPv4 address.${NC}"
        return 1
    fi

    read -rp "Enter your Pterodactyl Panel URL (e.g., https://panel.yourdomain.com): " PTERO_URL
    PTERO_URL=$(normalize_url_value "$PTERO_URL")

    read -rp "Enter your Pterodactyl Application API Key (ptla_...): " PTERO_KEY
    PTERO_KEY="${PTERO_KEY//[[:space:]]/}"
    while ! validate_ptero_app_key "$PTERO_KEY"; do
        echo -e "${RED}[ERROR] Application API Key must be non-empty and start with ptla_.${NC}"
        read -rp "Enter your Pterodactyl Application API Key (ptla_...): " PTERO_KEY
        PTERO_KEY="${PTERO_KEY//[[:space:]]/}"
    done

    read -rp "Enter your Root-Admin Client API Key (ptlc_...): " PTERO_CLIENT_KEY
    PTERO_CLIENT_KEY="${PTERO_CLIENT_KEY//[[:space:]]/}"
    while ! validate_ptero_client_key "$PTERO_CLIENT_KEY"; do
        echo -e "${RED}[ERROR] Client API Key must be non-empty and start with ptlc_ (not ptla_).${NC}"
        read -rp "Enter your Root-Admin Client API Key (ptlc_...): " PTERO_CLIENT_KEY
        PTERO_CLIENT_KEY="${PTERO_CLIENT_KEY//[[:space:]]/}"
    done

    echo -e "\n${BOLD}${CYAN}>>> Step 3/6: Initial Administrator Account${NC}\n"
    read -rp "Admin Email (e.g., admin@${DOMAIN}): " ADMIN_EMAIL
    ADMIN_EMAIL="${ADMIN_EMAIL//[[:space:]]/}"
    read -rp "Admin Username (e.g., admin): " ADMIN_USERNAME
    ADMIN_USERNAME="${ADMIN_USERNAME//[[:space:]]/}"
    read_masked_password "Admin Password: "

    echo -e "\n${BOLD}${CYAN}>>> Step 4/6: SSL Certificate Setup${NC}\n"
    echo -e "Choose an SSL option:"
    echo -e "  [1] Let's Encrypt SSL (Free, auto-renewing - requires public domain pointing to server)"
    echo -e "  [2] Self-Signed SSL (Instant HTTPS - ideal for local testing, WSL, or IP access)"
    echo -e "  [3] None / HTTP only (Port 80 - ideal for localhost or behind an external proxy)"
    read -rp "Select option [1-3] (Default 1): " SSL_OPT
    SSL_OPT=${SSL_OPT:-1}

    SSL_MODE="none"
    PROTOCOL="http"
    SSL_EMAIL=""

    case "$SSL_OPT" in
        1)
            SSL_MODE="letsencrypt"
            PROTOCOL="https"
            read -rp "Enter Email for Let's Encrypt renewal notices: " SSL_EMAIL
            SSL_EMAIL=${SSL_EMAIL:-$ADMIN_EMAIL}
            ;;
        2)
            SSL_MODE="selfsigned"
            PROTOCOL="https"
            ;;
        *)
            SSL_MODE="none"
            PROTOCOL="http"
            ;;
    esac

    echo -e "\n${BOLD}${CYAN}>>> Step 5/6: Writing Environment & Launching Containers${NC}\n"
    MONGO_PASS=$(openssl rand -hex 24)
    REDIS_PASS=$(openssl rand -hex 24)
    JWT_SECRET=$(openssl rand -hex 32)
    SETTINGS_ENCRYPTION_KEY=$(openssl rand -hex 32)

    (
        umask 077
        cat > .env << ENVEOF
MONGO_INITDB_ROOT_USERNAME=admin
MONGO_INITDB_ROOT_PASSWORD=${MONGO_PASS}
MONGO_INITDB_DATABASE=pterodash
MONGO_HOST_PORT=27018
MONGODB_URI=mongodb://admin:${MONGO_PASS}@mongodb:27017/pterodash?authSource=admin&replicaSet=rs0
JWT_SECRET=${JWT_SECRET}
SETTINGS_ENCRYPTION_KEY=${SETTINGS_ENCRYPTION_KEY}
PTERO_BASE_URL=${PTERO_URL}
PTERO_APP_API_KEY=${PTERO_KEY}
PTERO_CLIENT_API_KEY=${PTERO_CLIENT_KEY}
FRONTEND_URL=${PROTOCOL}://${DOMAIN}
API_URL=${PROTOCOL}://${DOMAIN}
INTERNAL_API_URL=http://backend:4000
NEXT_PUBLIC_API_BASE=
ALLOWED_DEV_ORIGINS=localhost:3000
NODE_ENV=production
PORT=4000
REDIS_PASSWORD=${REDIS_PASS}
REDIS_HOST_PORT=6380
REDIS_URL=redis://:${REDIS_PASS}@redis:6379
ENVEOF
    )
    chmod 600 .env
    ensure_updater_state_dir

    echo -e "${GREEN}[OK] .env configuration generated (mode 600).${NC}"
    docker rm -f pterodash-backend pterodash-frontend pterodash-nginx 2>/dev/null || true
    $COMPOSE_CMD pull
    $COMPOSE_CMD up -d --force-recreate

    echo -e "${YELLOW}[INFO] Waiting for backend service to become ready...${NC}"
    local backend_ready=0
    for _ in {1..30}; do
        if curl -fsS http://127.0.0.1:4000/api/health 2>/dev/null | grep -q "ok"; then
            echo -e "${GREEN}[OK] Backend and database are ready.${NC}"
            backend_ready=1
            break
        fi
        sleep 2
    done
    if [ "$backend_ready" -ne 1 ]; then
        echo -e "${RED}[ERROR] Backend did not report healthy in time. Check logs with '$COMPOSE_CMD logs backend'.${NC}"
        return 1
    fi

    echo -e "\n${BOLD}${CYAN}>>> Step 6/6: Creating Administrator Account${NC}\n"
    if ! run_create_admin "$ADMIN_EMAIL" "$ADMIN_USERNAME" "$ADMIN_PASSWORD"; then
        echo -e "${YELLOW}[WARN] Admin user creation script will retry...${NC}"
        sleep 3
        run_create_admin "$ADMIN_EMAIL" "$ADMIN_USERNAME" "$ADMIN_PASSWORD"
    fi

    setup_nginx_and_ssl "$DOMAIN" "$SSL_MODE" "$SSL_EMAIL"

    if command -v ufw &>/dev/null && ufw status | grep -q "active"; then
        ufw allow 80/tcp >/dev/null 2>&1 || true
        ufw allow 443/tcp >/dev/null 2>&1 || true
    fi

    setup_updater_service || true

    echo -e "\n=================================================================="
    echo -e "${GREEN}${BOLD}PteroDash Successfully Installed!${NC}"
    echo -e "=================================================================="
    echo -e "  Dashboard URL : ${CYAN}${PROTOCOL}://${DOMAIN}${NC}"
    echo -e "  Admin Username: ${BOLD}${ADMIN_USERNAME}${NC}"
    echo -e "  Admin Email   : ${BOLD}${ADMIN_EMAIL}${NC}"
    echo -e "  Admin Password: (hidden - use the password you entered)"
    echo -e "=================================================================="
    echo -e "  Tip: You can manage PteroDash anytime simply by running:"
    echo -e "       ${CYAN}${BOLD}pterodash${NC}"
    echo -e "==================================================================\n"
}
