# Choose the core tech stack (Deno, Hono, Angular, Caddy, Docker Compose, MongoDB, LDAP)

- **Status:** accepted
- **Date:** 2024-11-02

## Context and Problem Statement

The exam toolbox is an internal web application for higher education staff: a browser UI for editing exam definitions, plus a backend that renders LaTeX-based exams and generates personalized PDFs in bulk. We need to pick the foundational technologies — backend runtime, frontend framework, reverse proxy, and local orchestration — before building on them. These choices are hard to reverse later, so they should be recorded with their rationale.

## Decision

We use:

- **Deno for the backend.** It is close to what the original developers were comfortable with (a JavaScript/TypeScript runtime) while offering a more secure default posture than Node.js (explicit permissions, no implicit access to the filesystem or network).
- **Angular for the frontend.** It is a solid, full-featured framework and the original developers were already experienced with it, so team productivity is high from day one.
- **Caddy as the reverse proxy.** Simple to configure and versatile enough to front both the static frontend and the `/api/*` backend routes.
- **Docker / Docker Compose for local development and deployment.** The obvious standard for local orchestration of the multi-service stack (backend, proxy, database, LDAP); the whole environment runs with `docker compose up` and hot-reloads changes.
- **Hono with `@hono/zod-openapi` for the backend API.** Hono is simple and similar to Express.js, which we were already comfortable with. The OpenAPI specification is generated from the route definitions and is the source of truth for the API: this project will be maintained by different people over time, and we cannot rely on overlapping knowledge between developers of specific parts — so proper, always-up-to-date API documentation is essential. The Bruno collection in `docs/exam-toolbox-api/` is generated from that spec and is just a common, easy-to-use client; it is not integral.
- **MongoDB as the database.** Its document-focused structure fits the structure of exams and the editing workflow well, and it is close to native to work with from JavaScript. A replica set is configured because it is required to use transactions.
- **LDAP (OpenLDAP) as the user backend.** We have an existing LDAP infrastructure, and LDAP is a common, well-understood standard — so we keep password management and user administration out of our application entirely. The backend binds directly against LDAP with the user's credentials and issues its own JWTs for the API.
- **JWT sessions on top of the LDAP bind.** After a successful LDAP bind, the backend issues a Hono JWT that carries the user's identity and group/role information. This lets the frontend, and Caddy (via forward-auth), work with user/group information without querying LDAP on every request, relieving pressure on the LDAP backend. LDAP is still synced regularly, but only at specific points where access is managed.

Scope: this covers the core stack only. The document-generation pipeline has its own record (`2024-11-02-choose-generator-tech-stack.md`). Accepted tradeoffs: Deno's ecosystem is smaller than Node's, and Angular has a steeper learning curve than lighter frameworks — both accepted in exchange for security and team familiarity.

## Alternatives Considered

- **Node.js for the backend:** larger ecosystem and more familiar to most developers, but its default permission model is broader and less explicit than Deno's; rejected in favor of better security defaults.
- **Other frontend frameworks (React, Vue, Svelte):** all viable, but none offer a meaningful advantage over Angular for this team, whose existing experience makes Angular the fastest path to a maintainable UI.
- **nginx or Traefik as proxy:** equally capable, but Caddy's simpler configuration and automatic HTTPS make it the better fit for a small internal deployment.
- **Bare-metal local setup without containers:** avoids Docker but requires every developer to install and align MongoDB, LDAP, and tooling manually; Compose gives reproducible environments for free.
- **OAuth / OIDC as the identity provider:** a nice addition for later, but chosen against for now — for simplicity, and because the existing LDAP infrastructure already covers our users. LDAP was therefore adopted first; OAuth can be layered on later if needed.
- **A relational database (e.g. PostgreSQL):** strong consistency, but its fixed schema fights the document-shaped, evolving structure of exams and task-pool entries; rejected in favor of MongoDB's flexibility and JavaScript-native driver experience. Transactions are still available via the replica set.
- **Session cookies or per-request LDAP lookups instead of JWTs:** would avoid token handling, but every request (including Caddy forward-auth checks and frontend role checks) would hit LDAP or a session store; rejected to relieve pressure on the LDAP backend and keep authorization data available close to the consumers.

## More Information

- Architecture overview and local development setup: `AGENTS.md`, `DEVELOPMENT.md`, `docker-compose.yml`.
- LDAP bootstrap and test data: `ldap/`.
- Related decision: `2024-11-02-choose-generator-tech-stack.md`.
