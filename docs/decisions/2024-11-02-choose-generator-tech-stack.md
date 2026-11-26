# Choose the generator tech stack (LaTeX, Tectonic, shell tools)

- **Status:** accepted
- **Date:** 2024-11-02

## Context and Problem Statement

Exams are rendered to PDF from editable definitions, and personalized copies are generated in bulk. Scanned exam sheets are later ingested for grading support, which requires knowing exactly where content sits on each page. The rendering and image-processing technologies must therefore produce stable, positionally reliable output while staying fast enough for bulk generation.

## Decision

We use:

- **LaTeX as the document format.** We must stay compatible with the existing consumer of our exams, which relies on the LaTeX logfile; this also lets us adapt the existing exam template. LaTeX renders positions very reliably, which is essential when ingesting scans later.
- **Tectonic as the LaTeX engine.** It is faster than `pdflatex`, a more modern engine based on XeLaTeX with direct Unicode support, and it pulls only the packages we actually need instead of requiring a full TeX Live installation. Its bundle caching lets us fetch packages at build time only.
- **Shell tools for QR code generation (`qrencode`).** Much faster than generating QR codes via LaTeX or TypeScript, and we pre-render and reuse generated codes. Server requirements are not a concern because everything runs inside Docker containers.
- **Shell tools for image manipulation — contrast and cropping (ImageMagick).** Much faster than native TypeScript implementations, and more reliable and better tested than custom-written tools.

Scope: the exam rendering and scan-ingest toolchain. The core application stack is covered separately (`2024-11-02-choose-core-tech-stack.md`). Accepted tradeoffs: the pipeline depends on external binaries being present in the container images, which is mitigated by pinning them in the Docker setup.

## Alternatives Considered

- **pdfLaTeX or other classic TeX engines:** mature, but slower than Tectonic and lacking its direct Unicode support and minimal package footprint; rejected for bulk-generation performance.
- **Generating QR codes in LaTeX or TypeScript:** avoids an external binary, but is significantly slower per code and does not benefit from pre-rendered reuse; rejected on performance.
- **Custom TypeScript image processing (contrast, cropping):** keeps everything in one language, but is slower and less battle-tested than ImageMagick; rejected on reliability.
- **Non-LaTeX document formats (e.g. HTML-to-PDF):** easier to generate, but cannot produce the LaTeX logfile the existing consumer needs and gives weaker guarantees about element positions; rejected for compatibility and scan-ingest accuracy.

## More Information

- Rendering pipeline sources: `backend/template/`, `backend/` (worker pool, Ghostscript post-processing).
- Scan fixtures and QR ingest: `testdata/`.
- Related decision: `2024-11-02-choose-core-tech-stack.md`.
