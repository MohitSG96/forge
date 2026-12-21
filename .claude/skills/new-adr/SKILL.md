---
name: new-adr
description: Record an architecture decision record (ADR) in docs/adr/. Use when a choice between real alternatives is made, when the implementation deviates from the design doc, or when the user says "write an ADR" / "record this decision".
---

# New ADR

Delegate the write-up to the `docs-writer` agent when running as the main session.

1. List `docs/adr/` and take the next 4-digit number (`0001`, `0002`, ...).
2. Copy `docs/adr/0000-template.md` to `docs/adr/NNNN-<kebab-title>.md`.
3. Fill in: Status (`Proposed` unless the user has decided), Date (today, ISO), Context
   (forces and constraints, with links to the design doc section), Decision (one paragraph,
   active voice), Alternatives considered (each with why not), Consequences (good and bad,
   including follow-up work).
4. If it supersedes an earlier ADR, set the old one's status to `Superseded by NNNN` and link
   both ways.
5. Add a row to the index table in `docs/adr/README.md`.
6. If the decision changes the design, update `docs/architecture/overview.md` or
   `docs/architecture/service-contract.md` in the same change and link the ADR.

Keep it under a page. An ADR records why, not how; implementation detail belongs in code
or READMEs.
