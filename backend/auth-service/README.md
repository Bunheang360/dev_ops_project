# auth-service

**Port:** 4001 · **Database:** `auth_db` (its own Postgres container) · **Dockerfile owner:** team member 1

## What it does

Accounts and sign-in: registration, password login, Google sign-in, password reset, email verification, and sessions (refresh tokens). It is the only service that issues access tokens — every other service just verifies them with the shared `JWT_ACCESS_SECRET`.

## Data it owns

User, OAuthAccount, PasswordResetToken, EmailVerificationToken, RefreshToken — see [`prisma/schema.prisma`](prisma/schema.prisma). No other service reads these tables.

## API

- **Public (through the gateway):** `/api/auth/*` — register, login, refresh, logout, me, forgot/reset password, verify email, change password/email, sessions, providers, Google (`/api/auth/google`, `/api/auth/google/callback`)
- **Internal (other services only, needs `x-internal-token`):** `POST /internal/users/batch` (names/avatars for a list of user ids), `GET /internal/users/by-email`
- **Always:** `GET /api/health` (200 when the service and its database answer) and `GET /metrics` (Prometheus)

## Talks to

- **Calls:** **organization-service** — create the first workspace at signup, list the user's workspaces on login/refresh, consume an invitation at invite-signup. **notification-service** — send emails. **project-service** — disconnect a user's live sockets after a password change.
- **Called by:** organization-service and project-service (user profiles).

## Run it

```bash
# from the repository root
npm install
cp backend/auth-service/.env.example backend/auth-service/.env   # adjust DATABASE_URL
npm run prisma:deploy -w backend/auth-service                # create the tables
npm run dev -w backend/auth-service                          # http://localhost:4001
npm test -w backend/auth-service
```

In Docker it is started by `docker compose up` from the repository root. The image is
built from `backend/auth-service/Dockerfile` — see [docs/DOCKERFILE-GUIDE.md](../../docs/DOCKERFILE-GUIDE.md).

## Layout

| Path                                         | What                                                         |
| -------------------------------------------- | ------------------------------------------------------------ |
| `src/server.ts`                              | Entry point: logger, metrics, HTTP server, graceful shutdown |
| `src/app.ts`                                 | Builds the Express app and wires the services and clients    |
| `src/env.ts`                                 | Every environment variable it reads, validated at startup    |
| `src/*.service.ts`                           | Business logic                                               |
| `src/routes*.ts`, `src/routes/`              | HTTP routes (public and `/internal`)                         |
| `prisma/schema.prisma`, `prisma/migrations/` | Its database                                                 |
