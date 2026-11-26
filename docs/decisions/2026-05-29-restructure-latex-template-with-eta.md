# Restructure the LaTeX template with Eta templates

- **Status:** accepted
- **Date:** 2026-05-29

## Context and Problem Statement

The original exam template (`backend/template/`) contained a lot of generation logic written in LaTeX itself: meta values were patched in via regex-based replacements, task-type snippets lived inline in `vs-exams.tex`, and point aggregation was computed in LaTeX. This made the template brittle, hard to test, and slow to compile, and it gave no structured way to relate compilation errors back to the source content.

## Decision

We restructured the template so that **logic moves from LaTeX into TypeScript, rendered through Eta templates**:

- Meta values (`meta-exam.tex`) and per-task-type snippets are rendered from dedicated Eta template files in one pass, with centralized LaTeX escaping, instead of regex replacements and inline LaTeX logic.
- Point aggregation and totals are computed in TypeScript and injected as values; the LaTeX template was **simplified** accordingly and now only keeps global styles/macros and `\input`s the rendered snippets.
- Because LaTeX now does less work, compilation is **faster**.
- The template emits **mapping comments** alongside the generated content. When the LaTeX compilation log reports an error, the backend matches the error line and walks up to the nearest mapping comment to identify which template fragment (task/subtask) caused it — this is what makes error extraction from the log practical.

Accepted tradeoffs: the template is now split across more files (Eta templates under `backend/template/`), and rendering logic lives in TypeScript — an accepted cost for testability, speed, and structured error reporting.

## Alternatives Considered

- **Keep all logic in LaTeX with regex patching (status quo):** no new templating layer, but brittle, untestable, slow to compile, and errors in the log cannot be mapped back to source; rejected.
- **Other templating engines (e.g. mustache, nunjucks):** all viable, but Eta was chosen for its fit with the Deno/TypeScript stack; rejected alternatives offer no decisive advantage.

## More Information

- Plan and rationale: commit `fec095e00e2353217406860c5f3520770879948c` (`PLAN.md`).
- Templates: `backend/template/` (`meta/`, `pages/`, `task_types/`); rendering: `backend/src/examManager/generation.ts`.
- The `VSEXAM:` log markers used for page/error mapping are also the basis of scan ingest: `2026-06-03-ingest-scans-with-shell-tools-and-log-parsing.md`.
- Related decisions: `2024-11-02-choose-generator-tech-stack.md`.
