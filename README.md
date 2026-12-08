# WorkSync — microservices edition

Collaborative project management for teams — Kanban boards and task assignment,
issue tracking and reporting, and project docs — behind one login and one
permission model. Built as **five Node.js / Express microservices**, each with its
own PostgreSQL database, a React + Tailwind frontend behind an nginx gateway, a
GitHub Actions pipeline that publishes images to Docker Hub, and centralized
logging and metrics with Loki, Prometheus and Grafana.

| Service                                              | Does                                                   | Port | Database        |
| ---------------------------------------------------- | ------------------------------------------------------ | ---- | --------------- |
| [auth-service](backend/auth-service)                 | Accounts, sign-in (password + Google), sessions        | 4001 | auth_db         |
| [organization-service](backend/organization-service) | Workspaces, members, roles, invitations                | 4002 | org_db          |
| [project-service](backend/project-service)           | Projects, boards, tasks, comments, analytics, realtime | 4003 | project_db      |
| [document-service](backend/document-service)         | Project docs                                           | 4004 | document_db     |
| [notification-service](backend/notification-service) | In-app notifications, email                            | 4005 | notification_db |

Architecture, call map and design decisions: **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**.
Team tasks and next steps: **[docs/TEAM-HANDOFF.md](docs/TEAM-HANDOFF.md)**.

## Run everything with Docker

```bash
cp .env.example .env          # fill in JWT_ACCESS_SECRET, JWT_REFRESH_SECRET, INTERNAL_API_TOKEN
docker compose up --build -d
```

| Open                       | URL                   |
| -------------------------- | --------------------- |
| App                        | http://localhost:8080 |
| Grafana (dashboards, logs) | http://localhost:3000 |
| Prometheus                 | http://localhost:9090 |

Generate a secret: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`

> Each service's Dockerfile is written by the team member who owns it
> ([docs/DOCKERFILE-GUIDE.md](docs/DOCKERFILE-GUIDE.md)). Until all five exist,
> `docker compose up --build` cannot build the missing ones.

## Develop without Docker

Needs Node.js 22+ and a local PostgreSQL with five databases
(`auth_db`, `org_db`, `project_db`, `document_db`, `notification_db`).

```bash
npm install
# for each service: copy backend/<name>/.env.example to .env and adjust DATABASE_URL
npm run db:migrate            # create every service's tables
npm run dev                   # 5 services + the frontend at http://localhost:5173
```

## Checks (what CI runs)

```bash
npm run format:check
npm run lint
npm run typecheck
npm test
npm run build
```

## Repository layout

```
frontend/                  React 19 + Vite + Tailwind — the app
backend/                   the five Express microservices, one folder each:
  auth-service/              accounts, login, sessions          (src/, prisma/, Dockerfile)
  organization-service/      workspaces, members, invitations
  project-service/           projects, boards, tasks, realtime
  document-service/          project docs
  notification-service/      notifications, email
packages/shared/           zod schemas, roles, socket events, plan limits (frontend + backend)
packages/service-kit/      Express middleware shared by the backend services: auth, tenancy,
                           errors, internal HTTP client, logging, metrics
gateway/                   nginx config + Dockerfile (serves the frontend, routes /api)
infra/                     Prometheus, Loki, Alloy, Grafana configuration
docker-compose.yml         the whole system; docker-compose.prod.yml for the server
.github/workflows/         CI/CD: verify → build & push images → deploy
docs/                      architecture, Dockerfile guide, observability, team handoff, report links
```
