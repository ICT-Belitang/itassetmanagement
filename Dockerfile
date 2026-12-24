# syntax=docker/dockerfile:1
# Satu image: API yang juga menyajikan web. Susunan foldernya sama dengan repo, jadi Node
# menjalankan TypeScript langsung seperti saat pengembangan.

ARG NODE_VERSION=26

# Memasang dan membangun di platform mesin build; hasilnya tidak bergantung platform
# (tidak ada modul native), jadi satu build menghasilkan amd64 dan arm64.
FROM --platform=$BUILDPLATFORM node:${NODE_VERSION}-alpine AS base
ENV CI=true
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/shared/package.json packages/shared/
RUN npm install -g "$(node -p 'require("./package.json").packageManager')"

FROM base AS web
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM base AS deps
RUN pnpm install --frozen-lockfile --prod --filter "@itam/api..."

FROM node:${NODE_VERSION}-alpine AS app
# Ambil perbaikan keamanan Alpine terbaru. npm dan yarn tidak dipakai saat berjalan.
RUN apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
    /opt/yarn* /usr/local/bin/yarn /usr/local/bin/yarnpkg
WORKDIR /app
ENV NODE_ENV=production API_HOST=0.0.0.0 API_PORT=3000
COPY --from=deps /app ./
COPY packages/shared/src packages/shared/src
COPY apps/api/drizzle apps/api/drizzle
COPY apps/api/src apps/api/src
COPY --from=web /app/apps/web/dist apps/web/dist
# Berkas server ikut di dalam image: repo ini privat, server cukup punya akses ke image.
COPY deploy deploy
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=30s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["sh", "-c", "node apps/api/src/db/migrate.ts && exec node apps/api/src/server.ts"]
