#!/usr/bin/env bash

write_nginx_config() {
    local domain="$1"
    local ssl_mode="$2"
    local cert_path="$3"
    local key_path="$4"
    local out_file="$5"

    if ! validate_domain "$domain"; then
        echo -e "${RED}[ERROR] Invalid domain or hostname: ${domain}${NC}" >&2
        return 1
    fi

    local hsts_header=""
    local forwarded_proto='$scheme'
    if [ "$ssl_mode" = "selfsigned" ]; then
        hsts_header='    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains" always;'
        forwarded_proto="https"
    fi

    local common_headers
    common_headers=$(cat <<EOF
${hsts_header}
    add_header X-Frame-Options "DENY" always;
    add_header X-Content-Type-Options "nosniff" always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;
    add_header Permissions-Policy "camera=(), microphone=(), geolocation=(), interest-cohort=()" always;
EOF
)

    local loc_headers
    loc_headers=$(printf '%s\n' "$common_headers" | sed 's/^/    /')

    {
        cat <<EOF
upstream pterodash_frontend {
    server 127.0.0.1:3000;
    keepalive 32;
}

upstream pterodash_backend {
    server 127.0.0.1:4000;
    keepalive 32;
}
EOF
        if [ "$ssl_mode" = "selfsigned" ]; then
            cat <<EOF

server {
    listen 80;
    server_name ${domain};
    server_tokens off;
    return 301 https://\$host\$request_uri;
}

server {
    listen 443 ssl;
    server_name ${domain};
    server_tokens off;

    ssl_certificate ${cert_path};
    ssl_certificate_key ${key_path};
    ssl_protocols TLSv1.2 TLSv1.3;
    ssl_ciphers ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384:ECDHE-ECDSA-CHACHA20-POLY1305:ECDHE-RSA-CHACHA20-POLY1305:DHE-RSA-AES128-GCM-SHA256:DHE-RSA-AES256-GCM-SHA384;
    ssl_prefer_server_ciphers off;
EOF
        else
            cat <<EOF

server {
    listen 80;
    server_name ${domain};
    server_tokens off;
EOF
        fi

        cat <<EOF

    proxy_hide_header X-Powered-By;
${common_headers}

    client_max_body_size 10M;

    gzip on;
    gzip_vary on;
    gzip_proxied any;
    gzip_comp_level 6;
    gzip_types text/plain text/css text/xml application/json application/javascript application/xml+rss application/atom+xml image/svg+xml;

    location ~* ^/api/.*/stream\$ {
        proxy_pass http://pterodash_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};

        proxy_buffering off;
        proxy_cache off;
        chunked_transfer_encoding off;
        proxy_read_timeout 86400s;
        proxy_send_timeout 86400s;
    }

    location /cdn/ {
        proxy_pass http://pterodash_backend;
        proxy_http_version 1.1;
        proxy_set_header Connection "";
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};

        proxy_connect_timeout 10s;
        proxy_send_timeout 30s;
        proxy_read_timeout 30s;

        expires 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
        add_header Cross-Origin-Resource-Policy "cross-origin" always;
${loc_headers}
    }

    location /api/ {
        proxy_pass http://pterodash_backend;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    location /_next/static/ {
        proxy_pass http://pterodash_frontend/_next/static/;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;

        expires 365d;
        add_header Cache-Control "public, max-age=31536000, immutable";
${loc_headers}
    }

    location / {
        proxy_pass http://pterodash_frontend;
        proxy_http_version 1.1;
        proxy_set_header Host \$host;
        proxy_set_header X-Real-IP \$remote_addr;
        proxy_set_header X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto ${forwarded_proto};
        proxy_set_header Upgrade \$http_upgrade;
        proxy_set_header Connection "upgrade";

        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }
}
EOF
    } > "$out_file"
}

reload_nginx() {
    nginx -t 2>/dev/null || { echo -e "${RED}[ERROR] Nginx syntax test failed.${NC}"; return 1; }
    systemctl reload nginx 2>/dev/null || service nginx reload 2>/dev/null || nginx -s reload 2>/dev/null || systemctl restart nginx 2>/dev/null || service nginx restart 2>/dev/null || return 1
}

setup_nginx_and_ssl() {
    local DOMAIN="$1"
    local SSL_MODE="$2"
    local SSL_EMAIL="$3"

    if ! validate_domain "$DOMAIN"; then
        echo -e "${RED}[ERROR] Invalid domain or hostname.${NC}"
        return 1
    fi

    echo -e "\n${CYAN}--- Configuring Host Nginx for ${DOMAIN} ---${NC}"
    if ! command -v nginx &>/dev/null; then
        echo -e "${YELLOW}[INFO] Installing Nginx on host...${NC}"
        apt-get update && apt-get install -y nginx
    fi

    systemctl start nginx 2>/dev/null || service nginx start 2>/dev/null || true
    mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled

    if [ "$SSL_MODE" = "selfsigned" ]; then
        echo -e "${YELLOW}[INFO] Generating self-signed SSL certificate for ${DOMAIN}...${NC}"
        mkdir -p /etc/ssl/pterodash
        openssl req -x509 -nodes -days 365 -newkey rsa:2048 \
            -keyout /etc/ssl/pterodash/selfsigned.key \
            -out /etc/ssl/pterodash/selfsigned.crt \
            -subj "/CN=${DOMAIN}" >/dev/null 2>&1
        chmod 600 /etc/ssl/pterodash/selfsigned.key

        write_nginx_config "$DOMAIN" "selfsigned" /etc/ssl/pterodash/selfsigned.crt /etc/ssl/pterodash/selfsigned.key /etc/nginx/sites-available/pterodash.conf
        ln -sf /etc/nginx/sites-available/pterodash.conf /etc/nginx/sites-enabled/
        rm -f /etc/nginx/sites-enabled/default
        reload_nginx
        echo -e "${GREEN}[OK] Self-signed SSL configured on port 443 with HTTP redirect.${NC}"
    else
        write_nginx_config "$DOMAIN" "http" "" "" /etc/nginx/sites-available/pterodash.conf
        ln -sf /etc/nginx/sites-available/pterodash.conf /etc/nginx/sites-enabled/
        rm -f /etc/nginx/sites-enabled/default
        reload_nginx
        echo -e "${GREEN}[OK] Nginx reverse proxy enabled.${NC}"

        if [ "$SSL_MODE" = "letsencrypt" ]; then
            echo -e "${YELLOW}[INFO] Configuring SSL with Let's Encrypt (Certbot)...${NC}"
            apt-get install -y certbot python3-certbot-nginx 2>/dev/null || true
            certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos -m "$SSL_EMAIL" --redirect || {
                echo -e "${YELLOW}[WARN] Certbot setup encountered an issue (is your domain pointing to this IP?).${NC}"
                echo -e "${YELLOW}[INFO] You can re-run Certbot manually with: sudo certbot --nginx -d ${DOMAIN}${NC}"
            }
            reload_nginx
        fi
    fi
}
