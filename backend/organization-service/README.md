# organization-service

**Port:** 4002 · **Database:** `org_db` (its own Postgres container) · **Dockerfile owner:** team member 2

## What it does

Workspaces, who is in them with which role (VIEWER < MEMBER < ADMIN < OWNER), and invitations. It answers the question every other service asks on every request: _is this user a member of this workspace, and with what role and plan?_

## Data it owns

Organization, OrganizationMember, Invitation — see [`prisma/schema.prisma`](prisma/schema.prisma). No other service reads these tables.

## API

- **Public (through the gateway):** `/api/organizations/:orgSlug` (workspace), `/members`, `/invitations`, `/leave`; `/api/invitations/:token` and `/accept`
- **Internal (other services only, needs `x-internal-token`):** `GET /internal/memberships/resolve` (the membership check), `GET /internal/users/:id/memberships`, `POST /internal/organizations`, `GET /internal/invitations/:token`, `POST /internal/invitations/:token/register`, `POST /internal/members/batch`
- **Always:** `GET /api/health` (200 when the service and its database answer) and `GET /metrics` (Prometheus)

## Talks to

- **Calls:** **auth-service** — names and emails for member lists. **notification-service** — invitation emails. **project-service** — tell it a member left (drop their task assignments and live sockets).
- **Called by:** every other service (membership check), auth-service (signup, login).

## Run it

```bash
# from the repository root
npm install
cp backend/organization-service/.env.example backend/organization-service/.env   # adjust DATABASE_URL
npm run prisma:deploy -w backend/organization-service                # create the tables
npm run dev -w backend/organization-service                          # http://localhost:4002
npm test -w backend/organization-service
```

In Docker it is started by `docker compose up` from the repository root. The image is
built from `backend/organization-service/Dockerfile` — see [docs/DOCKERFILE-GUIDE.md](../../docs/DOCKERFILE-GUIDE.md).

## Layout

| Path                                         | What                                                         |
| -------------------------------------------- | ------------------------------------------------------------ |
| `src/server.ts`                              | Entry point: logger, metrics, HTTP server, graceful shutdown |
| `src/app.ts`                                 | Builds the Express app and wires the services and clients    |
| `src/env.ts`                                 | Every environment variable it reads, validated at startup    |
| `src/*.service.ts`                           | Business logic                                               |
| `src/routes*.ts`, `src/routes/`              | HTTP routes (public and `/internal`)                         |
| `prisma/schema.prisma`, `prisma/migrations/` | Its database                                                 |
