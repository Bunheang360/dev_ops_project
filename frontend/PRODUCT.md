# Product

## Platform

web

## Users

WorkSync serves teams and organizations that plan projects, coordinate work, and need shared visibility without switching between separate board, issue-tracking, and documentation tools. Owners and admins manage membership; members execute work; viewers participate with restricted permissions.

## Product Purpose

WorkSync brings project planning, Kanban execution, collaboration, and project documentation behind one login and permission model. Success means a team can create a workspace, organize a project, assign and discuss work, and understand progress from one product.

## Positioning

Boards, project documents, roles, plan limits, and real-time collaboration share one organization boundary and one task model. The UI and server enforcement consume the same plan definitions from `packages/shared`; there is no billing, and a workspace's plan is set when it is created.

## Operating Context

Teams work in organization-scoped projects using configurable board columns, assigned tasks, labels, comments, project documents, and analytics. The authenticated app is a dense, all-day workspace used on desktop and mobile web.

## Capabilities and Constraints

The platform uses a React/Vite/Tailwind client and five Node.js/Express microservices (auth, organization, project, document, notification), each with its own PostgreSQL database via Prisma, behind an nginx gateway; Socket.IO runs in project-service. Tenant and plan rules are enforced server-side. Access tokens remain in memory; rotating refresh tokens use httpOnly cookies. The app is used on laptops in daylight and projected in class. Current product terminology includes organization, project, column, task, document, member, and viewer.

## Brand Commitments

The product name is WorkSync. Product copy is direct, calm, and factual. The interface follows `frontend/DESIGN.md`.

## Evidence on Hand

Repository implementation and tests are the available product evidence. No customer testimonials, usage benchmarks, or public customer claims are available and none should be fabricated.

## Product Principles

- Enforce permissions, limits, and data boundaries on the server.
- Keep common project work fast, keyboard-accessible, and understandable at a glance.
- Prefer truthful counts and explicit states over inferred progress.
- Make collaboration resilient to retries, reconnects, and concurrent clients.
- Keep shared business rules in one source of truth.

## Accessibility & Inclusion

Interactive controls must be keyboard-operable, retain visible focus, expose text labels, and avoid color-only status communication. Mobile form controls use a minimum 16px font size to prevent automatic zoom.
