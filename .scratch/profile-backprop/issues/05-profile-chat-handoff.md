# 05 — Hand-offs to the profile chat

Status: needs-triage
Blocked by: 04

Spec: `../spec.md` ("Hand-off to the profile chat").

## What

- `ProfileChat` takes an optional `draft`: open at once with the text box filled in, not sent.
- `/profile` reads `?chat=<applicationId>&from=<unitId|messageId>[&lines=0,2]` and builds the draft on the server (no personal text in the URL). Unknown ids open the panel empty.
- In "Save points to profile…", the main button for a resume in another language becomes **Add with the profile chat**.
- In the Refine panel, a declined reply shows **Add to my profile**. Triage decides how a reply is known to be declined: a `ChatMessage.declined` column (migration, data export and import) or "an AI message without `edits`".

## Done when

- Profile page tests: draft from a unit's ticked lines, from a declined message, and empty for unknown ids.
- Refine panel test: the button shows on a declined reply only.
- If a column is added: migration, `data-export.ts` and `data-import.ts` cover it, with their tests.
- lint, typecheck and tests pass.
