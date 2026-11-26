# Run bulk generation in a worker pool

- **Status:** accepted
- **Date:** 2024-11-02

## Context and Problem Statement

Mass generation produces one personalized exam PDF per participant from an uploaded Excel list. A single job can take minutes to hours, because each student's exam is rendered through the full LaTeX pipeline. Users cannot be expected to hold an HTTP connection open for that long, and the API process must stay responsive for other work (editing, previews) while a job runs.

## Decision

Bulk generation runs in a **Deno worker pool**: each worker receives a task, renders a single artifact (student PDF, solution, …) in its own temporary directory, and sends back the result. Job state is kept **in memory** in the main process, and generated artifacts are written to **mounted job directories** that users can download (ZIP artifacts, attendance CSV). Because jobs are long-running and asynchronous, the requester is **notified by email** when the job finishes (MailCrab is used as the mail sandbox in development).

Accepted tradeoffs:

- In-memory job state means job status is lost if the backend restarts; jobs can simply be re-submitted, so this is accepted for simplicity — no external queue is operated.
- Artifacts must live in mounted job directories, which the `periodical/` cron container cleans up after a retention period.

## Alternatives Considered

- **Synchronous HTTP request for the whole job:** simplest, but ties up the connection for minutes to hours and risks timeouts; rejected.
- **External queue / broker (e.g. RabbitMQ, Redis):** more durable job state, but adds infrastructure to operate and sync; rejected because in-memory state plus re-submittable jobs is sufficient for an internal tool.

## More Information

- Worker implementation: `backend/src/examManager/worker.ts`, `generation.ts`.
- Mail notification: `backend/src/services/mail.ts`; dev mail UI: MailCrab (`docker-compose.yml`).
- Cleanup of old job directories: `periodical/`.
- Related decision: `2024-11-02-choose-generator-tech-stack.md`.
