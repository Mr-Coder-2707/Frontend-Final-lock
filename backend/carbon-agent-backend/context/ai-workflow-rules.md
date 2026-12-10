# AI Workflow Rules

## Approach

Build Carbo Guard incrementally using a spec-driven workflow. The context files define what to build, how to build it, and the current state of progress. Always implement against these specs — do not infer or invent behavior from scratch. Respect the architecture boundaries: structured data, RAG, AI agent, deterministic tools, workers, and payments remain separate.

## Scoping Rules

- Work on one feature unit at a time.
- Prefer small, verifiable increments over large speculative changes.
- Do not combine unrelated system boundaries in a single implementation step.
- Keep frontend, backend, workers, RAG, agent, and payment changes separate unless a contract requires them together.
- Every step should be verifiable end to end quickly.

## When to Split Work

Split an implementation step if it combines:

- UI changes and background task changes.
- Multiple unrelated API routes.
- Behavior not clearly defined in the context files.
- Ingestion pipeline changes and RAG/agent changes.
- Carbon calculation changes and billing/payment changes.
- Auth/authorization changes and unrelated domain features.
- Any change that cannot be verified end to end quickly.

If a change cannot be verified end to end quickly, the scope is too broad — split it.

## Handling Missing Requirements

- Do not invent product behavior not defined in the context files.
- If a requirement is ambiguous, resolve it in the relevant context file before implementing.
- If a requirement is missing, add it as an open question in `progress-tracker.md` before continuing.
- For Fawaterak, RAG service, agent service, queue/broker, and object storage, use the documented contract or add an open question.

## Protected Files

Do not modify the following unless explicitly instructed:

- `components/ui/*` — generated UI library components.
- Any third-party library internals.
- Generated migrations unless the task explicitly requires a schema change.
- Production secrets, credentials, or environment files.

## Keeping Docs in Sync

Update the relevant context file whenever implementation changes:

- System architecture or boundaries → `architecture.md`
- Storage model decisions → `architecture.md`
- Code conventions or standards → `code-standards.md`
- Feature scope → `project-overview.md`
- Current progress, decisions, open questions → `progress-tracker.md`
- Workflow rules → `ai-workflow-rules.md`

## Before Moving to the Next Unit

1. The current unit works end to end within its defined scope.
2. No invariant defined in `architecture.md` was violated.
3. `progress-tracker.md` reflects the completed work.
4. `npm run build` passes for frontend changes.
5. `python -m pytest` and a FastAPI startup/health check pass for backend changes.
6. New API routes, workers, or contracts are documented in the relevant context file.