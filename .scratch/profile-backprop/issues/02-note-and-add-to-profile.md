# 02 — "Not in your profile yet" and Add to profile

Status: done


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

## Comments

Built: `addToProfile` / `undoAddToProfile` (actions.ts), `NotInProfile` (`not-in-profile.tsx`) inside `TrimmedNotice`, and `changesFor()` / `inProfileLanguage()` in `on-resume-only.ts`. Tests: 3 more pure tests, 8 db tests, 6 component tests. DEVELOPMENT.md and README.md are updated already, so 06 only needs the e2e and a11y parts.

Decided while building:
- The heading is "On this resume, not in your profile · N", the mirror of "In your profile, not on this resume:".
- Strict mode asks with a confirm dialog ("It's true, add it") when a marked chip is clicked, rather than a checkbox per chip. Marked items aren't part of "Add all", which only shows with 2 or more items ready.
- A language without a readable level is a chip that opens a menu of levels.
- `changesFor()` merges what's picked into one change per kind and entry, so "Add all" stays under `MAX_CHANGES`.
- The view takes two new props, `strict` and `resumeLanguage`, from settings.
