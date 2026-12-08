# ---- build stage: install everything, compile TypeScript --------------------
FROM node:22-alpine AS build
RUN apk add --no-cache openssl
WORKDIR /app

# Lockfile + the package.json of each workspace this image needs. npm tolerates
# the other workspaces in the lockfile being absent, so the image builds even
# before the other services are in the repo.
COPY package.json package-lock.json tsconfig.service.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/service-kit/package.json packages/service-kit/
COPY backend/document-service/package.json backend/document-service/

# The Prisma schema must exist before install: postinstall runs `prisma generate`.
COPY backend/document-service/prisma backend/document-service/prisma

RUN npm ci -w packages/shared -w packages/service-kit -w backend/document-service \
      --no-audit --no-fund

COPY packages/shared packages/shared
COPY packages/service-kit packages/service-kit
COPY backend/document-service backend/document-service
RUN npm run build -w packages/shared -w packages/service-kit -w backend/document-service

# ---- runtime stage: production dependencies + compiled output only ----------
FROM node:22-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/service-kit/package.json packages/service-kit/
COPY backend/document-service/package.json backend/document-service/
COPY backend/document-service/prisma backend/document-service/prisma

RUN npm ci --omit=dev -w packages/shared -w packages/service-kit -w backend/document-service \
      --no-audit --no-fund && npm cache clean --force

COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/service-kit/dist packages/service-kit/dist
COPY --from=build /app/backend/document-service/dist backend/document-service/dist

WORKDIR /app/backend/document-service
USER node
EXPOSE 4004

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Create/upgrade the tables, then replace the shell with Node so `docker stop`'s
# SIGTERM reaches the server and it shuts down gracefully.
CMD ["sh", "-c", "/app/node_modules/.bin/prisma migrate deploy && exec node dist/server.js"]
