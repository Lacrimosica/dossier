# 01 — The comparison: what a resume has that the profile doesn't

Status: done

Spec: `../spec.md` ("The comparison", "Change types used", "Language").

## What

- Move `lineItems()` out of `src/lib/off-resume.ts` into a shared spot (e.g. `src/lib/unit-text.ts`), without changing `offResume()`'s behaviour.
- `src/lib/on-resume-only.ts` (pure, browser-safe): `onResumeOnly(profile, units, labels, { sameLanguage })`, which returns `{ key, name, change: ProfileChange, unverified: boolean }[]`:
  - Skills-line items the profile lacks → `addSkills`.
  - A unit's own `skills` the profile entry lacks, for `experience:`/`project:` units whose entry exists → `edit` with `entry: { skills: [name] }`.
  - Languages by code (`spokenLanguage`), level read back from the line when it can be → `addLanguages`.
  - Interests, only when `sameLanguage` → `addInterests`.
  - Lowercased keys: `skill:`, `unit-skill:<unitId>:`, `language:`, `interest:`.
- Every item's change passes `checkProfileChanges(profile, [change])` without being refused or becoming a no-op (assert this in the tests).

No UI, no actions.

## Done when

- `on-resume-only.test.ts` covers each kind, whole-name matching ("Go" vs "Google"), units without their own `skills`, units whose entry is gone, languages across document languages, interests across languages, `unverified` flagging, and stable keys.
- `off-resume.test.ts` still passes untouched.
- lint, typecheck and tests pass.

## Comments

Built in `src/lib/on-resume-only.ts` with `on-resume-only.test.ts` (13 tests). `lineItems()` moved to `src/lib/unit-text.ts`, and `off-resume.test.ts` passes untouched.

Decided while building:
- Items carry `place` (the role's or project's unit label, for "Kubernetes, on your Acme role") and `change: ProfileChange | null`. It's null only for a language whose level couldn't be read, and 02's UI asks for the level.
- The Skills and Interests lines are split on `·•|;` and newlines first, and on commas only when the whole part isn't a name the profile knows. `lineItems()` returns the whole parts *and* the pieces, which works for finding what's on a line, but going the other way it would offer "Docker, Kubernetes" as one skill.
- Levels are read from the document's level words, the profile's English labels, the enum name, or a bare CEFR code.
- `unverified` is true when the unit's `unverified` list names the item, or a word the item contains.
