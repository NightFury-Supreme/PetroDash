FROM node:20-alpine@sha256:fb4cd12c85ee03686f6af5362a0b0d56d50c58a04632e6c0fb8363f609372293 AS base
RUN apk add --no-cache libc6-compat

FROM base AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM base AS builder
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .

ARG NEXT_PUBLIC_API_BASE
ENV NEXT_PUBLIC_API_BASE=$NEXT_PUBLIC_API_BASE

RUN npm run build

RUN set -eux; \
    mkdir -p /app/standalone-out; \
    if [ -f /app/.next/standalone/server.js ]; then \
      cp -a /app/.next/standalone/. /app/standalone-out/; \
    elif [ -f /app/.next/standalone/app/server.js ]; then \
      cp -a /app/.next/standalone/app/. /app/standalone-out/; \
    else \
      echo "Expected standalone server.js not found" >&2; \
      exit 1; \
    fi; \
    if [ -d /app/.next/standalone/node_modules ] && [ ! -d /app/standalone-out/node_modules ]; then \
      cp -a /app/.next/standalone/node_modules /app/standalone-out/node_modules; \
    fi; \
    mkdir -p /app/standalone-out/public /app/standalone-out/.next/static /app/standalone-out/messages; \
    cp -a /app/public/. /app/standalone-out/public/; \
    cp -a /app/.next/static/. /app/standalone-out/.next/static/; \
    cp -a /app/messages/. /app/standalone-out/messages/

FROM base AS runner
WORKDIR /app

ENV NODE_ENV=production

RUN addgroup --system --gid 1001 nodejs && \
    adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/standalone-out ./

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME=0.0.0.0

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-verbose --tries=1 --spider http://127.0.0.1:3000/login || exit 1

CMD ["node", "server.js"]
