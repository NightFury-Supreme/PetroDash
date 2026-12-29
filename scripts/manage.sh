#!/usr/bin/env bash

manage_admin() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Create or Promote Administrator Account${NC}\n"
    read -rp "Admin Email (e.g., admin@example.com): " ADMIN_EMAIL
    read -rp "Admin Username (e.g., admin): " ADMIN_USERNAME
    if [ -z "$ADMIN_EMAIL" ] && [ -z "$ADMIN_USERNAME" ]; then
        echo -e "${RED}[ERROR] Email or Username is required.${NC}"
        return 1
    fi
    read_masked_password "Admin Password: "

    echo -e "${YELLOW}[INFO] Provisioning administrator in database...${NC}"
    run_create_admin "$ADMIN_EMAIL" "$ADMIN_USERNAME" "$ADMIN_PASSWORD"

    echo -e "${GREEN}[OK] Administrator account updated successfully.${NC}"
}

reconfigure_nginx() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}>>> Reconfigure Nginx & SSL${NC}\n"
    read -rp "Enter Domain Name (e.g., dashboard.yourdomain.com): " DOMAIN
    DOMAIN=$(normalize_domain "$DOMAIN")
    if [ -z "$DOMAIN" ] || ! validate_domain "$DOMAIN"; then
        echo -e "${RED}[ERROR] Please enter a valid domain name or IPv4 address.${NC}"
        return 1
    fi

    echo -e "Choose an SSL option:"
    echo -e "  [1] Let's Encrypt SSL (Requires domain pointed to server)"
    echo -e "  [2] Self-Signed SSL (Local testing / WSL / IP)"
    echo -e "  [3] None / HTTP only"
    read -rp "Select option [1-3] (Default 1): " SSL_OPT
    SSL_OPT=${SSL_OPT:-1}

    SSL_MODE="none"
    PROTOCOL="http"
    SSL_EMAIL=""
    case "$SSL_OPT" in
        1)
            SSL_MODE="letsencrypt"
            PROTOCOL="https"
            read -rp "Enter Email for Let's Encrypt: " SSL_EMAIL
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

    setup_nginx_and_ssl "$DOMAIN" "$SSL_MODE" "$SSL_EMAIL"

    read -rp "Do you want to update .env with this domain and restart containers? (y/n) [y]: " RESTART
    RESTART=${RESTART:-y}
    if [[ "$RESTART" =~ ^[Yy]$ ]] && [ -f ".env" ]; then
        set_env_var .env FRONTEND_URL "${PROTOCOL}://${DOMAIN}"
        set_env_var .env API_URL "${PROTOCOL}://${DOMAIN}"
        set_env_var .env NEXT_PUBLIC_API_BASE ""
        chmod 600 .env
        echo -e "${YELLOW}[INFO] Restarting containers with updated domain (${PROTOCOL}://${DOMAIN})...${NC}"
        $COMPOSE_CMD up -d --force-recreate
        echo -e "${GREEN}[OK] Containers updated successfully.${NC}"
    fi
}

manage_services() {
    ensure_installation_directory
    print_banner
    echo -e "${CYAN}${BOLD}Service Management${NC}"
    echo -e "  [1] Start all services"
    echo -e "  [2] Stop all services"
    echo -e "  [3] Restart all services"
    echo -e "  [4] View live logs"
    echo -e "  [5] Check status & health"
    echo -e "  [0] Back to main menu"
    echo ""
    read -rp "Select an option [0-5]: " SVC_OPT
    case "$SVC_OPT" in
        1) $COMPOSE_CMD up -d ;;
        2) $COMPOSE_CMD stop ;;
        3) $COMPOSE_CMD restart ;;
        4) $COMPOSE_CMD logs -f ;;
        5)
            $COMPOSE_CMD ps
            echo -e "\n${YELLOW}Host Updater Service:${NC}"
            if command -v systemctl >/dev/null 2>&1 && systemctl is-active --quiet "${UPDATER_SERVICE_NAME}.service"; then
                echo -e "${GREEN}active${NC}"
            else
                echo -e "${YELLOW}inactive${NC} (run option [7] Repair PteroDash)"
            fi
            echo -e "\n${YELLOW}Testing Backend Health Check:${NC}"
            curl -fsS http://127.0.0.1:4000/api/health || echo -e "${RED}Failed to reach backend${NC}"
            echo ""
            ;;
        *) return 0 ;;
    esac
}

uninstall_pterodash() {
    check_root
    ensure_installation_directory
    print_banner
    echo -e "${RED}${BOLD}WARNING: This will completely uninstall PteroDash!${NC}\n"
    read -rp "Are you sure you want to proceed? Type 'yes' to confirm: " CONFIRM
    if [ "$CONFIRM" != "yes" ]; then
        echo -e "${GREEN}[INFO] Uninstall canceled.${NC}"
        return 0
    fi

    echo -e "${YELLOW}[INFO] Stopping host updater service...${NC}"
    if command -v systemctl >/dev/null 2>&1; then
        systemctl disable --now "${UPDATER_SERVICE_NAME}.service" >/dev/null 2>&1 || true
    fi
    rm -f "/etc/systemd/system/${UPDATER_SERVICE_NAME}.service"
    if command -v systemctl >/dev/null 2>&1; then
        systemctl daemon-reload >/dev/null 2>&1 || true
    fi
    rm -rf "$UPDATER_STATE_DIR"

    read -rp "Do you want to permanently delete database volumes (MongoDB & Redis data)? (y/n) [n]: " DEL_DATA
    if [[ "$DEL_DATA" =~ ^[Yy]$ ]]; then
        echo -e "${YELLOW}[INFO] Stopping containers and removing volumes...${NC}"
        $COMPOSE_CMD down -v --rmi all 2>/dev/null || true
    else
        echo -e "${YELLOW}[INFO] Stopping containers...${NC}"
        $COMPOSE_CMD down 2>/dev/null || true
    fi

    read -rp "Do you want to remove Nginx configuration for PteroDash? (y/n) [y]: " DEL_NGINX
    DEL_NGINX=${DEL_NGINX:-y}
    if [[ "$DEL_NGINX" =~ ^[Yy]$ ]]; then
        rm -f /etc/nginx/sites-available/pterodash.conf
        rm -f /etc/nginx/sites-enabled/pterodash.conf
        systemctl reload nginx 2>/dev/null || true
        echo -e "${GREEN}[OK] Nginx configuration removed.${NC}"
    fi

    rm -f /usr/local/bin/pterodash
    echo -e "\n${GREEN}[OK] PteroDash uninstalled.${NC}"
}
