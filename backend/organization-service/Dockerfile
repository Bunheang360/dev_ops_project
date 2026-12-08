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
COPY backend/organization-service/package.json backend/organization-service/

# The Prisma schema must exist before install: postinstall runs `prisma generate`.
COPY backend/organization-service/prisma backend/organization-service/prisma

RUN npm ci -w packages/shared -w packages/service-kit -w backend/organization-service \
      --no-audit --no-fund

COPY packages/shared packages/shared
COPY packages/service-kit packages/service-kit
COPY backend/organization-service backend/organization-service
RUN npm run build -w packages/shared -w packages/service-kit -w backend/organization-service

# ---- runtime stage: production dependencies + compiled output only ----------
FROM node:22-alpine
RUN apk add --no-cache openssl
ENV NODE_ENV=production
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/service-kit/package.json packages/service-kit/
COPY backend/organization-service/package.json backend/organization-service/
COPY backend/organization-service/prisma backend/organization-service/prisma

RUN npm ci --omit=dev -w packages/shared -w packages/service-kit -w backend/organization-service \
      --no-audit --no-fund && npm cache clean --force

COPY --from=build /app/packages/shared/dist packages/shared/dist
COPY --from=build /app/packages/service-kit/dist packages/service-kit/dist
COPY --from=build /app/backend/organization-service/dist backend/organization-service/dist

WORKDIR /app/backend/organization-service
USER node
EXPOSE 4002

HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Create/upgrade the tables, then replace the shell with Node so `docker stop`'s
# SIGTERM reaches the server and it shuts down gracefully.
CMD ["sh", "-c", "/app/node_modules/.bin/prisma migrate deploy && exec node dist/server.js"]
