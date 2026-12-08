# WorkSync gateway image: nginx serving the built React app and routing /api.
# Build from the repository root:  docker build -f gateway/Dockerfile .

# ---- 1. build the frontend ------------------------------------------------------
FROM node:22-alpine AS build
WORKDIR /app

# The gateway needs only the frontend and the shared package. npm tolerates the
# other workspaces in the lockfile being absent, so this image builds without
# any backend service present.
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/service-kit/package.json packages/service-kit/
COPY frontend/package.json frontend/
RUN npm ci -w frontend -w packages/shared --ignore-scripts --no-audit --no-fund

COPY tsconfig.service.json ./
COPY packages/shared packages/shared
COPY frontend frontend
RUN npm run build -w frontend

# ---- 2. serve it ------------------------------------------------------------------
# The unprivileged variant runs nginx as a non-root user on port 8080.
FROM nginxinc/nginx-unprivileged:1.27-alpine

COPY gateway/nginx.conf /etc/nginx/nginx.conf
COPY gateway/proxy_common.conf /etc/nginx/proxy_common.conf
COPY --from=build /app/frontend/dist /usr/share/nginx/html

EXPOSE 8080
HEALTHCHECK --interval=15s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1
