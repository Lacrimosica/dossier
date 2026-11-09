# 04 — Save points to profile

Status: needs-triage

Spec: `../spec.md` ("Save points to profile…", "Language", "Actions": `saveBulletsToProfile`).

## What

- `src/lib/similar-bullet.ts` (pure): `similarBullet(line, bullets)`: normalise (lowercase, no punctuation), exact match or token Jaccard ≥ 0.6.
- `saveBulletsToProfile({ id, unitId, bullets, version })`: one `addBullets` change for the unit's entry, applied with `versions: { "<section>:<entryId>": version }`. A stale version is refused with plain copy. Answers with undo steps, and the toast offers Undo.
- "Save points to profile…" in `unit-frame.tsx` for `experience:`/`project:` units whose entry exists. A dialog lists `bulletLines(unit.text)` with ticks and editable text. Similar lines start unticked. Strict mode gates lines with unverified words behind "This is right" or an edit. Wrapped in `data-private`.
- When the application's language differs from `resumeLanguage`: the note, and the main button disabled until 05 lands (then it becomes the hand-off). "Save as written" stays available.

Independent of 01 to 03.

## Done when

- `similar-bullet.test.ts`: exact, light rewrite, different bullet.
- db tests: appends after the entry's own bullets, refuses a stale version, undo removes them.
- Component tests: pre-unticked lines, editing a line, the strict-mode gate, the language note.
- lint, typecheck and tests pass.
