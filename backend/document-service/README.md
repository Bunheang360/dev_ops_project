# document-service

**Port:** 4004 · **Database:** `document_db` (its own Postgres container) · **Dockerfile owner:** team member 4

## What it does

Project docs — the Notion-like part. One document per project, made of HEADING / PARAGRAPH / BULLET blocks. Available on the PRO plan and above (the request is answered with HTTP 402 on FREE).

## Data it owns

Document, DocumentBlock — see [`prisma/schema.prisma`](prisma/schema.prisma). No other service reads these tables.

## API

- **Public (through the gateway):** `/api/organizations/:orgSlug/projects/:projectId/document` and `/document/blocks/*`
- **Internal (other services only, needs `x-internal-token`):** `DELETE /internal/projects/:projectId`
- **Always:** `GET /api/health` (200 when the service and its database answer) and `GET /metrics` (Prometheus)

## Talks to

- **Calls:** **organization-service** — membership check. **project-service** — does this project exist in this workspace? (both on every request)
- **Called by:** project-service (project deleted).

## Run it

```bash
# from the repository root
npm install
cp backend/document-service/.env.example backend/document-service/.env   # adjust DATABASE_URL
npm run prisma:deploy -w backend/document-service                # create the tables
npm run dev -w backend/document-service                          # http://localhost:4004
npm test -w backend/document-service
```

In Docker it is started by `docker compose up` from the repository root. The image is
built from `backend/document-service/Dockerfile` — see [docs/DOCKERFILE-GUIDE.md](../../docs/DOCKERFILE-GUIDE.md).

## Layout

| Path                                         | What                                                         |
| -------------------------------------------- | ------------------------------------------------------------ |
| `src/server.ts`                              | Entry point: logger, metrics, HTTP server, graceful shutdown |
| `src/app.ts`                                 | Builds the Express app and wires the services and clients    |
| `src/env.ts`                                 | Every environment variable it reads, validated at startup    |
| `src/*.service.ts`                           | Business logic                                               |
| `src/routes*.ts`, `src/routes/`              | HTTP routes (public and `/internal`)                         |
| `prisma/schema.prisma`, `prisma/migrations/` | Its database                                                 |
