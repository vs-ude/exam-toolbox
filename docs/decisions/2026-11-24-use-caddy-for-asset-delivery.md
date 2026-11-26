# Use Caddy for asset delivery

- **Status:** accepted
- **Date:** 2026-11-24

## Context and Problem Statement

The application serves two kinds of binary content to the browser:

1. **Static assets** — the frontend build and public files (favicons, icons, shared public assets).
2. **User-uploaded assets** — files that users upload through the UI (e.g. images used by image-based tasks) and that must later be referenced from generated exams and the editor.

Both kinds of assets are potentially large binary files. Serving them through the backend API process would mean streaming every byte through it, which ties up memory and worker capacity that is better spent on rendering and generation work. At the same time, uploaded assets are not public: only authenticated users with the proper rights may download them.

## Decision

The reverse proxy (Caddy), which already fronts the whole application, is responsible for delivering all static and uploaded assets directly from disk. The backend only gets involved at the edges: it receives uploads and it authorizes downloads.

The structure and workflow are as follows:

1. **Caddy delivers static assets.** A dedicated route serves the static/public files from a document root via Caddy's file server.
2. **Caddy delivers user-uploaded assets.** A separate route serves uploaded files from the same shared storage via the file server.
3. **The backend receives assets on upload and stores them in a storage path shared with Caddy.** On upload, the backend writes the received file into a storage directory that is mounted as a shared volume into both the backend and the proxy container. Files are stored under content-hash-based filenames, which gives near-automatic deduplication: identical uploads (e.g. the same image used in several tasks) are stored only once. The proxy can therefore serve exactly the files the backend wrote, without the backend streaming a single byte.
4. **The backend stores an association from the asset ID to the file path in the database.** Each upload creates a tracking record in the database that links the logical asset (ID, original name, referencing entities, time-to-live) to the stored file path.
5. **Caddy uses `forward_auth` to determine on access whether a user is allowed to request the asset.** Before serving any uploaded file, the proxy forwards the request — including the client's authorization header and the originally requested URI — to the backend and only serves the file if the backend answers with a success status.
6. **The backend provides the endpoint for Caddy and checks the access rights.** The forward-auth endpoint sits behind the backend's authentication middleware, so requests without a valid token are rejected. The handler then verifies that the requesting user is allowed to access the requested asset, using the asset association stored in the database.

Why this works:

- **The backend is less involved in delivering binary files.** Large payloads never pass through the API process; the proxy streams them straight from the shared volume to the client. This keeps backend memory and CPU free for exam generation and other API work.
- **Authorization stays centralized in the backend.** The proxy remains a dumb file server; all access decisions (who may read which asset) are made by the backend, which owns token validation and the asset-to-path associations in the database.
- **The structure is reusable for other binary file transmissions.** The same pattern — shared storage path + database association + `forward_auth` gate — can be applied to any future binary transfer (e.g. generated exam PDFs, ZIP artifacts, scan images), not just user uploads.

Accepted tradeoffs:

- The proxy and the backend must share the asset storage volume; the on-disk layout is part of the contract between them.
- The backend must keep the asset tracking records consistent with the files on disk, including cleanup of expired entries.
- Access checks for asset downloads add one lightweight backend round-trip per file request via `forward_auth`; this is cheap compared to streaming the file itself through the backend.
- The forward-auth endpoint authorizes per asset, not just per token: the user needs content-access rights (admin or full groups) and the requested path must be a known upload in the asset tracking collection, otherwise the request is rejected with 403. Path traversal attempts are rejected as well.

## Alternatives Considered

- **Serve assets through the backend API:** would keep all logic in one process, but streams every byte of potentially large files through the API, tying up memory and worker capacity needed for rendering and generation; rejected on performance.
- **Serve uploaded assets publicly without authorization:** simpler, but uploaded files are not public — only authenticated users with the proper rights may download them; rejected on security.

## More Information

- Proxy configuration: `caddy/conf/Caddyfile`.
- Backend forward-auth endpoint: `backend/src/api/auth.ts` (see also `docs/exam-toolbox-api/Auth/Validate file access for Caddy forward-auth.yml`).
- Related decisions: `2024-11-02-choose-core-tech-stack.md` (Caddy as reverse proxy).
