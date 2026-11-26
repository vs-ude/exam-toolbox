# Define the QR code and exam code format

- **Status:** accepted
- **Date:** 2026-06-03

## Context and Problem Statement

Generated exams embed QR codes — one on the front page and one per page — so that scanned sheets can later be matched to students, exams, and pages during grading support. The exact payload format must be stable, because an existing consumer already reads these codes and the scan-ingest pipeline depends on them.

## Decision

- **Front-page QR payload:** encodes course, semester, date, language, page count, points, and a random code. The format was chosen for **compatibility with the existing consumer** of our exams.
- **Per-page QR codes:** encode the page identity for the same exam/student.
- **Exam codes:** generated and validated with a checksum algorithm over a base-36 alphabet (`0-9A-Z`); a valid complete code satisfies `checksum === 1`, which catches mistyped codes.
- **Pre-generated QR cache:** per-page QR codes are pre-rendered into a cache at job start (startup warm-up) and reused across students, so QR generation does not slow down bulk rendering. The actual image generation uses `qrencode` (see the generator tech stack ADR).

Accepted tradeoffs: the format is frozen by the existing consumer — changing it requires coordinating with that consumer, which is exactly why it is recorded here.

## Alternatives Considered

- **A newly designed, self-describing payload format:** more flexible, but incompatible with the existing consumer that already decodes our QR codes; rejected for compatibility.
- **Generating QR codes at render time inside LaTeX/TypeScript:** no cache needed, but much slower per code during bulk generation; rejected — shell tools plus the pre-generated cache are used instead (see `2024-11-02-choose-generator-tech-stack.md`).
- **Exam codes without checksum:** shorter, but typos go undetected and mismatched scans corrupt grading; rejected in favor of checksum validation.

## More Information

- QR generation and cache warm-up: `backend/src/services/qr.ts`, `qr_cache_worker.ts`.
- Exam code checksum: `backend/src/services/exam_code.ts`.
- Related decisions: `2024-11-02-choose-generator-tech-stack.md`, `2026-06-03-ingest-scans-with-shell-tools-and-log-parsing.md`.
