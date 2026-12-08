# notification-service

**Port:** 4005 · **Database:** `notification_db` (its own Postgres container) · **Dockerfile owner:** team member 5

## What it does

The in-app inbox ("Ada assigned you WEB-7", "Ada commented on WEB-7") and all transactional email (welcome, verify address, password reset, invitations, security alerts). Without `RESEND_API_KEY` every email is written to the log instead of being sent, so every flow can be tested locally.

## Data it owns

Notification (with snapshot columns for the actor, project and task names) — see [`prisma/schema.prisma`](prisma/schema.prisma). No other service reads these tables.

## API

- **Public (through the gateway):** `/api/organizations/:orgSlug/notifications`, `/:id/read`, `/read-all`
- **Internal (other services only, needs `x-internal-token`):** `POST /internal/notifications`, `DELETE /internal/projects/:projectId`, `POST /internal/mail/:template`, `GET /internal/mail/status`
- **Always:** `GET /api/health` (200 when the service and its database answer) and `GET /metrics` (Prometheus)

## Talks to

- **Calls:** **organization-service** — membership check. **project-service** — deliver a new notification live over its Socket.IO server.
- **Called by:** project-service (task/comment events, project deleted), auth-service and organization-service (email).

## Run it

```bash
# from the repository root
npm install
cp backend/notification-service/.env.example backend/notification-service/.env   # adjust DATABASE_URL
npm run prisma:deploy -w backend/notification-service                # create the tables
npm run dev -w backend/notification-service                          # http://localhost:4005
npm test -w backend/notification-service
```

In Docker it is started by `docker compose up` from the repository root. The image is
built from `backend/notification-service/Dockerfile` — see [docs/DOCKERFILE-GUIDE.md](../../docs/DOCKERFILE-GUIDE.md).

## Layout

| Path                                         | What                                                         |
| -------------------------------------------- | ------------------------------------------------------------ |
| `src/server.ts`                              | Entry point: logger, metrics, HTTP server, graceful shutdown |
| `src/app.ts`                                 | Builds the Express app and wires the services and clients    |
| `src/env.ts`                                 | Every environment variable it reads, validated at startup    |
| `src/*.service.ts`                           | Business logic                                               |
| `src/routes*.ts`, `src/routes/`              | HTTP routes (public and `/internal`)                         |
| `prisma/schema.prisma`, `prisma/migrations/` | Its database                                                 |
