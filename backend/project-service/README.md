# project-service

**Port:** 4003 · **Database:** `project_db` (its own Postgres container) · **Dockerfile owner:** team member 3

## What it does

The work itself: projects, Kanban boards (columns), tasks with subtasks, assignees and labels, comments, the task activity log, per-project analytics and the workspace dashboard. It also runs the **Socket.IO** server that pushes live board changes, presence and notifications to browsers.

## Data it owns

Project, Column, Task, TaskAssignee, Comment, Label, TaskLabel, TaskActivity — see [`prisma/schema.prisma`](prisma/schema.prisma). No other service reads these tables.

## API

- **Public (through the gateway):** `/api/organizations/:orgSlug/dashboard`, `/api/organizations/:orgSlug/projects/*` (board, columns, tasks, comments, labels, analytics), and the WebSocket at `/socket.io`
- **Internal (other services only, needs `x-internal-token`):** `GET /internal/projects/:id`, `POST /internal/realtime/users/:userId`, `POST /internal/realtime/users/:userId/disconnect`, `POST /internal/organizations/:orgId/members/:memberId/removed`
- **Always:** `GET /api/health` (200 when the service and its database answer) and `GET /metrics` (Prometheus)

## Talks to

- **Calls:** **organization-service** — membership check on every request, assignee validation and names. **auth-service** — names/avatars of comment authors and activity actors. **notification-service** — "task assigned" / "comment added". **document-service** — delete a project's document when the project is deleted.
- **Called by:** document-service (does the project exist?), notification-service (push to a user), auth-service and organization-service (disconnect / revoke sockets).

## Run it

```bash
# from the repository root
npm install
cp backend/project-service/.env.example backend/project-service/.env   # adjust DATABASE_URL
npm run prisma:deploy -w backend/project-service                # create the tables
npm run dev -w backend/project-service                          # http://localhost:4003
npm test -w backend/project-service
```

In Docker it is started by `docker compose up` from the repository root. The image is
built from `backend/project-service/Dockerfile` — see [docs/DOCKERFILE-GUIDE.md](../../docs/DOCKERFILE-GUIDE.md).

## Layout

| Path                                         | What                                                         |
| -------------------------------------------- | ------------------------------------------------------------ |
| `src/server.ts`                              | Entry point: logger, metrics, HTTP server, graceful shutdown |
| `src/app.ts`                                 | Builds the Express app and wires the services and clients    |
| `src/env.ts`                                 | Every environment variable it reads, validated at startup    |
| `src/*.service.ts`                           | Business logic                                               |
| `src/routes*.ts`, `src/routes/`              | HTTP routes (public and `/internal`)                         |
| `prisma/schema.prisma`, `prisma/migrations/` | Its database                                                 |
