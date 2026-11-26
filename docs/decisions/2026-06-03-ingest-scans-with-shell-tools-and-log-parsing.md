# Ingest scans with shell tools and LaTeX log parsing

- **Status:** accepted
- **Date:** 2026-06-03

## Context and Problem Statement

For grading support, scanned exam sheets must be decoded and mapped back to the exam structure: which student, which page, which task/subtask an answer belongs to. This requires decoding the QR codes printed on the sheets and knowing where content sits on each rendered page.

## Decision

- **QR decoding with `zbarimg`** after **ImageMagick contrast pre-processing** of the scan. Shell tools are used because they are much faster and more battle-tested than custom TypeScript implementations (see the generator tech stack ADR). The QR payload format is defined in `2026-06-03-define-qr-and-exam-code-format.md`.
- **Position recovery via LaTeX log parsing.** The exam template emits `VSEXAM:` markers into the LaTeX logfile (task start, subtask lines with page numbers, boundary errors); the backend parses the log to learn on which page each subtask landed. This is a key reason LaTeX was chosen as the document format: it renders positions very reliably, which is what makes scan ingest possible at all.
- **Exam-code checksum validation** (`checksum === 1`) rejects scans whose code was misread or mistyped.

Accepted tradeoffs: the pipeline depends on `zbarimg`, ImageMagick, and a LaTeX logfile being available — all pinned in the Docker images, so the environment is reproducible.

## Alternatives Considered

- **Custom TypeScript QR decoding and image pre-processing:** one language, but slower and less reliable than `zbarimg`/ImageMagick; rejected (same rationale as the generator tech stack ADR).
- **Position recovery from the PDF alone (e.g. pdf text extraction):** avoids log parsing, but the LaTeX logfile markers are already emitted and give exact page positions, including boundary-error detection; rejected as less precise.
- **A document format other than LaTeX:** would not reliably expose element positions; rejected — see `2024-11-02-choose-generator-tech-stack.md`.

## More Information

- Log parser: `backend/src/services/log_parser.ts`; pre-processing: `backend/src/services/preprocess.ts`; QR decode: `backend/src/services/qr.ts`.
- Test fixtures (scan JPEGs): `testdata/`.
- Related decisions: `2024-11-02-choose-generator-tech-stack.md`, `2026-06-03-define-qr-and-exam-code-format.md`.
