# Imagen de la API y de las migraciones. Se construye desde la raíz del repositorio:
#   docker build -f apps/api/Dockerfile --target api .
#   docker build -f apps/api/Dockerfile --target migrate .
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable
WORKDIR /repo
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/config/package.json packages/config/
COPY packages/contracts/package.json packages/contracts/
COPY apps/api/package.json apps/api/

# Dependencias completas y compilación.
FROM base AS build
RUN pnpm install --frozen-lockfile --filter "@marketplace/api..."
COPY packages/config packages/config
COPY packages/contracts packages/contracts
COPY apps/api apps/api
RUN pnpm --filter @marketplace/contracts build && pnpm --filter @marketplace/api build

# Solo dependencias de ejecución.
FROM base AS prod-deps
RUN pnpm install --frozen-lockfile --prod --filter "@marketplace/api..."

# Migraciones: prepara roles y extensiones (si recibe DATABASE_URL_ADMIN) y aplica el SQL.
FROM build AS migrate
ENV NODE_ENV=production
USER node
WORKDIR /repo/apps/api
CMD ["node_modules/.bin/tsx", "scripts/db-migrate.ts"]

# API.
FROM node:24-slim AS api
ENV NODE_ENV=production
# Al procesar imágenes, glibc retiene la memoria liberada: tras unas 15 fotos pesadas el contenedor
# superaba sus 256 MB. Con estos valores la devuelve al sistema (medido en S2-06).
ENV MALLOC_ARENA_MAX=2 MALLOC_MMAP_THRESHOLD_=131072 MALLOC_TRIM_THRESHOLD_=131072
WORKDIR /repo
COPY --from=prod-deps /repo /repo
COPY --from=build /repo/packages/contracts/dist packages/contracts/dist
COPY --from=build /repo/apps/api/dist apps/api/dist
USER node
WORKDIR /repo/apps/api
EXPOSE 4000
HEALTHCHECK --interval=15s --timeout=3s --start-period=20s --retries=3 \
  CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.API_PORT||4000)+'/api/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
