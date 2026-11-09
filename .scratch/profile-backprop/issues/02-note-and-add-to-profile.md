# 02 — "Not in your profile yet" and Add to profile

Status: needs-triage
Blocked by: 01

Spec: `../spec.md` ("The note", "Actions": `addToProfile`, `undoAddToProfile`).

## What

- `addToProfile({ id, keys, confirmed })` and `undoAddToProfile({ undo })` in `src/app/(app)/applications/[id]/actions.ts`. The action works `onResumeOnly` out again, skips keys no longer listed and counts them, refuses unconfirmed `unverified` items in strict mode, checks, and applies through `applyProfileChanges(prisma, changes, null)`. It refreshes the application and `/profile`.
- `TrimmedNotice` gets a third part, "Not in your profile yet (N)", closed by default, with Add to profile per item and Add all. The toast says how many landed (plus any skipped) and offers Undo. Strict mode shows "Check this" plus "This is right" for unverified items. Items are wrapped in `data-private`.
- `application-view.tsx` computes the list next to `notOnResume`, with `sameLanguage` from the application's language and `settings.resumeLanguage`.

## Done when

- db tests: each kind lands, a unit skill links without unlinking others, stale keys are skipped, strict mode refuses an unconfirmed unverified item, undo removes what was added.
- Component tests: closed by default with its count, Add and Add all send the right keys, strict-mode swap.
- An added item is gone from the list after the refresh.
- lint, typecheck and tests pass.
